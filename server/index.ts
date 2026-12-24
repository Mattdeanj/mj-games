import http from 'node:http';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { loadEnvFile } from 'node:process';
import bcrypt from 'bcrypt';
import express from 'express';
import jwt from 'jsonwebtoken';
import { Server as SocketIOServer } from 'socket.io';
import { db, init as initDb } from './db';
import { resolveProjectPath } from './paths';
import { attachRoomManager, endRoomForUser } from './roomManager';
import { attachRigRooms, type RigNamespace } from './rigRooms';
import { attachMsgRooms, type MsgNamespace } from './msgRooms';
import { addSubscription, getVapidKeys, hasSubscriptions, isValidSubscription, removeSubscription, sendPushToUser } from './push';

type AuthUserRow = {
  id: number;
  username: string;
  password_hash: string;
};

type WaitingRoomRow = {
  id: string;
  player1_id: number | null;
  player2_id: number | null;
  player3_id: number | null;
  player4_id: number | null;
  player1_username?: string | null;
  player2_username?: string | null;
  player3_username?: string | null;
  player4_username?: string | null;
  status: string;
  created_at: string;
};

type ActiveGameRow = {
  id: string;
  status: string;
  updated_at: string;
  player1_username: string | null;
  player2_username: string | null;
  player3_username: string | null;
  player4_username: string | null;
};

type JwtPayload = {
  userId: number;
  username: string;
};

type AuthenticatedSocket = {
  userId?: number;
  username?: string;
  handshake: { auth?: { token?: unknown } };
};

try {
  loadEnvFile('.env');
} catch {
  // Local development can still rely on shell-provided env vars.
}

const app = express();
const port = Number(process.env.PORT ?? 3000);
const basePath = normalizeBasePath(process.env.BASE_PATH);
const socketPath = `${basePath}/socket.io`;
const clientDir = resolveProjectPath('client');
const rulesDir = resolveProjectPath('rules');
const server = http.createServer(app);
const io = new SocketIOServer(server, { path: socketPath });
const jwtSecret: string = process.env.JWT_SECRET ?? '';

if (!jwtSecret) {
  throw new Error('JWT_SECRET must be set before starting the server.');
}

function normalizeBasePath(value: string | undefined): string {
  if (!value || value === '/') {
    return '';
  }

  const prefixed = value.startsWith('/') ? value : `/${value}`;
  return prefixed.endsWith('/') ? prefixed.slice(0, -1) : prefixed;
}

function withBasePath(routePath: string): string {
  if (!basePath) {
    return routePath;
  }

  if (routePath === '/') {
    return basePath;
  }

  return `${basePath}${routePath}`;
}

function renderClientHtml(): string {
  const renderedBasePath = basePath || '';
  const clientHtmlTemplate = readFileSync(path.join(clientDir, 'index.html'), 'utf8');
  return clientHtmlTemplate.replaceAll('__APP_BASE_PATH__', renderedBasePath);
}

const selectUserByUsernameStmt = db.prepare(
  'SELECT id, username, password_hash FROM users WHERE username = ?',
) as { get: (username: string) => AuthUserRow | undefined };

const insertUserStmt = db.prepare(
  'INSERT INTO users (username, password_hash) VALUES (?, ?)',
) as { run: (username: string, passwordHash: string) => { lastInsertRowid: number | bigint } };

const selectWaitingRoomsStmt = db.prepare(`
  SELECT
    rooms.id,
    rooms.player1_id,
    rooms.player2_id,
    rooms.player3_id,
    rooms.player4_id,
    rooms.status,
    rooms.created_at,
    player1.username AS player1_username,
    player2.username AS player2_username,
    player3.username AS player3_username,
    player4.username AS player4_username
  FROM rooms
  LEFT JOIN users AS player1 ON player1.id = rooms.player1_id
  LEFT JOIN users AS player2 ON player2.id = rooms.player2_id
  LEFT JOIN users AS player3 ON player3.id = rooms.player3_id
  LEFT JOIN users AS player4 ON player4.id = rooms.player4_id
  WHERE rooms.status = 'waiting'
  ORDER BY rooms.created_at ASC
`) as { all: () => WaitingRoomRow[] };

const selectActiveGamesForUserStmt = db.prepare(`
  SELECT
    rooms.id,
    rooms.status,
    rooms.updated_at,
    player1.username AS player1_username,
    player2.username AS player2_username,
    player3.username AS player3_username,
    player4.username AS player4_username
  FROM rooms
  LEFT JOIN users AS player1 ON player1.id = rooms.player1_id
  LEFT JOIN users AS player2 ON player2.id = rooms.player2_id
  LEFT JOIN users AS player3 ON player3.id = rooms.player3_id
  LEFT JOIN users AS player4 ON player4.id = rooms.player4_id
  WHERE
    (rooms.player1_id = ? OR rooms.player2_id = ? OR rooms.player3_id = ? OR rooms.player4_id = ?)
    AND rooms.status IN ('waiting', 'active')
  ORDER BY rooms.updated_at DESC
`) as { all: (userIdA: number, userIdB: number, userIdC: number, userIdD: number) => ActiveGameRow[] };

