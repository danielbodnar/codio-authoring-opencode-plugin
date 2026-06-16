import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

/**
 * Walk up from startDir looking for a .env file.
 * When found, load it with override semantics — .env values always win
 * over whatever is already in process.env.
 */
export function loadEnvWalkUp(startDir: string): void {
  let dir = startDir.replace(/\/+$/, '');
  while (true) {
    const candidate = join(dir, '.env');
    if (existsSync(candidate)) {
      for (const line of readFileSync(candidate, 'utf8').split('\n')) {
        const t = line.trim();
        if (!t || t.startsWith('#')) continue;
        const eq = t.indexOf('=');
        if (eq < 1) continue;
        const key = t.slice(0, eq).trim();
        const val = t.slice(eq + 1).trim().replace(/^(['"])(.*)\1$/, '$2');
        process.env[key] = val;
      }
      return;
    }
    const parent = dirname(dir);
    if (parent === dir) return; // reached filesystem root — no .env found
    dir = parent;
  }
}
