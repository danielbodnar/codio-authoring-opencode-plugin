// codio-publish — bundled standalone script (no external node_modules at runtime).
// Publishes course assignments to Codio. Run from the project folder that contains
// course-manifest.json (one level below the workspace root where .env lives).

import codio from 'codio-api-js';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const DEFAULT_STACK = 'e0195698-d647-4490-8834-350583b532eb:latest';
const MANIFEST_FILENAME = 'course-manifest.json';

// Walk up from CWD to find .env, then load it (values override existing env vars).
// .env is at the workspace root, one level above the project folder where this script runs.
function loadEnv() {
  let dir = process.cwd();
  while (true) {
    const candidate = path.join(dir, '.env');
    if (fs.existsSync(candidate)) {
      for (const line of fs.readFileSync(candidate, 'utf8').split('\n')) {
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
    const parent = path.dirname(dir);
    if (parent === dir) return; // reached filesystem root
    dir = parent;
  }
}

loadEnv();

function parseArgs(argv) {
  const opts = {
    dryRun: false, force: false, module: null, assignment: null,
    changelog: null, courseName: null, startDate: null, timezone: null, stack: null,
  };
  for (let i = 0; i < argv.length; i++) {
    switch (argv[i]) {
      case '--dry-run':   opts.dryRun = true; break;
      case '--force':     opts.force = true; break;
      case '--module':    opts.module = argv[++i]; break;
      case '--assignment': opts.assignment = argv[++i]; break;
      case '--changelog': opts.changelog = argv[++i]; break;
      case '--course-name': opts.courseName = argv[++i]; break;
      case '--start-date':  opts.startDate = argv[++i]; break;
      case '--timezone':    opts.timezone = argv[++i]; break;
      case '--stack':       opts.stack = argv[++i]; break;
    }
  }
  return opts;
}

function saveManifest(manifestPath, manifest) {
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
}

function findZip(asgnAbsPath) {
  const zip = fs.readdirSync(asgnAbsPath).find(f => f.endsWith('.zip'));
  return zip ? path.join(asgnAbsPath, zip) : null;
}

function walkFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...walkFiles(full));
    else results.push(full);
  }
  return results;
}