initDb();

app.use(express.json());
app.get(withBasePath('/'), (_req, res) => {
  res.type('html').send(renderClientHtml());
});
/* ---------- Offline play: the files a local game needs, and the worker that keeps them ---------- */
const OFFLINE_SKIP = new Set(['.DS_Store']);

function listFiles(dir: string, urlPrefix: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (OFFLINE_SKIP.has(entry.name) || entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...listFiles(full, `${urlPrefix}${entry.name}/`));
    else files.push(`${urlPrefix}${entry.name}`);
  }
  return files;
}

let offlineBundle: { version: string; files: string[] } | null = null;

/** Built once per server start: the files never change while it runs. */
function getOfflineBundle(): { version: string; files: string[] } {
  if (offlineBundle) return offlineBundle;
  const base = basePath || '';
  const sources: Array<[string, string]> = [
    [path.join(clientDir, 'assets'), '/client/assets/'],
    [rulesDir, '/rules/'],
    [resolveProjectPath('shared'), '/shared/'],
  ];
  const hash = createHash('sha1');
  hash.update(readFileSync(path.join(clientDir, 'index.html')));
  hash.update(readFileSync(path.join(clientDir, 'offline-sw.js')));
  const files: string[] = [`${base}/`, `${base}/socket.io/socket.io.js`];
  sources.forEach(([dir, prefix]) => {
    listFiles(dir, prefix)
      .filter((file) => prefix !== '/shared/' || file.endsWith('.js'))
      // iOS reads the home-screen launch screens itself, once; no need to keep a copy offline.
      .filter((file) => !file.startsWith('/client/assets/app-icon/splash/'))
      .forEach((file) => {
        const diskPath = path.join(dir, file.slice(prefix.length));
        const stats = statSync(diskPath);
        hash.update(`${file}:${stats.size}:${stats.mtimeMs}`);
        files.push(`${base}${file}`);
      });
  });
  offlineBundle = { version: hash.digest('hex').slice(0, 12), files };
  return offlineBundle;
}

app.get(withBasePath('/offline-manifest.json'), (_req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json(getOfflineBundle());
});

app.get(withBasePath('/offline-sw.js'), (_req, res) => {
  const script = readFileSync(path.join(clientDir, 'offline-sw.js'), 'utf8')
    .replace('__OFFLINE_VERSION__', getOfflineBundle().version);
  res.set('Cache-Control', 'no-cache');
  // Lets the worker cover the game page itself, which sits at the base path
  // without a trailing slash (e.g. /navalwarfare), just outside its folder.
  res.set('Service-Worker-Allowed', basePath || '/');
  res.type('application/javascript').send(script);
});

app.use(withBasePath('/client'), express.static(clientDir));
// Short link to Mud, Steel & Glory.
app.get([withBasePath('/mud'), withBasePath('/mud/')], (req, res) => {
  const q = req.url.indexOf('?');
  res.redirect(302, withBasePath('/client/games/mud-steel-glory/') + (q >= 0 ? req.url.slice(q) : ''));
});
app.use(withBasePath('/rules'), express.static(rulesDir));
app.use(withBasePath('/shared'), express.static(resolveProjectPath('shared')));

function getBearerToken(req: express.Request): string | null {
  const header = req.header('authorization');
  if (!header?.startsWith('Bearer ')) {
    return null;
  }

  return header.slice('Bearer '.length).trim() || null;
}

function getAuthenticatedRequestUser(
  req: express.Request,
): { userId: number; username: string } | null {
  const token = getBearerToken(req);
  if (!token) {
    return null;
  }

  try {
    const decoded = jwt.verify(token, jwtSecret) as unknown as JwtPayload;
    return { userId: decoded.userId, username: decoded.username };
  } catch {
    return null;
  }
}

app.post(withBasePath('/register'), (req, res) => {
  const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (username.length < 3 || username.length > 20) {
    res.status(400).json({ error: 'Username must be 3-20 characters' });
    return;
  }

  if (password.length < 8) {
    res.status(400).json({ error: 'Password must be at least 8 characters' });
    return;
  }

  if (selectUserByUsernameStmt.get(username)) {
    res.status(400).json({ error: 'Username already taken' });
    return;
  }

  const passwordHash = bcrypt.hashSync(password, 12);
  const result = insertUserStmt.run(username, passwordHash);
  const userId =
    typeof result.lastInsertRowid === 'bigint'
      ? Number(result.lastInsertRowid)
      : result.lastInsertRowid;
  const token = jwt.sign({ userId, username }, jwtSecret, { expiresIn: '7d' });

  res.status(201).json({ token, username });
});

app.post(withBasePath('/login'), (req, res) => {
  const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const user = selectUserByUsernameStmt.get(username);

  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    res.status(401).json({ error: 'Invalid credentials' });
    return;
  }

  const token = jwt.sign({ userId: user.id, username: user.username }, jwtSecret, {
    expiresIn: '7d',
  });

  res.status(200).json({ token, username: user.username });
});

app.get(withBasePath('/rooms'), (_req, res) => {
  res.json(selectWaitingRoomsStmt.all());
});

