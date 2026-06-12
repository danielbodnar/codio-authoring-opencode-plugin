// codio-fetch — bundled standalone script (no external node_modules at runtime).
// Fetches Codio course metadata and downloads the source export ZIP.
// Invoked by run-course-export.sh; all path arguments are absolute.

import codio from 'codio-api-js';
import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { json2csv } from 'json-2-csv';

function parseCliArgs(argv) {
  const options = {};
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (!token.startsWith('--')) throw new Error(`Unexpected positional argument: ${token}`);
    const [rawName, inlineValue] = token.slice(2).split('=', 2);
    if (!rawName) throw new Error(`Invalid option: ${token}`);
    if (inlineValue !== undefined) { options[rawName] = inlineValue; continue; }
    const value = argv[index + 1];
    if (!value || value.startsWith('--')) throw new Error(`Missing value for --${rawName}`);
    options[rawName] = value;
    index += 1;
  }
  return options;
}

function requireOption(options, name) {
  const value = options[name];
  if (!value) throw new Error(`Missing required option --${name}`);
  return value;
}

function toPosixPath(p) {
  return p.split(path.sep).join('/');
}

function toManifestPath(manifestPath, targetPath) {
  const rel = path.relative(path.dirname(manifestPath), targetPath);
  return toPosixPath(rel || '.');
}

function codioFolderSlug(value) {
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

function buildCourseManifest(courseInfo, options) {
  const modules = (courseInfo.modules ?? []).map((module, mi) => {
    const moduleName = module.name ?? `Module ${mi + 1}`;
    const moduleFolder = codioFolderSlug(moduleName);
    const modulePath = path.posix.join(options.courseContentManifestPath, moduleFolder);
    const assignments = (module.assignments ?? []).map((assignment, ai) => {
      const assignmentName = assignment.name ?? `Assignment ${ai + 1}`;
      const assignmentFolder = codioFolderSlug(assignmentName);
      return {
        id: assignment.id ?? '',
        name: assignmentName,
        folder: assignmentFolder,
        path: path.posix.join(modulePath, assignmentFolder),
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

  const assignmentCount = modules.reduce((c, m) => c + m.assignments.length, 0);
  return {
    schemaVersion: 2,
    courseId: options.courseId,
    exportedAt: options.exportedAt,
    counts: { modules: modules.length, assignments: assignmentCount },
    paths: {
      assignmentsCsv: options.assignmentsCsvManifestPath,
      courseContent: options.courseContentManifestPath,
    },
    folderSlugStrategy: {
      description: 'Lowercase, remove diacritics, replace each non-alphanumeric character with a hyphen, trim leading/trailing hyphens.',
      examples: [
        { name: 'Lektion 1: Java', folder: 'lektion-1--java' },
      ],
    },
    modules,
  };
}

function buildAssignmentRows(manifest) {
  return manifest.modules.flatMap(module =>
    module.assignments.map(assignment => ({
      module: module.name,
      moduleFolder: module.folder,
      modulePath: module.path,
      name: assignment.name,
      id: assignment.id,
      assignmentFolder: assignment.folder,
      assignmentPath: assignment.path,
    }))
  );
}

async function ensureParentDir(filePath) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
}

async function writeAssignmentsCsv(csvPath, rows) {
  const csv = await json2csv(rows, { emptyFieldValue: '', prependHeader: true });
  await ensureParentDir(csvPath);
  await fs.writeFile(csvPath, csv, 'utf8');
}

async function writeManifest(manifestPath, manifest) {
  await ensureParentDir(manifestPath);
  await fs.writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
}

async function main() {
  const options = parseCliArgs(process.argv.slice(2));
  const courseId      = requireOption(options, 'course-id');
  const clientId      = requireOption(options, 'client-id');
  const clientSecret  = requireOption(options, 'client-secret');
  const domain        = options['domain'] || process.env.CODIO_DOMAIN || 'codio.com';
  // All paths below are absolute (resolved by run-course-export.sh before passing here).
  const exportZipPath       = requireOption(options, 'export-zip-path');
  const assignmentsCsvPath  = requireOption(options, 'assignments-csv-path');
  const manifestPath        = requireOption(options, 'manifest-path');
  const courseContentPath   = requireOption(options, 'course-content-path');

  codio.v1.setDomain(domain);

  console.error('[codio-fetch] Authenticating');
  await codio.v1.auth(clientId, clientSecret);

  console.error(`[codio-fetch] Loading course metadata for ${courseId}`);
  const courseInfo = await codio.v1.course.info(courseId);

  const exportedAt = new Date().toISOString();
  const manifest = buildCourseManifest(courseInfo, {
    courseId,
    exportedAt,
    assignmentsCsvManifestPath: toManifestPath(manifestPath, assignmentsCsvPath),
    courseContentManifestPath:  toManifestPath(manifestPath, courseContentPath),
  });

  const assignmentRows = buildAssignmentRows(manifest);
  await writeAssignmentsCsv(assignmentsCsvPath, assignmentRows);
  console.error(`[codio-fetch] Indexed ${assignmentRows.length} assignments in ${manifest.counts.modules} module(s)`);

  await writeManifest(manifestPath, manifest);
  console.error(`[codio-fetch] Wrote manifest to ${manifestPath}`);

  await ensureParentDir(exportZipPath);
  console.error('[codio-fetch] Downloading course source export');
  await codio.v1.course.downloadSourceExport(courseId, exportZipPath);

  console.log(JSON.stringify({
    courseId, domain, manifestPath, assignmentsCsvPath, exportZipPath,
    moduleCount: manifest.counts.modules,
    assignmentCount: manifest.counts.assignments,
  }, null, 2));
}

main().catch(err => {
  console.error(`[codio-fetch] Export failed: ${err.message}`);
  if (err?.stack) console.error(err.stack);
  process.exitCode = 1;
});
