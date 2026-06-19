import { createHash } from 'node:crypto';
import {
  existsSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { join, relative } from 'node:path';
import { z } from 'zod';
import { loadEnvWalkUp } from '../utils/load-env';

const DEFAULT_STACK = 'e0195698-d647-4490-8834-350583b532eb:latest';

export const publishCourseInputSchema = z.object({
  workspace: z.string().optional().describe('Absolute path to the Codio workspace root where .env lives (defaults to current working directory)'),
  manifestPath: z.string().min(1).describe('Absolute path to course-manifest.json'),
  dryRun: z.boolean().optional().describe('Preview actions without making changes'),
  force: z.boolean().optional().describe('Publish all, bypassing change detection'),
  module: z.string().optional().describe('Only process this module (name or folder)'),
  assignment: z.string().optional().describe('Only process this assignment (name or folder)'),
  changelog: z.string().optional().describe('Changelog message for all publishes'),
  stack: z.string().optional().describe('Force a specific stack ID for all assignments'),
});

export type PublishCourseInput = z.infer<typeof publishCourseInputSchema>;

export interface PublishCourseResult {
  published: number;
  created: number;
  unchanged: number;
  skipped: number;
  dryRun: boolean;
}

interface ManifestAssignment {
  id?: string;
  name: string;
  folder: string;
  path: string;
  contentHash?: string;
}

interface ManifestModule {
  id?: string;
  name: string;
  folder: string;
  path: string;
  assignments: ManifestAssignment[];
}

interface Manifest {
  courseId?: string;
  courseName?: string;
  start?: string;
  timezone?: string;
  modules: ManifestModule[];
}

function saveManifest(manifestPath: string, manifest: Manifest): void {
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
}

function findZip(dir: string): string | null {
  const zip = readdirSync(dir).find(f => f.endsWith('.zip'));
  return zip ? join(dir, zip) : null;
}

function walkFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) results.push(...walkFiles(full));
    else results.push(full);
  }
  return results;
}

function computeContentHash(dir: string): string {
  const hash = createHash('sha256');
  const zipPath = findZip(dir);
  if (zipPath) {
    hash.update(readFileSync(zipPath));
  } else {
    for (const file of walkFiles(dir).sort()) {
      hash.update(relative(dir, file));
      hash.update('\0');
      hash.update(readFileSync(file));
      hash.update('\0');
    }
  }
  return hash.digest('hex').slice(0, 16);
}

export async function publishCourseHandler(raw: unknown): Promise<PublishCourseResult> {
  const input = publishCourseInputSchema.parse(raw);
  const workspace = input.workspace?.trim() || process.cwd();

  // Load .env from workspace root (walk up), overriding env vars — .env always wins.
  loadEnvWalkUp(workspace);

  // Dynamic import so codio-api-js doesn't run at plugin startup (it checks for
  // zstd at load time and throws if not installed, silently breaking the plugin).
  const { default: codio } = await import('codio-api-js');

  const clientId = process.env['CODIO_CLIENT_ID'];
  const clientSecret = process.env['CODIO_CLIENT_SECRET'];
  if (!clientId || !clientSecret) {
    throw new Error(
      'CODIO_CLIENT_ID and CODIO_CLIENT_SECRET must be set as environment variables on the box.',
    );
  }

  if (!existsSync(input.manifestPath)) {
    throw new Error(`course-manifest.json not found at ${input.manifestPath}`);
  }

  const domain = process.env['CODIO_DOMAIN'] ?? 'codio.com';
  codio.v1.setDomain(domain);
  await codio.v1.auth(clientId, clientSecret);

  const manifest: Manifest = JSON.parse(readFileSync(input.manifestPath, 'utf8'));
  const manifestDir = join(input.manifestPath, '..');

  // Create course if missing
  if (!manifest.courseId) {
    const courseName = manifest.courseName ?? 'Codio Course';
    if (input.dryRun) {
      console.log(`[DRY RUN] Would create course: "${courseName}"`);
    } else {
      const start = manifest.start ?? new Date().toISOString().replace(/T.*/, 'T00:00:00.000Z');
      const timezone = manifest.timezone ?? 'UTC';
      manifest.courseId = await codio.v1.course.createCourse({ name: courseName, start, timezone });
      if (!manifest.courseName) manifest.courseName = courseName;
      saveManifest(input.manifestPath, manifest);
    }
  }

  // Fetch existing module IDs to avoid duplicates
  const existingModuleIds = new Map<string, string>();
  if (manifest.courseId && !input.dryRun) {
    try {
      const courseInfo = await codio.v1.course.info(manifest.courseId);
      for (const m of (courseInfo.modules ?? [])) {
        if (m.id && m.name) existingModuleIds.set(m.name, m.id);
      }
    } catch {
      // Non-fatal — proceed without existing module info
    }
  }

  let published = 0, unchanged = 0, created = 0, skipped = 0;

  for (const mod of manifest.modules) {
    if (input.module && mod.name !== input.module && mod.folder !== input.module) continue;

    if (!mod.id) {
      const knownId = existingModuleIds.get(mod.name);
      if (knownId) {
        mod.id = knownId;
        saveManifest(input.manifestPath, manifest);
      } else if (!input.dryRun && mod.assignments.some(a => !a.id)) {
        mod.id = await codio.v1.course.createModule(manifest.courseId!, mod.name);
        saveManifest(input.manifestPath, manifest);
        created++;
      }
    }

    for (const asgn of mod.assignments) {
      if (input.assignment && asgn.name !== input.assignment && asgn.folder !== input.assignment)
        continue;

      const asgnAbsPath = join(manifestDir, asgn.path);
      if (!existsSync(asgnAbsPath)) {
        skipped++; continue;
      }

      const isNew = !asgn.id;

      if (isNew) {
        if (input.dryRun) { published++; continue; }
        if (!mod.id) { skipped++; continue; }
        asgn.id = await codio.v1.assignment.createAssignment(manifest.courseId!, {
          moduleId: mod.id,
          settings: { name: asgn.name },
        });
        saveManifest(input.manifestPath, manifest);
        created++;
      }

      if (!isNew && !input.force) {
        const currentHash = computeContentHash(asgnAbsPath);
        if (currentHash === asgn.contentHash) { unchanged++; continue; }
      }

      const stackToUse = input.stack ?? (isNew ? DEFAULT_STACK : undefined);
      if (input.dryRun) { published++; continue; }

      const changelog = input.changelog ?? `Published ${asgn.name}`;
      const publishOpts = stackToUse ? { changelog, stack: stackToUse } : { changelog };
      const zipPath = findZip(asgnAbsPath);

      try {
        if (zipPath) {
          await codio.v1.assignment.publishArchive(manifest.courseId!, asgn.id!, zipPath, publishOpts);
        } else {
          await codio.v1.assignment.publish(manifest.courseId!, asgn.id!, asgnAbsPath, publishOpts);
        }
        asgn.contentHash = computeContentHash(asgnAbsPath);
        saveManifest(input.manifestPath, manifest);
        published++;
      } catch {
        skipped++;
      }
    }
  }

  return { published, created, unchanged, skipped, dryRun: input.dryRun ?? false };
}