app.get(withBasePath('/session'), (req, res) => {
  const auth = getAuthenticatedRequestUser(req);

  if (!auth) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  res.json({ username: auth.username });
});

const selectRoomStateStmt = db.prepare(
  'SELECT id, player1_id, player2_id, player3_id, player4_id, game_state FROM rooms WHERE id = ?',
) as { get: (roomId: string) => { game_state?: string | null } | undefined };

/** Mode and map of a saved game, for the "Your games" cards. */
function getRoomKind(roomId: string): { objectiveMode: string; boardLayoutMode: string | null } {
  try {
    const row = selectRoomStateStmt.get(roomId);
    const state = row?.game_state ? JSON.parse(row.game_state) : null;
    const layout = state?.setupSettings?.boardLayoutMode
      ?? (state?.islands?.some?.((island: { territoryId?: string }) => island?.territoryId?.startsWith('isles_'))
        ? 'three_isles'
        : state?.islands?.some?.((island: { continent?: string }) => island?.continent) ? 'world_map' : null);
    return { objectiveMode: state?.objectiveMode || 'carrier_elimination', boardLayoutMode: layout };
  } catch {
    return { objectiveMode: 'carrier_elimination', boardLayoutMode: null };
  }
}

app.get(withBasePath('/my-games'), (req, res) => {
  const auth = getAuthenticatedRequestUser(req);

  if (!auth) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  res.json(
    selectActiveGamesForUserStmt.all(auth.userId, auth.userId, auth.userId, auth.userId).map((row) => ({
      id: row.id,
      status: row.status,
      updated_at: row.updated_at,
      player1_username: row.player1_username,
      player2_username: row.player2_username,
      player3_username: row.player3_username,
      player4_username: row.player4_username,
      ...getRoomKind(row.id),
    })),
  );
});

// Turn reminders (Web Push).
app.get(withBasePath('/push/public-key'), (_req, res) => {
  res.json({ publicKey: getVapidKeys().publicKey });
});

app.post(withBasePath('/push/subscribe'), (req, res) => {
  const auth = getAuthenticatedRequestUser(req);
  if (!auth) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  const subscription = req.body?.subscription;
  if (!isValidSubscription(subscription)) {
    res.status(400).json({ error: 'Invalid subscription' });
    return;
  }
  addSubscription(auth.userId, subscription);
  res.json({ ok: true });
});

app.post(withBasePath('/push/unsubscribe'), (req, res) => {
  const auth = getAuthenticatedRequestUser(req);
  if (!auth) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  if (typeof req.body?.endpoint === 'string') {
    removeSubscription(auth.userId, req.body.endpoint);
  }
  res.json({ ok: true });
});

app.post(withBasePath('/rooms/:roomId/end'), (req, res) => {
  const auth = getAuthenticatedRequestUser(req);

  if (!auth) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  const roomId = typeof req.params?.roomId === 'string'
    ? req.params.roomId.replace(/\s+/g, ' ').trim().toUpperCase()
    : '';
  if (!roomId) {
    res.status(400).json({ error: 'Invalid room id' });
    return;
  }

  const ended = endRoomForUser(io, roomId, auth.userId);
  if (!ended) {
    res.status(404).json({ error: 'Game not found' });
    return;
  }

  res.json({ ok: true });
});

io.use((socket, next) => {
  const authenticatedSocket = socket as typeof socket & AuthenticatedSocket;
  const token =
    typeof authenticatedSocket.handshake.auth?.token === 'string'
      ? authenticatedSocket.handshake.auth.token
      : undefined;

  if (!token) {
    next(new Error('Unauthorized'));
    return;
  }

  try {
    const decoded = jwt.verify(token, jwtSecret) as unknown as JwtPayload;
    authenticatedSocket.userId = decoded.userId;
    authenticatedSocket.username = decoded.username;
    next();
  } catch {
    next(new Error('Unauthorized'));
  }
});

attachRoomManager(io);

// Rig Hero online convoy rooms (own namespace). Guests may drive; a signed-in driver keeps their name.
// Set RIG_REQUIRE_SIGN_IN=1 to let only signed-in drivers in.
attachRigRooms(io.of('/rig') as unknown as RigNamespace, {
  verify: (token: string) => {
    const decoded = jwt.verify(token, jwtSecret) as unknown as JwtPayload;
    return { userId: decoded.userId, username: decoded.username };
  },
  requireSignIn: process.env.RIG_REQUIRE_SIGN_IN === '1',
});

// Mud, Steel & Glory online rooms (own namespace, same sign-in).
attachMsgRooms(
  io.of('/msg') as unknown as MsgNamespace,
  (token: string) => {
    const decoded = jwt.verify(token, jwtSecret) as unknown as JwtPayload;
    return { userId: decoded.userId, username: decoded.username };
  },
  resolveProjectPath('data', 'msg-rooms.json'),
  (userId, message) => {
    if (hasSubscriptions(userId)) void sendPushToUser(userId, message).catch(() => undefined);
  },
);

server.listen(port, () => {
  console.log(`Naval Warfare server listening on http://localhost:${port}`);
});
