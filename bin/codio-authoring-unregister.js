#!/usr/bin/env node
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { existsSync, rmSync, readdirSync, statSync } from 'node:fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const pkgRoot = resolve(__dirname, '..');

function main() {
  const home = process.env.HOME;
  if (!home) {
    console.warn('[codio-authoring-unregister] HOME is not set — skipping.');
    return;
  }

  const wrapper = join(home, '.config', 'opencode', 'plugins', 'codio-authoring.js');
  if (existsSync(wrapper)) {
    rmSync(wrapper, { force: true });
    console.log(`[codio-authoring-unregister] removed ${wrapper}`);
  }

  const skillsSrc = join(pkgRoot, 'src', 'skills');
  const skillsDst = join(home, '.config', 'opencode', 'skills');
  if (existsSync(skillsSrc) && existsSync(skillsDst)) {
    let count = 0;
    for (const name of readdirSync(skillsSrc)) {
      const src = join(skillsSrc, name);
      if (!statSync(src).isDirectory()) continue;
      const dst = join(skillsDst, name);
      if (existsSync(dst)) {
        rmSync(dst, { recursive: true, force: true });
        count++;
      }
    }
    console.log(`[codio-authoring-unregister] removed ${count} skills from ${skillsDst}`);
  }
}

try { main(); } catch (err) {
  console.warn(
    '[codio-authoring-unregister] cleanup failed:',
    err instanceof Error ? err.message : String(err),
  );
}
