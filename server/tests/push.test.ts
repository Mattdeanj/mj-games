import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.PUSH_DATA_DIR = mkdtempSync(path.join(os.tmpdir(), 'nw-push-'));

// eslint-disable-next-line @typescript-eslint/no-var-requires
const push = require('../push') as typeof import('../push');

function makeBrowserSubscription() {
  const ua = crypto.createECDH('prime256v1');
  ua.generateKeys();
  const auth = crypto.randomBytes(16);
  return {
    ua,
    auth,
    subscription: {
      endpoint: 'https://push.example.test/send/abc',
      keys: { p256dh: push.base64UrlEncode(ua.getPublicKey()), auth: push.base64UrlEncode(auth) },
    },
  };
}

describe('Web Push turn reminders', () => {
  before(() => {
    push.getVapidKeys();
  });

  it('encrypts payloads the browser can decrypt (aes128gcm)', () => {
    const { ua, auth, subscription } = makeBrowserSubscription();
    const message = Buffer.from(JSON.stringify({ title: 'Your turn', body: 'Room ABC' }));
    const body = push.encryptPushPayload(subscription, message);
    assert.equal(body.readUInt32BE(16), 4096, 'record size');
    assert.equal(body[20], 65, 'key id is the uncompressed server public key');
    assert.equal(body[21], 4, 'uncompressed point marker');
    assert.deepEqual(push.decryptPushPayload(body, ua, auth), message);
  });

  it('produces a different ciphertext every time', () => {
    const { subscription } = makeBrowserSubscription();
    const message = Buffer.from('same');
    assert.notDeepEqual(push.encryptPushPayload(subscription, message), push.encryptPushPayload(subscription, message));
  });

  it('signs a VAPID JWT that verifies against the public key', () => {
    const jwt = push.createVapidJwt('https://push.example.test', 1_700_000_000);
    const [header, claims, signature] = jwt.split('.');
    assert.deepEqual(JSON.parse(push.base64UrlDecode(header).toString()), { typ: 'JWT', alg: 'ES256' });
    const parsed = JSON.parse(push.base64UrlDecode(claims).toString());
    assert.equal(parsed.aud, 'https://push.example.test');
    assert.equal(parsed.exp, 1_700_000_000 + 12 * 3600);
    const publicRaw = push.base64UrlDecode(push.getVapidKeys().publicKey);
    assert.equal(publicRaw.length, 65);
    const publicKey = crypto.createPublicKey({
      key: { kty: 'EC', crv: 'P-256', x: push.base64UrlEncode(publicRaw.subarray(1, 33)), y: push.base64UrlEncode(publicRaw.subarray(33)) },
      format: 'jwk',
    });
    const ok = crypto.verify('sha256', Buffer.from(`${header}.${claims}`), { key: publicKey, dsaEncoding: 'ieee-p1363' }, push.base64UrlDecode(signature));
    assert.ok(ok);
  });

  it('validates and stores subscriptions per user', () => {
    const { subscription } = makeBrowserSubscription();
    assert.ok(push.isValidSubscription(subscription));
    assert.ok(!push.isValidSubscription({ ...subscription, endpoint: 'http://insecure.test' }));
    assert.ok(!push.isValidSubscription({ ...subscription, keys: { p256dh: 'short', auth: subscription.keys.auth } }));
    push.addSubscription(42, subscription);
    assert.ok(push.hasSubscriptions(42));
    push.removeSubscription(42, subscription.endpoint);
    assert.ok(!push.hasSubscriptions(42));
  });
});