function computeContentHash(asgnAbsPath) {
  const hash = createHash('sha256');
  const zipPath = findZip(asgnAbsPath);
  if (zipPath) {
    hash.update(fs.readFileSync(zipPath));
  } else {
    for (const file of walkFiles(asgnAbsPath).sort()) {
      hash.update(path.relative(asgnAbsPath, file));
      hash.update('\0');
      hash.update(fs.readFileSync(file));
      hash.update('\0');
    }
  }
  return hash.digest('hex').slice(0, 16);
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));

  const clientId     = process.env.CODIO_CLIENT_ID;
  const clientSecret = process.env.CODIO_CLIENT_SECRET;
  const domain       = process.env.CODIO_DOMAIN || 'codio.com';

  if (!clientId || !clientSecret) {
    console.error('Error: CODIO_CLIENT_ID and CODIO_CLIENT_SECRET must be set (in .env or environment).');
    process.exit(1);
  }

  codio.v1.setDomain(domain);
  await codio.v1.auth(clientId, clientSecret);
  console.log(`Authenticated with ${domain}`);

  const manifestPath = path.resolve(process.cwd(), MANIFEST_FILENAME);
  if (!fs.existsSync(manifestPath)) {
    console.error(`Error: ${MANIFEST_FILENAME} not found in ${process.cwd()}`);
    process.exit(1);
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const manifestDir = path.dirname(manifestPath);

  if (!manifest.courseId) {
    const courseName = opts.courseName || manifest.courseName || path.basename(process.cwd());
    if (opts.dryRun) {
      console.log(`[DRY RUN] Would create course: "${courseName}"`);
    } else {
      console.log(`Creating course: "${courseName}"...`);
      const start    = opts.startDate || manifest.start || new Date().toISOString().replace(/T.*/, 'T00:00:00.000Z');
      const timezone = opts.timezone  || manifest.timezone || 'UTC';
      manifest.courseId = await codio.v1.course.createCourse({ name: courseName, start, timezone });
      if (!manifest.courseName) manifest.courseName = courseName;
      saveManifest(manifestPath, manifest);
      console.log(`  Course ID: ${manifest.courseId}`);
    }
  } else {
    console.log(`Course: ${manifest.courseId}`);
  }

  const existingModuleIds = new Map();
  if (manifest.courseId && !opts.dryRun) {
    try {
      const courseInfo = await codio.v1.course.info(manifest.courseId);
      for (const m of (courseInfo.modules ?? [])) existingModuleIds.set(m.name, m.id);
    } catch (err) {
      console.warn(`Warning: could not fetch course info (${err.message})`);
    }
  }

  let published = 0, unchanged = 0, created = 0, skipped = 0;

  for (const mod of manifest.modules) {
    if (opts.module && mod.name !== opts.module && mod.folder !== opts.module) continue;

    if (!mod.id) {
      const knownId = existingModuleIds.get(mod.name);
      if (knownId) {
        mod.id = knownId;
        saveManifest(manifestPath, manifest);
        console.log(`\nModule: "${mod.name}" (${mod.id}) [found]`);
      } else {
        const needsCreate = mod.assignments.some(a => !a.id);
        if (opts.dryRun) {
          console.log(`\n[DRY RUN] Would create module: "${mod.name}"`);
        } else if (needsCreate) {
          console.log(`\nCreating module: "${mod.name}"...`);
          mod.id = await codio.v1.course.createModule(manifest.courseId, mod.name);
          saveManifest(manifestPath, manifest);
          console.log(`  Module ID: ${mod.id}`);
          created++;
        } else {
          console.log(`\nModule: "${mod.name}" — no new assignments, skipping module creation`);
        }
      }
    } else {
      console.log(`\nModule: "${mod.name}" (${mod.id})`);
    }

    for (const asgn of mod.assignments) {
      if (opts.assignment && asgn.name !== opts.assignment && asgn.folder !== opts.assignment) continue;

      const asgnAbsPath = path.resolve(manifestDir, asgn.path);
      if (!fs.existsSync(asgnAbsPath)) {
        console.warn(`  Skipping "${asgn.name}": path not found (${asgn.path})`);
        skipped++; continue;
      }

      const isNew = !asgn.id;

      if (isNew) {
        if (opts.dryRun) {
          console.log(`  [DRY RUN] Would create + publish (with stack): "${asgn.name}"`);
          published++; continue;
        }
        if (!mod.id) {
          console.warn(`  Skipping "${asgn.name}": module has no ID`);
          skipped++; continue;
        }
        console.log(`  Creating assignment: "${asgn.name}"...`);
        asgn.id = await codio.v1.assignment.createAssignment(manifest.courseId, {
          moduleId: mod.id,
          settings: { name: asgn.name },
        });
        saveManifest(manifestPath, manifest);
        console.log(`    Assignment ID: ${asgn.id}`);
        created++;
      }

      if (!isNew && !opts.force) {
        const currentHash = computeContentHash(asgnAbsPath);
        if (currentHash === asgn.contentHash) {
          if (opts.dryRun) console.log(`  [DRY RUN] Unchanged, would skip: "${asgn.name}"`);
          else              console.log(`  Unchanged, skipping: "${asgn.name}"`);
          unchanged++; continue;
        }
      }

      const stackToUse = opts.stack || (isNew ? DEFAULT_STACK : null);

      if (opts.dryRun) {
        const stackNote = stackToUse ? ` (stack: ${stackToUse})` : '';
        console.log(`  [DRY RUN] Would publish: "${asgn.name}"${stackNote}`);
        published++; continue;
      }

      const changelog   = opts.changelog || `Published ${asgn.name}`;
      const publishOpts = stackToUse ? { changelog, stack: stackToUse } : { changelog };
      const zipPath     = findZip(asgnAbsPath);

      try {
        const stackNote = isNew ? ' [new — using stack]' : '';
        console.log(`  Publishing: "${asgn.name}"${stackNote}...`);

        if (zipPath) {
          await codio.v1.assignment.publishArchive(manifest.courseId, asgn.id, zipPath, publishOpts);
        } else {
          await codio.v1.assignment.publish(manifest.courseId, asgn.id, asgnAbsPath, publishOpts);
        }

        asgn.contentHash = computeContentHash(asgnAbsPath);
        saveManifest(manifestPath, manifest);
        console.log('    Published.');
        published++;
      } catch (err) {
        console.error(`    Failed: ${err.message || err}`);
        skipped++;
      }
    }
  }

  console.log('\nSummary:');
  console.log(`  Published : ${published}`);
  if (created)   console.log(`  Created   : ${created}`);
  if (unchanged) console.log(`  Unchanged : ${unchanged}`);
  if (skipped)   console.log(`  Skipped   : ${skipped}`);
  if (opts.dryRun) console.log('  (Dry run — no changes made)');
}

main().catch(err => {
  console.error('\nFatal:', err.message || err);
  if (err.stack) console.error(err.stack);
  process.exit(1);
});
