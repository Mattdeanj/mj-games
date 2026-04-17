import crypto from 'node:crypto';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const port = Number(process.env.DEPLOY_WEBHOOK_PORT ?? 3010);
const host = process.env.DEPLOY_WEBHOOK_HOST ?? '127.0.0.1';
const secret = process.env.DEPLOY_WEBHOOK_SECRET ?? '';
const branch = process.env.DEPLOY_BRANCH ?? 'main';
const scriptPath = process.env.DEPLOY_SCRIPT ?? path.resolve('scripts', 'deploy.sh');
const logPath = process.env.DEPLOY_WEBHOOK_LOG ?? path.resolve('logs', 'deploy-webhook.log');

if (!secret) {
  throw new Error('DEPLOY_WEBHOOK_SECRET must be set before starting the deploy webhook.');
}

function ensureParentDirectory(filePath) {
  const directory = path.dirname(filePath);
  if (!existsSync(directory)) {
    mkdirSync(directory, { recursive: true });
  }
}

function logLine(message) {
  ensureParentDirectory(logPath);
  const timestamp = new Date().toISOString();
  appendFileSync(logPath, `[${timestamp}] ${message}\n`);
}

function safeCompare(left, right) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);

  if (leftBuffer.length !== rightBuffer.length) {
    return false;
  }

  return crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

function verifyGitHubSignature(rawBody, signatureHeader) {
  if (!signatureHeader?.startsWith('sha256=')) {
    return false;
  }

  const expected = `sha256=${crypto.createHmac('sha256', secret).update(rawBody).digest('hex')}`;
  return safeCompare(expected, signatureHeader);
}

function readJson(rawBody) {
  try {
    return JSON.parse(rawBody.toString('utf8'));
  } catch {
    return null;
  }
}

function startDeploy(payload) {
  const child = spawn(scriptPath, [], {
    detached: true,
    env: {
      ...process.env,
      DEPLOY_AFTER: payload.after ?? '',
      DEPLOY_BEFORE: payload.before ?? '',
      DEPLOY_REF: payload.ref ?? '',
      DEPLOY_PUSHER: payload.pusher?.name ?? '',
      DEPLOY_REPOSITORY: payload.repository?.full_name ?? '',
    },
    stdio: 'ignore',
  });

  child.unref();
}

const server = http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/healthz') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  if (req.method !== 'POST' || req.url !== '/github') {
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not found' }));
    return;
  }

  const chunks = [];

  req.on('data', (chunk) => {
    chunks.push(chunk);
  });

  req.on('end', () => {
    const rawBody = Buffer.concat(chunks);
    const signature = req.headers['x-hub-signature-256'];
    const event = req.headers['x-github-event'];

    if (typeof signature !== 'string' || !verifyGitHubSignature(rawBody, signature)) {
      logLine('Rejected webhook request with invalid signature.');
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Invalid signature' }));
      return;
    }

    if (event === 'ping') {
      logLine('Accepted GitHub ping event.');
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, event: 'ping' }));
      return;
    }

    if (event !== 'push') {
      logLine(`Ignored unsupported GitHub event: ${String(event)}`);
      res.writeHead(202, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, ignored: true, reason: 'unsupported_event' }));
      return;
    }

    const payload = readJson(rawBody);
    if (!payload) {
      logLine('Rejected webhook request with invalid JSON payload.');
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Invalid JSON payload' }));
      return;
    }

    const expectedRef = `refs/heads/${branch}`;
    if (payload.ref !== expectedRef) {
      logLine(`Ignored push for ${payload.ref}; expected ${expectedRef}.`);
      res.writeHead(202, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, ignored: true, reason: 'wrong_branch' }));
      return;
    }

    logLine(
      `Accepted push for ${payload.ref} from ${payload.pusher?.name ?? 'unknown'} at ${payload.after ?? 'unknown'}.`,
    );
    startDeploy(payload);
    res.writeHead(202, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, queued: true }));
  });

  req.on('error', (error) => {
    logLine(`Request stream error: ${error.message}`);
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Request error' }));
  });
});

server.listen(port, host, () => {
  logLine(`Deploy webhook listening on http://${host}:${port}`);
});
