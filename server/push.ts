/**
 * Web Push turn reminders, implemented on Node's crypto (no extra dependency):
 *   - VAPID (RFC 8292) ES256 JWT so push services accept our requests
 *   - aes128gcm message encryption (RFC 8291 / RFC 8188)
 * Keys and subscriptions live in data/ as JSON so they survive deploys.
 */
import crypto from 'node:crypto';
import https from 'node:https';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { resolveProjectPath } from './paths';

export type PushSubscriptionRecord = {
  endpoint: string;
  keys: { p256dh: string; auth: string };
};

type VapidKeys = { publicKey: string; privateKeyJwk: { kty?: string; crv?: string; x?: string; y?: string; d?: string } };

const dataDir = process.env.PUSH_DATA_DIR || resolveProjectPath('data');
const vapidFile = path.join(dataDir, 'vapid-keys.json');
const subscriptionsFile = path.join(dataDir, 'push-subscriptions.json');
const contact = process.env.PUSH_CONTACT || 'mailto:admin@naval-warfare.invalid';

export function base64UrlEncode(buffer: Buffer): string {
  return buffer.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function base64UrlDecode(value: string): Buffer {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(normalized + '='.repeat((4 - (normalized.length % 4)) % 4), 'base64');
}

function ensureDataDir(): void {
  if (!existsSync(dataDir)) mkdirSync(dataDir, { recursive: true });
}

let vapidKeys: VapidKeys | null = null;

export function getVapidKeys(): VapidKeys {
  if (vapidKeys) return vapidKeys;
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
    const publicRaw = base64UrlDecode(process.env.VAPID_PUBLIC_KEY);
    vapidKeys = {
      publicKey: process.env.VAPID_PUBLIC_KEY,
      privateKeyJwk: {
        kty: 'EC',
        crv: 'P-256',
        x: base64UrlEncode(publicRaw.subarray(1, 33)),
        y: base64UrlEncode(publicRaw.subarray(33, 65)),
        d: process.env.VAPID_PRIVATE_KEY,
      },
    };
    return vapidKeys;
  }
  if (existsSync(vapidFile)) {
    vapidKeys = JSON.parse(readFileSync(vapidFile, 'utf8')) as VapidKeys;
    return vapidKeys;
  }
  const { privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const jwk = privateKey.export({ format: 'jwk' });
  const publicRaw = Buffer.concat([Buffer.from([4]), base64UrlDecode(jwk.x as string), base64UrlDecode(jwk.y as string)]);
  vapidKeys = { publicKey: base64UrlEncode(publicRaw), privateKeyJwk: jwk };
  ensureDataDir();
  writeFileSync(vapidFile, JSON.stringify(vapidKeys), { mode: 0o600 });
  return vapidKeys;
}

/** Signed VAPID JWT for one push service origin. */
export function createVapidJwt(audience: string, now = Math.floor(Date.now() / 1000)): string {
  const header = base64UrlEncode(Buffer.from(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = base64UrlEncode(Buffer.from(JSON.stringify({ aud: audience, exp: now + 12 * 60 * 60, sub: contact })));
  const signingInput = `${header}.${claims}`;
  const key = crypto.createPrivateKey({ key: getVapidKeys().privateKeyJwk as crypto.JsonWebKeyInput['key'], format: 'jwk' });
  const signature = crypto.sign('sha256', Buffer.from(signingInput), { key, dsaEncoding: 'ieee-p1363' });
  return `${signingInput}.${base64UrlEncode(signature)}`;
}

function hmac(key: Buffer, data: Buffer): Buffer {
  return crypto.createHmac('sha256', key).update(data).digest();
}

/**
 * Encrypts a payload for one subscription (RFC 8291, aes128gcm, single record).
 * `salt` and `serverEcdh` are only passed in by tests.
 */
export function encryptPushPayload(
  subscription: PushSubscriptionRecord,
  payload: Buffer,
  salt: Buffer = crypto.randomBytes(16),
  serverEcdh: crypto.ECDH = (() => { const ecdh = crypto.createECDH('prime256v1'); ecdh.generateKeys(); return ecdh; })(),
): Buffer {
  const uaPublic = base64UrlDecode(subscription.keys.p256dh);
  const authSecret = base64UrlDecode(subscription.keys.auth);
  const asPublic = serverEcdh.getPublicKey();
  const ecdhSecret = serverEcdh.computeSecret(uaPublic);

  const prkKey = hmac(authSecret, ecdhSecret);
  const keyInfo = Buffer.concat([Buffer.from('WebPush: info\0'), uaPublic, asPublic, Buffer.from([1])]);
  const ikm = hmac(prkKey, keyInfo);
  const prk = hmac(salt, ikm);
  const cek = hmac(prk, Buffer.concat([Buffer.from('Content-Encoding: aes128gcm\0'), Buffer.from([1])])).subarray(0, 16);
  const nonce = hmac(prk, Buffer.concat([Buffer.from('Content-Encoding: nonce\0'), Buffer.from([1])])).subarray(0, 12);

  const cipher = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  const ciphertext = Buffer.concat([cipher.update(Buffer.concat([payload, Buffer.from([2])])), cipher.final(), cipher.getAuthTag()]);

  const recordSize = Buffer.alloc(4);
  recordSize.writeUInt32BE(4096, 0);
  const header = Buffer.concat([salt, recordSize, Buffer.from([asPublic.length]), asPublic]);
  return Buffer.concat([header, ciphertext]);
}

/** Inverse of encryptPushPayload, as a browser would run it. Used by tests. */
export function decryptPushPayload(body: Buffer, uaEcdh: crypto.ECDH, authSecret: Buffer): Buffer {
  const salt = body.subarray(0, 16);
  const idLength = body[20];
  const asPublic = body.subarray(21, 21 + idLength);
  const ciphertext = body.subarray(21 + idLength);
  const uaPublic = uaEcdh.getPublicKey();
  const ecdhSecret = uaEcdh.computeSecret(asPublic);
  const prkKey = hmac(authSecret, ecdhSecret);
  const ikm = hmac(prkKey, Buffer.concat([Buffer.from('WebPush: info\0'), uaPublic, asPublic, Buffer.from([1])]));
  const prk = hmac(salt, ikm);
  const cek = hmac(prk, Buffer.concat([Buffer.from('Content-Encoding: aes128gcm\0'), Buffer.from([1])])).subarray(0, 16);
  const nonce = hmac(prk, Buffer.concat([Buffer.from('Content-Encoding: nonce\0'), Buffer.from([1])])).subarray(0, 12);
  const decipher = crypto.createDecipheriv('aes-128-gcm', cek, nonce);
  decipher.setAuthTag(ciphertext.subarray(ciphertext.length - 16));
  const padded = Buffer.concat([decipher.update(ciphertext.subarray(0, ciphertext.length - 16)), decipher.final()]);
  let end = padded.length - 1;
  while (end >= 0 && padded[end] === 0) end -= 1;
  return padded.subarray(0, end); // drop the 0x02 delimiter
}

/* ---------- Subscription store ---------- */
let subscriptionsByUser: Record<string, PushSubscriptionRecord[]> | null = null;

function loadSubscriptions(): Record<string, PushSubscriptionRecord[]> {
  if (subscriptionsByUser) return subscriptionsByUser;
  try {
    subscriptionsByUser = existsSync(subscriptionsFile) ? JSON.parse(readFileSync(subscriptionsFile, 'utf8')) : {};
  } catch {
    subscriptionsByUser = {};
  }
  return subscriptionsByUser as Record<string, PushSubscriptionRecord[]>;
}

function saveSubscriptions(): void {
  ensureDataDir();
  writeFileSync(subscriptionsFile, JSON.stringify(subscriptionsByUser || {}), { mode: 0o600 });
}

export function isValidSubscription(value: unknown): value is PushSubscriptionRecord {
  const candidate = value as PushSubscriptionRecord;
  return Boolean(
    candidate &&
    typeof candidate.endpoint === 'string' &&
    /^https:\/\//.test(candidate.endpoint) &&
    candidate.endpoint.length < 2048 &&
    typeof candidate.keys?.p256dh === 'string' &&
    typeof candidate.keys?.auth === 'string' &&
    base64UrlDecode(candidate.keys.p256dh).length === 65 &&
    base64UrlDecode(candidate.keys.auth).length === 16,
  );
}

export function addSubscription(userId: number, subscription: PushSubscriptionRecord): void {
  const store = loadSubscriptions();
  const list = (store[userId] || []).filter((entry) => entry.endpoint !== subscription.endpoint);
  list.push({ endpoint: subscription.endpoint, keys: { p256dh: subscription.keys.p256dh, auth: subscription.keys.auth } });
  store[userId] = list.slice(-5); // a few devices per account
  saveSubscriptions();
}

export function removeSubscription(userId: number, endpoint: string): void {
  const store = loadSubscriptions();
  if (!store[userId]) return;
  store[userId] = store[userId].filter((entry) => entry.endpoint !== endpoint);
  saveSubscriptions();
}

export function hasSubscriptions(userId: number): boolean {
  return (loadSubscriptions()[userId] || []).length > 0;
}

function postPush(subscription: PushSubscriptionRecord, body: Buffer): Promise<number> {
  return new Promise((resolve) => {
    const endpoint = new URL(subscription.endpoint);
    const jwt = createVapidJwt(`${endpoint.protocol}//${endpoint.host}`);
    const request = https.request(endpoint, {
      method: 'POST',
      headers: {
        TTL: '3600',
        Urgency: 'high',
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        'Content-Length': body.length,
        Authorization: `vapid t=${jwt}, k=${getVapidKeys().publicKey}`,
      },
      timeout: 10000,
    }, (response) => {
      response.resume();
      resolve(response.statusCode || 0);
    });
    request.on('error', () => resolve(0));
    request.on('timeout', () => {
      request.destroy();
      resolve(0);
    });
    request.end(body);
  });
}

export async function sendPushToUser(userId: number, message: { title: string; body: string; url?: string; tag?: string }): Promise<void> {
  const list = loadSubscriptions()[userId] || [];
  if (!list.length) return;
  const payload = Buffer.from(JSON.stringify(message));
  await Promise.all(list.map(async (subscription) => {
    const status = await postPush(subscription, encryptPushPayload(subscription, payload));
    if (status === 404 || status === 410) {
      removeSubscription(userId, subscription.endpoint); // the browser unsubscribed
    }
  }));
}
