import { execFile } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  rmSync,
  statSync,
  unlinkSync,
} from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import { z } from 'zod';
import { loadEnvWalkUp } from '../utils/load-env';

const execFileAsync = promisify(execFile);

export const fetchCourseInputSchema = z.object({
  workspace: z.string().optional().describe('Absolute path to the Codio workspace root (defaults to current working directory)'),
  courseId: z.string().min(1).describe('Codio course ID (32-char hex)'),
  outputDir: z
    .string()
    .optional()
    .describe('Output folder name inside workspace (default: course-project)'),
  domain: z.string().optional().describe('Codio domain (default: codio.com)'),
});

export type FetchCourseInput = z.infer<typeof fetchCourseInputSchema>;

export interface FetchCourseResult {
  outputDir: string;
  manifestPath: string;
  assignmentsCsvPath: string;
  moduleCount: number;
  assignmentCount: number;
}

function codioFolderSlug(value: string): string {
  return String(value ?? '')
    .normalize('NFKD')
    .replace(/ß/g, 'ss').replace(/ẞ/g, 'ss')
    .replace(/æ/g, 'ae').replace(/Æ/g, 'ae')
    .replace(/œ/g, 'oe').replace(/Œ/g, 'oe')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '-')
    .replace(/^-+|-+$/g, '');
}

async function extractZip(zipPath: string, destDir: string): Promise<void> {
  mkdirSync(destDir, { recursive: true });
  await execFileAsync('unzip', ['-q', zipPath, '-d', destDir]);
}

function findTarZstFiles(dir: string): string[] {
  const results: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) results.push(...findTarZstFiles(full));
    else if (name.endsWith('.tar.zst')) results.push(full);
  }
  return results;
}

async function extractTarZstArchives(stagingDir: string): Promise<void> {
  for (const archivePath of findTarZstFiles(stagingDir)) {
    const destDir = archivePath.replace(/\.tar\.zst$/, '');
    mkdirSync(destDir, { recursive: true });
    await execFileAsync('tar', ['--zstd', '-xf', archivePath, '-C', destDir]);
    unlinkSync(archivePath);
  }
}

function removeExportedReadmes(dir: string): void {
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) removeExportedReadmes(full);
    else if (name.toLowerCase() === 'readme.md') unlinkSync(full);
  }
}

function copyDir(src: string, dst: string): void {
  mkdirSync(dst, { recursive: true });
  for (const name of readdirSync(src)) {
    const srcPath = join(src, name);
    const dstPath = join(dst, name);
    if (statSync(srcPath).isDirectory()) copyDir(srcPath, dstPath);
    else copyFileSync(srcPath, dstPath);
  }
}

export async function fetchCourseHandler(raw: unknown): Promise<FetchCourseResult> {
  const input = fetchCourseInputSchema.parse(raw);
  const workspace = input.workspace?.trim() || process.cwd();

  // Load .env from workspace root (walk up), overriding env vars — .env always wins.
  loadEnvWalkUp(workspace);

  // Dynamic import so codio-api-js (which checks for zstd at load time) doesn't
  // run at plugin startup and cause opencode to silently drop the whole plugin.
  const [{ default: codio }, { json2csv }] = await Promise.all([
    import('codio-api-js'),
    import('json-2-csv'),
  ]);

  const clientId = process.env['CODIO_CLIENT_ID'];
  const clientSecret = process.env['CODIO_CLIENT_SECRET'];
  if (!clientId || !clientSecret) {
    throw new Error(
      'CODIO_CLIENT_ID and CODIO_CLIENT_SECRET must be set in .env at the workspace root or as environment variables.',
    );
  }

  const domain = input.domain ?? process.env['CODIO_DOMAIN'] ?? 'codio.com';
  const outputFolderName = input.outputDir ?? 'course-project';
  const outputDir = join(workspace, outputFolderName);
  const contentDir = join(outputDir, 'course-content');
  const manifestPath = join(outputDir, 'course-manifest.json');
  const csvPath = join(outputDir, 'course-assignments.csv');

  // Authenticate and fetch course metadata
  codio.v1.setDomain(domain);
  await codio.v1.auth(clientId, clientSecret);
  const courseInfo = await codio.v1.course.info(input.courseId);

  // Build manifest
  const modules = (courseInfo.modules ?? []).map((mod, mi) => {
    const moduleName = mod.name ?? `Module ${mi + 1}`;
    const moduleFolder = codioFolderSlug(moduleName);
    const modulePath = `course-content/${moduleFolder}`;
    const assignments = (mod.assignments ?? []).map((asgn, ai) => {
      const assignmentName = asgn.name ?? `Assignment ${ai + 1}`;
      const assignmentFolder = codioFolderSlug(assignmentName);
      return {
        id: asgn.id ?? '',
        name: assignmentName,
        folder: assignmentFolder,
        path: `${modulePath}/${assignmentFolder}`,
      };
    });
    return {
      name: moduleName,
      folder: moduleFolder,
      path: modulePath,
      assignmentCount: assignments.length,
      assignments,
    };
  });

  const manifest = {
    schemaVersion: 2,
    courseId: input.courseId,
    exportedAt: new Date().toISOString(),
    counts: {
      modules: modules.length,
      assignments: modules.reduce((c, m) => c + m.assignments.length, 0),
    },
    paths: { assignmentsCsv: 'course-assignments.csv', courseContent: 'course-content' },
    modules,
  };

  // Prepare output directories
  rmSync(outputDir, { recursive: true, force: true });
  mkdirSync(contentDir, { recursive: true });

  // Write manifest and CSV
  await mkdir(dirname(manifestPath), { recursive: true });
  await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

  const rows = modules.flatMap(m =>
    m.assignments.map(a => ({
      module: m.name, moduleFolder: m.folder, modulePath: m.path,
      name: a.name, id: a.id, assignmentFolder: a.folder, assignmentPath: a.path,
    }))
  );
  const csv = json2csv(rows, { emptyFieldValue: '', prependHeader: true });
  await writeFile(csvPath, csv, 'utf8');

  // Download course source export ZIP into a temp dir
  const workDir = join(tmpdir(), `codio-fetch-${Date.now()}`);
  const zipPath = join(workDir, 'course-export.zip');
  mkdirSync(workDir, { recursive: true });
  try {
    await codio.v1.course.downloadSourceExport(input.courseId, zipPath);

    // Extract ZIP → staging → extract inner .tar.zst archives → copy to course-content
    const stagingDir = join(workDir, 'staging');
    await extractZip(zipPath, stagingDir);
    await extractTarZstArchives(stagingDir);
    removeExportedReadmes(stagingDir);
    copyDir(stagingDir, contentDir);
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }

  return {
    outputDir,
    manifestPath,
    assignmentsCsvPath: csvPath,
    moduleCount: manifest.counts.modules,
    assignmentCount: manifest.counts.assignments,
  };
}
