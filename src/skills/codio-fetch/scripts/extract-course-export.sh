#!/usr/bin/env bash
set -Eeuo pipefail
shopt -s nullglob

log() {
  printf '[%s] %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*"
}

fail() {
  log "ERROR: $*"
  exit 1
}

require_command() {
  command -v "$1" >/dev/null 2>&1 || fail "Required command not found: $1"
}

extract_assignment_archives() {
  local root_dir="$1"
  local archive_count=0

  while IFS= read -r -d '' archive_path; do
    archive_count=$((archive_count + 1))

    local archive_dir archive_name destination_dir
    archive_dir="$(dirname "$archive_path")"
    archive_name="$(basename "$archive_path")"
    destination_dir="$archive_dir/${archive_name%.tar.zst}"

    rm -rf "$destination_dir"
    mkdir -p "$destination_dir"

    log "Extracting nested archive ${archive_name}"
    tar --zstd -xf "$archive_path" -C "$destination_dir"
    rm -f "$archive_path"
  done < <(find "$root_dir" -type f -name '*.tar.zst' -print0)

  log "Expanded ${archive_count} nested assignment archive(s)"
}

main() {
  require_command unzip
  require_command tar
  require_command find
  require_command cp

  local export_zip_path="${1:-}"
  local staging_dir="${2:-}"
  local visible_output_dir="${3:-}"

  [[ -n "$export_zip_path" ]]   || fail 'Usage: extract-course-export.sh <export-zip-path> <staging-dir> <visible-output-dir>'
  [[ -n "$staging_dir" ]]       || fail 'Missing staging directory'
  [[ -n "$visible_output_dir" ]] || fail 'Missing visible output directory'
  [[ -f "$export_zip_path" ]]   || fail "Export ZIP not found: $export_zip_path"

  rm -rf "$staging_dir" "$visible_output_dir"
  mkdir -p "$staging_dir" "$visible_output_dir"

  log "Unzipping $(basename "$export_zip_path") into hidden staging"
  unzip -q "$export_zip_path" -d "$staging_dir"

  extract_assignment_archives "$staging_dir"

  cp -R "$staging_dir"/. "$visible_output_dir"

  log "Published extracted course content to $visible_output_dir"
}

main "$@"
