#!/usr/bin/env node
/**
 * Assembles client/index.html from the sources in client/src.
 *
 *   client/src/index.html   page markup with <!-- @styles --> and <!-- @app --> slots
 *   client/src/styles/*.css stylesheets, inlined in filename order
 *   client/src/app/*.js     the game client, concatenated in filename order into one
 *                           module script (the files share a single scope)
 *
 * Usage:  node tools/build_client.mjs          write client/index.html
 *         node tools/build_client.mjs --check  exit 1 if client/index.html is stale
 */
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = path.join(root, 'client', 'src');
const outFile = path.join(root, 'client', 'index.html');
const INDENT = '      ';

function readParts(folder, extension) {
  const dir = path.join(srcDir, folder);
  return readdirSync(dir)
    .filter((name) => name.endsWith(extension))
    .sort()
    .map((name) => readFileSync(path.join(dir, name), 'utf8'));
}

function indent(source) {
  return source
    .replace(/\n$/, '')
    .split('\n')
    .map((line) => (line === '' ? '' : INDENT + line))
    .join('\n');
}

export function buildClientHtml() {
  const template = readFileSync(path.join(srcDir, 'index.html'), 'utf8');
  const styles = readParts('styles', '.css').map(indent).join('\n');
  const app = readParts('app', '.js').map(indent).join('\n');
  if (!template.includes('<!-- @styles -->') || !template.includes('<!-- @app -->')) {
    throw new Error('client/src/index.html is missing a @styles or @app slot');
  }
  return template.replace('<!-- @styles -->', () => styles).replace('<!-- @app -->', () => app);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const html = buildClientHtml();
  if (process.argv.includes('--check')) {
    const current = existsSync(outFile) ? readFileSync(outFile, 'utf8') : '';
    if (current !== html) {
      console.error('client/index.html is out of date. Run: npm run build:client');
      process.exit(1);
    }
    console.log('client/index.html is up to date.');
  } else {
    writeFileSync(outFile, html);
    console.log(`Wrote client/index.html (${html.split('\n').length} lines)`);
  }
}
