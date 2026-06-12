#!/usr/bin/env node
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import {
  existsSync,
  mkdirSync,
  rmSync,
  cpSync,
  writeFileSync,
  readdirSync,
  statSync,
} from 'node:fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const pkgRoot = resolve(__dirname, '..');

function main() {
  const distEntry = join(pkgRoot, 'dist', 'index.js');
  if (!existsSync(distEntry)) {
    console.warn(
      '[codio-authoring-register] dist/index.js not found at ' + distEntry +
        ' — skipping registration. Run `bun run build` (or reinstall) and try again.',
    );
    return;
  }

  const home = process.env.HOME;
  if (!home) {
    console.warn(
      '[codio-authoring-register] HOME is not set — skipping registration. ' +
        'Run `codio-authoring-register` manually with HOME exported.',
    );
    return;
  }

  // 1. Plugin wrapper
  const pluginsDir = join(home, '.config', 'opencode', 'plugins');
  mkdirSync(pluginsDir, { recursive: true });
  const wrapperPath = join(pluginsDir, 'codio-authoring.js');
  writeFileSync(
    wrapperPath,
    `// Auto-registered by codio-authoring-opencode postinstall — do not edit.\n` +
      `// Re-exports the installed plugin from its package location so node_modules resolve.\n` +
      `export { default } from '${distEntry}';\n`,
  );
  console.log(`[codio-authoring-register] plugin wrapper: ${wrapperPath}`);

  // 2. Skills (copy entire skill directories, including any scripts subdirs)
  const skillsSrc = join(pkgRoot, 'src', 'skills');
  const skillsDst = join(home, '.config', 'opencode', 'skills');
  if (!existsSync(skillsSrc)) {
    console.warn(`[codio-authoring-register] no skills directory at ${skillsSrc} — skipping skill copy.`);
    return;
  }
  mkdirSync(skillsDst, { recursive: true });
  let count = 0;
  for (const name of readdirSync(skillsSrc)) {
    const src = join(skillsSrc, name);
    if (!statSync(src).isDirectory()) continue;
    const dst = join(skillsDst, name);
    rmSync(dst, { recursive: true, force: true });
    cpSync(src, dst, { recursive: true });
    count++;
  }
  console.log(`[codio-authoring-register] registered ${count} skills under ${skillsDst}`);

  // 3. Bundled codio scripts — copy into the scripts dirs of the relevant skills.
  //    These are self-contained esbuild bundles (no node_modules needed at runtime).
  const bundledScripts = [
    {
      src: join(pkgRoot, 'dist', 'codio-scripts', 'codio-fetch.js'),
      dst: join(skillsDst, 'codio-fetch', 'scripts', 'codio-fetch.js'),
    },
    {
      src: join(pkgRoot, 'dist', 'codio-scripts', 'codio-publish.js'),
      dst: join(skillsDst, 'codio-publish', 'scripts', 'codio-publish.js'),
    },
  ];
  for (const { src, dst } of bundledScripts) {
    if (!existsSync(src)) {
      console.warn(`[codio-authoring-register] bundled script not found at ${src} — skipping.`);
      continue;
    }
    mkdirSync(join(dst, '..'), { recursive: true });
    cpSync(src, dst);
  }
  console.log('[codio-authoring-register] copied bundled codio scripts');
}

try {
  main();
} catch (err) {
  console.warn(
    '[codio-authoring-register] registration failed:',
    err instanceof Error ? err.message : String(err),
  );
  // Exit 0 so npm install doesn't fail.
}
