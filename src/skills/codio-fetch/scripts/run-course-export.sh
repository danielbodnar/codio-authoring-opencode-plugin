#!/usr/bin/env bash
set -Eeuo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
FETCH_JS="$SCRIPT_DIR/codio-fetch.js"

# Walk up from CWD to find .env; load it when found so credentials override env.
# .env lives at the workspace root and is shared across all Codio skills.
find_and_load_env() {
  local dir
  dir="$(pwd)"
  while [[ "$dir" != "/" ]]; do
    if [[ -f "$dir/.env" ]]; then
      set -a
      # shellcheck disable=SC1090
      . "$dir/.env"
      set +a
      return 0
    fi
    dir="$(dirname "$dir")"
  done
  return 0  # .env is optional; continue without it
}

find_and_load_env

OUTPUT_DIR=""
COURSE_ID="${CODIO_COURSE_ID:-}"
DOMAIN="${CODIO_DOMAIN:-codio.com}"

log() {
  printf '[%s] %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*"
}

fail() {
  log "ERROR: $*"
  exit 1
}

usage() {
  cat <<'USAGE'
Usage:
  ./run-course-export.sh --course-id <id> [--output-dir <path>] [--domain <domain>]
  CODIO_COURSE_ID=<id> ./run-course-export.sh

Options:
  --course-id <id>      Codio course ID (overrides CODIO_COURSE_ID from .env)
  --output-dir <path>   Where to write the project folder (default: ./course-project)
  --domain <domain>     Codio domain (default: codio.com or CODIO_DOMAIN from .env)

Credentials (loaded from .env at workspace root):
  CODIO_CLIENT_ID       Required
  CODIO_CLIENT_SECRET   Required
  CODIO_COURSE_ID       Optional — used when --course-id is not supplied
  CODIO_DOMAIN          Optional — used when --domain is not supplied
USAGE
}

require_command() {
  command -v "$1" >/dev/null 2>&1 || fail "Required command not found: $1"
}

require_env() {
  local name="$1"
  [[ -n "${!name:-}" ]] || fail "Missing required environment variable: ${name}"
}

parse_args() {
  while (($# > 0)); do
    case "$1" in
      --course-id)
        [[ -n "${2:-}" ]] || fail 'Missing value for --course-id'
        COURSE_ID="$2"; shift 2 ;;
      --course-id=*)
        COURSE_ID="${1#--course-id=}"; shift ;;
      --output-dir)
        [[ -n "${2:-}" ]] || fail 'Missing value for --output-dir'
        OUTPUT_DIR="$2"; shift 2 ;;
      --output-dir=*)
        OUTPUT_DIR="${1#--output-dir=}"; shift ;;
      --domain)
        [[ -n "${2:-}" ]] || fail 'Missing value for --domain'
        DOMAIN="$2"; shift 2 ;;
      --domain=*)
        DOMAIN="${1#--domain=}"; shift ;;
      -h|--help)
        usage; exit 0 ;;
      --*)
        fail "Unknown option: $1" ;;
      *)
        [[ -z "$COURSE_ID" ]] || fail 'Course ID was provided more than once'
        COURSE_ID="$1"; shift ;;
    esac
  done
}

validate_manifest_paths() {
  node - <<'NODE' "$VISIBLE_MANIFEST_JSON"
const fs = require('node:fs');
const path = require('node:path');

const manifestPath = process.argv[2];
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const root = path.dirname(manifestPath);
const missing = [];

for (const module of manifest.modules ?? []) {
  const modulePath = path.join(root, module.path ?? '');
  if (!fs.existsSync(modulePath) || !fs.statSync(modulePath).isDirectory()) {
    missing.push(module.path ?? '');
  }
  for (const assignment of module.assignments ?? []) {
    const assignmentPath = path.join(root, assignment.path ?? '');
    if (!fs.existsSync(assignmentPath) || !fs.statSync(assignmentPath).isDirectory()) {
      missing.push(assignment.path ?? '');
    }
  }
}

if (missing.length > 0) {
  console.error('[manifest] WARNING: The following planned content paths were not found after extraction:');
  for (const missingPath of missing) {
    console.error(`[manifest]   - ${missingPath}`);
  }
}
NODE
}

main() {
  parse_args "$@"

  require_command node
  require_command unzip
  require_command tar
  require_command find

  require_env CODIO_CLIENT_ID
  require_env CODIO_CLIENT_SECRET
  [[ -n "$COURSE_ID" ]] || fail 'Missing course id. Pass --course-id <id>, pass a positional id, or set CODIO_COURSE_ID in .env.'

  [[ -f "$FETCH_JS" ]] || fail "codio-fetch.js not found at $FETCH_JS — reinstall the plugin."

  # Resolve output directory to an absolute path
  if [[ -z "$OUTPUT_DIR" ]]; then
    OUTPUT_DIR="$(pwd)/course-project"
  elif [[ "$OUTPUT_DIR" != /* ]]; then
    OUTPUT_DIR="$(pwd)/$OUTPUT_DIR"
  fi

  VISIBLE_OUTPUT_DIR="$OUTPUT_DIR"
  VISIBLE_CONTENT_DIR="$VISIBLE_OUTPUT_DIR/course-content"
  VISIBLE_ASSIGNMENTS_CSV="$VISIBLE_OUTPUT_DIR/course-assignments.csv"
  VISIBLE_MANIFEST_JSON="$VISIBLE_OUTPUT_DIR/course-manifest.json"

  RUN_TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
  EXPORT_BASENAME="course-source-export-${RUN_TIMESTAMP}"
  HIDDEN_WORK_DIR="$(mktemp -d)"
  DOWNLOADS_DIR="$HIDDEN_WORK_DIR/downloads"
  STAGING_DIR="$HIDDEN_WORK_DIR/staging"
  EXPORT_ZIP_PATH="$DOWNLOADS_DIR/${EXPORT_BASENAME}.zip"
  STAGING_EXTRACT_DIR="$STAGING_DIR/${EXPORT_BASENAME}"

  rm -rf "$VISIBLE_OUTPUT_DIR"
  mkdir -p "$VISIBLE_CONTENT_DIR" "$DOWNLOADS_DIR" "$STAGING_DIR"

  log "Generating AI-ready course project"
  log "Course ID:  ${COURSE_ID}"
  log "Domain:     ${DOMAIN}"
  log "Output:     ${VISIBLE_OUTPUT_DIR}"

  node "$FETCH_JS" \
    --course-id       "$COURSE_ID" \
    --client-id       "$CODIO_CLIENT_ID" \
    --client-secret   "$CODIO_CLIENT_SECRET" \
    --domain          "$DOMAIN" \
    --export-zip-path "$EXPORT_ZIP_PATH" \
    --assignments-csv-path "$VISIBLE_ASSIGNMENTS_CSV" \
    --manifest-path        "$VISIBLE_MANIFEST_JSON" \
    --course-content-path  "$VISIBLE_CONTENT_DIR"

  "$SCRIPT_DIR/extract-course-export.sh" \
    "$EXPORT_ZIP_PATH" \
    "$STAGING_EXTRACT_DIR" \
    "$VISIBLE_CONTENT_DIR"

  # Remove exported README.md files (Codio export artefacts, not assignment content)
  find "$VISIBLE_OUTPUT_DIR" -type f -iname 'README.md' -delete

  validate_manifest_paths

  rm -rf "$HIDDEN_WORK_DIR"

  log "Done. Project available at ${VISIBLE_OUTPUT_DIR}"
}

main "$@"
