#!/usr/bin/env node
// Verifies client/index.html is freshly built from client/src and that its
// inline scripts parse. Fast enough to run before every commit.
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
execFileSync(process.execPath, [path.join(root, 'tools/build_client.mjs'), '--check'], { stdio: 'inherit' });
const html = readFileSync(path.join(root, 'client/index.html'), 'utf8');
const scripts = [...html.matchAll(/<script(?: type="module")?>([\s\S]*?)<\/script>/g)].map((match) => match[1]);
const dir = mkdtempSync(path.join(os.tmpdir(), 'nw-syntax-'));
try {
  scripts.forEach((source, index) => {
    const file = path.join(dir, `script-${index}.mjs`);
    writeFileSync(file, source);
    execFileSync(process.execPath, ['--check', file], { stdio: 'inherit' });
  });
  console.log(`Client scripts parse (${scripts.length}).`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
