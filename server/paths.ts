import { existsSync } from 'node:fs';
import path from 'node:path';

function resolveProjectRoot(): string {
  const candidates = [
    process.cwd(),
    path.resolve(__dirname, '..'),
    path.resolve(__dirname, '..', '..'),
  ];

  for (const candidate of candidates) {
    if (existsSync(path.join(candidate, 'client', 'index.html'))) {
      return candidate;
    }
  }

  return path.resolve(__dirname, '..');
}

export const projectRoot = resolveProjectRoot();

export function resolveProjectPath(...segments: string[]): string {
  return path.join(projectRoot, ...segments);
}
