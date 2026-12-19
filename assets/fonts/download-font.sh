#!/usr/bin/env bash
# =============================================================================
# MEDORBITS GLOBAL
# File: /assets/fonts/download-font.sh
# Version: 2.0.0
#
# Purpose:
#   Download a curated collection of Google Fonts into:
#   /assets/fonts/fonts/
#
# Features:
#   - 25 font families
#   - Multiple static font weights
#   - Latin WOFF2 subset selection
#   - WOFF2 signature and file-size validation
#   - SHA-256 manifest generation
#   - Existing font preservation
#   - Staged downloads and validated publication
#   - Dry-run, list, verify and family-specific modes
#
# Requirements:
#   Bash 4+, curl, Python 3, sha256sum
#
# Usage:
#   bash assets/fonts/download-font.sh
#   bash assets/fonts/download-font.sh --list
#   bash assets/fonts/download-font.sh --dry-run
#   bash assets/fonts/download-font.sh --font inter
#   bash assets/fonts/download-font.sh --force
#   bash assets/fonts/download-font.sh --verify
# =============================================================================

set -Eeuo pipefail
IFS=$'\n\t'
umask 022

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
FONT_DIR="${SCRIPT_DIR}/fonts"
MANIFEST="${FONT_DIR}/font-manifest.json"

TEMP_DIR=""
STAGE_DIR=""
BACKUP_DIR=""

DRY_RUN=0
FORCE=0
VERIFY=0
LIST_ONLY=0
SELECTED_FONT=""

MIN_FONT_SIZE=1000
CURL_RETRIES=3
CURL_CONNECT_TIMEOUT=20
CURL_MAX_TIME=120

readonly VERSION="2.0.0"

# Format:
#   slug|Google Fonts family|weights
#
# Weights are requested individually to avoid variable-font ambiguity.

FONT_SPECS=(
  "dm-sans|DM Sans|400 500 600 700"
  "playfair-display|Playfair Display|400 500 600 700"
  "cormorant-garamond|Cormorant Garamond|400 500 600 700"
  "inter|Inter|400 500 600 700"
  "roboto|Roboto|400 500 700"
  "open-sans|Open Sans|400 500 600 700"
  "lato|Lato|400 700"
  "montserrat|Montserrat|400 500 600 700"
  "poppins|Poppins|400 500 600 700"
  "manrope|Manrope|400 500 600 700"
  "nunito-sans|Nunito Sans|400 500 600 700"
  "nunito|Nunito|400 500 600 700"
  "source-sans-3|Source Sans 3|400 500 600 700"
  "roboto-slab|Roboto Slab|400 500 600 700"
  "merriweather|Merriweather|400 700"
  "lora|Lora|400 500 600 700"
  "libre-baskerville|Libre Baskerville|400 700"
  "tinos|Tinos|400 700"
  "oswald|Oswald|400 500 600 700"
  "raleway|Raleway|400 500 600 700"
  "rubik|Rubik|400 500 600 700"
  "work-sans|Work Sans|400 500 600 700"
  "plus-jakarta-sans|Plus Jakarta Sans|400 500 600 700"
  "archivo|Archivo|400 500 600 700"
  "ubuntu|Ubuntu|400 500 700"
)

log() {
  printf '[INFO] %s\n' "$*"
}

warn() {
  printf '[WARN] %s\n' "$*" >&2
}

error() {
  printf '[ERROR] %s\n' "$*" >&2
}

die() {
  error "$*"
  exit 1
}

usage() {
  cat <<'EOF'
MedOrbits Font Downloader

Options:
  --list              List available font families.
  --font NAME         Download one family by slug.
  --dry-run           Preview without downloading or changing files.
  --force             Replace existing matching WOFF2 files.
  --verify            Verify existing font files and manifest.
  --help              Show this help.

Examples:
  bash assets/fonts/download-font.sh
  bash assets/fonts/download-font.sh --list
  bash assets/fonts/download-font.sh --font inter
  bash assets/fonts/download-font.sh --font tinos
  bash assets/fonts/download-font.sh --dry-run
  bash assets/fonts/download-font.sh --force
  bash assets/fonts/download-font.sh --verify

Output:
  assets/fonts/fonts/*.woff2
  assets/fonts/fonts/font-manifest.json

Existing TTF files are not removed or modified.
EOF
}

cleanup() {
  local status=$?

  if [[ -n "${TEMP_DIR:-}" && -d "$TEMP_DIR" ]]; then
    rm -rf -- "$TEMP_DIR"
  fi

  if [[ $status -ne 0 ]]; then
    warn "The operation did not complete successfully."
    warn "Previously published files are retained where possible."
  fi

  return "$status"
}

trap cleanup EXIT

check_dependencies() {
  local command_name

  for command_name in curl python3 sha256sum; do
    command -v "$command_name" >/dev/null 2>&1 ||
      die "Required command not found: $command_name"
  done

  [[ -d "$SCRIPT_DIR" ]] ||
    die "Script directory does not exist."

  if (( ! DRY_RUN && ! LIST_ONLY && ! VERIFY )); then
    mkdir -p -- "$FONT_DIR"
  fi
}

find_spec() {
  local wanted="$1"
  local spec slug

  for spec in "${FONT_SPECS[@]}"; do
    IFS='|' read -r slug _ _ <<< "$spec"

    if [[ "$slug" == "$wanted" ]]; then
      printf '%s\n' "$spec"
      return 0
    fi
  done

  return 1
}

list_fonts() {
  printf '\nAvailable MedOrbits font families\n'
  printf '%-24s %-25s %s\n' "SLUG" "FAMILY" "WEIGHTS"
  printf '%s\n' "--------------------------------------------------------------------------"

  local spec slug family weights

  for spec in "${FONT_SPECS[@]}"; do
    IFS='|' read -r slug family weights <<< "$spec"
    printf '%-24s %-25s %s\n' "$slug" "$family" "$weights"
  done

  printf '\nTotal families: %s\n' "${#FONT_SPECS[@]}"
}

# Extract the Latin WOFF2 URL from Google Fonts CSS.
# The CSS API can return several script subsets for one weight.
extract_latin_url() {
  local css_file="$1"
  local requested_weight="$2"

  python3 - "$css_file" "$requested_weight" <<'PY'
import re
import sys

path = sys.argv[1]
requested_weight = sys.argv[2]

with open(path, "r", encoding="utf-8") as file:
    css = file.read()

blocks = re.findall(r"@font-face\s*\{([^}]*)\}", css, re.I | re.S)

for block in blocks:
    weight = re.search(
        r"font-weight\s*:\s*([0-9]+)",
        block,
        re.I
    )

    if not weight or weight.group(1) != requested_weight:
        continue

    unicode_range = re.search(
        r"unicode-range\s*:\s*([^;]+)",
        block,
        re.I
    )

    # Latin blocks normally include U+0000-00FF.
    # Reject other script subsets.
    if unicode_range and not re.search(
        r"U\+0000-00FF|U\+0000-0?2FF|U\+0000-024F",
        unicode_range.group(1),
        re.I
    ):
        continue

    source = re.search(
        r"src\s*:\s*url\(([^)]+)\)\s*format\(['\"]?woff2['\"]?\)",
        block,
        re.I
    )

    if source:
        print(source.group(1).strip("'\""))
        sys.exit(0)

sys.exit(1)
PY
}

validate_woff2() {
  local file="$1"
  local size signature

  [[ -f "$file" && ! -L "$file" ]] || return 1

  size="$(wc -c < "$file" | tr -d '[:space:]')"

  (( size >= MIN_FONT_SIZE )) || return 1

  signature="$(od -An -N4 -tc "$file" | tr -d '[:space:]')"

  [[ "$signature" == "wOF2" ]]
}

download_one() {
  local slug="$1"
  local family="$2"
  local weight="$3"

  local output_name="${slug}-${weight}.woff2"
  local final_file="${FONT_DIR}/${output_name}"
  local staged_file="${STAGE_DIR}/${output_name}"

  local encoded_family
  local css_url
  local css_file
  local font_url

  if [[ -f "$final_file" && $FORCE -eq 0 ]]; then
    if validate_woff2 "$final_file"; then
      log "Preserving existing: $output_name"
      return 0
    fi

    warn "Existing file is invalid; replacing: $output_name"
  fi

  if (( DRY_RUN )); then
    log "Would download: ${family} ${weight}"
    return 0
  fi

  encoded_family="${family// /+}"

  css_url="https://fonts.googleapis.com/css2?family=${encoded_family}:wght@${weight}&display=swap"

  css_file="${TEMP_DIR}/${slug}-${weight}.css"

  log "Resolving ${family} ${weight}"

  curl \
    --fail \
    --silent \
    --show-error \
    --location \
    --retry "$CURL_RETRIES" \
    --retry-all-errors \
    --connect-timeout "$CURL_CONNECT_TIMEOUT" \
    --max-time "$CURL_MAX_TIME" \
    --user-agent "Mozilla/5.0 MedOrbitsFontDownloader/${VERSION}" \
    "$css_url" \
    --output "$css_file" ||
      die "Unable to retrieve Google Fonts CSS for ${family} ${weight}"

  font_url="$(extract_latin_url "$css_file" "$weight")" ||
    die "No Latin WOFF2 asset found for ${family} ${weight}"

  curl \
    --fail \
    --silent \
    --show-error \
    --location \
    --retry "$CURL_RETRIES" \
    --retry-all-errors \
    --connect-timeout "$CURL_CONNECT_TIMEOUT" \
    --max-time "$CURL_MAX_TIME" \
    "$font_url" \
    --output "$staged_file" ||
      die "Font download failed: $output_name"

  validate_woff2 "$staged_file" ||
    die "WOFF2 validation failed: $output_name"

  log "Validated: $output_name"
}

write_manifest() {
  local manifest_tmp="${STAGE_DIR}/font-manifest.json"

  python3 - "$FONT_DIR" "$STAGE_DIR" "$manifest_tmp" "$VERSION" <<'PY'
import hashlib
import json
import os
import sys
from datetime import datetime, timezone

font_dir, stage_dir, output_file, version = sys.argv[1:]

records = {}

# Include existing and newly staged WOFF2 files.
for directory in (font_dir, stage_dir):
    if not os.path.isdir(directory):
        continue

    for name in sorted(os.listdir(directory)):
        if not name.lower().endswith(".woff2"):
            continue

        path = os.path.join(directory, name)

        if not os.path.isfile(path) or os.path.islink(path):
            continue

        with open(path, "rb") as file:
            data = file.read()

        if len(data) < 1000 or data[:4] != b"wOF2":
            continue

        records[name] = {
            "file": name,
            "format": "woff2",
            "bytes": len(data),
            "sha256": hashlib.sha256(data).hexdigest(),
            "family": name.rsplit("-", 1)[0],
            "weight": name.rsplit("-", 1)[1].replace(".woff2", "")
        }

manifest = {
    "project": "MedOrbits Global",
    "version": version,
    "generatedAt": datetime.now(timezone.utc).isoformat(),
    "fontDirectory": "assets/fonts/fonts",
    "format": "WOFF2",
    "fontCount": len(records),
    "fonts": list(records.values())
}

with open(output_file, "w", encoding="utf-8") as file:
    json.dump(manifest, file, indent=2, ensure_ascii=False)
    file.write("\n")
PY
}

publish_files() {
  local file destination backup

  # Back up files before publishing so a failed move can be rolled back.
  BACKUP_DIR="${TEMP_DIR}/backup"
  mkdir -p -- "$BACKUP_DIR"

  shopt -s nullglob
  local staged_files=("$STAGE_DIR"/*.woff2)
  shopt -u nullglob

  for file in "${staged_files[@]}"; do
    destination="${FONT_DIR}/$(basename "$file")"

    if [[ -e "$destination" ]]; then
      backup="${BACKUP_DIR}/$(basename "$file")"
      cp -p -- "$destination" "$backup"
    fi

    cp -- "$file" "${destination}.tmp"
    mv -f -- "${destination}.tmp" "$destination"
  done

  if [[ -f "$MANIFEST" ]]; then
    cp -p -- "$MANIFEST" "${BACKUP_DIR}/font-manifest.json"
  fi

  cp -- "${STAGE_DIR}/font-manifest.json" "${MANIFEST}.tmp"
  mv -f -- "${MANIFEST}.tmp" "$MANIFEST"

  log "Published font files and manifest."
}

verify_files() {
  local failures=0
  local count=0
  local file

  if [[ ! -d "$FONT_DIR" ]]; then
    die "Font directory does not exist: $FONT_DIR"
  fi

  shopt -s nullglob
  local files=("$FONT_DIR"/*.woff2)
  shopt -u nullglob

  for file in "${files[@]}"; do
    ((count += 1))

    if validate_woff2 "$file"; then
      log "Valid: $(basename "$file")"
    else
      warn "Invalid: $(basename "$file")"
      ((failures += 1))
    fi
  done

  if [[ -f "$MANIFEST" ]]; then
    python3 - "$MANIFEST" "$FONT_DIR" <<'PY'
import hashlib
import json
import os
import sys

manifest_path, font_dir = sys.argv[1:]

with open(manifest_path, "r", encoding="utf-8") as file:
    manifest = json.load(file)

errors = []

for record in manifest.get("fonts", []):
    name = record.get("file", "")
    path = os.path.join(font_dir, name)

    if not name or not os.path.isfile(path):
        errors.append(f"Missing file: {name}")
        continue

    with open(path, "rb") as file:
        data = file.read()

    digest = hashlib.sha256(data).hexdigest()

    if digest != record.get("sha256"):
        errors.append(f"Checksum mismatch: {name}")

if errors:
    for error in errors:
        print("[ERROR]", error)
    sys.exit(1)

print("[INFO] Manifest checksums verified.")
PY
    local manifest_status=$?

    if (( manifest_status != 0 )); then
      ((failures += 1))
    fi
  else
    warn "Manifest not found."
    ((failures += 1))
  fi

  printf '\nFiles checked: %s\n' "$count"
  printf 'Verification failures: %s\n' "$failures"

  (( failures == 0 )) ||
    die "Font verification failed."

  log "Font verification completed successfully."
}

parse_args() {
  while (($#)); do
    case "$1" in
      --list)
        LIST_ONLY=1
        ;;
      --font)
        shift
        (($#)) || die "--font requires a family slug."
        SELECTED_FONT="$1"
        ;;
      --dry-run)
        DRY_RUN=1
        ;;
      --force)
        FORCE=1
        ;;
      --verify)
        VERIFY=1
        ;;
      --help|-h)
        usage
        exit 0
        ;;
      *)
        die "Unknown option: $1"
        ;;
    esac
    shift
  done

  if (( LIST_ONLY + VERIFY > 1 )); then
    die "Use only one of --list or --verify."
  fi
}

main() {
  parse_args "$@"
  check_dependencies

  if (( LIST_ONLY )); then
    list_fonts
    return 0
  fi

  if (( VERIFY )); then
    verify_files
    return 0
  fi

  local selected_specs=()

  if [[ -n "$SELECTED_FONT" ]]; then
    local selected_spec

    selected_spec="$(find_spec "$SELECTED_FONT")" ||
      die "Unknown font slug: $SELECTED_FONT"

    selected_specs+=("$selected_spec")
  else
    selected_specs=("${FONT_SPECS[@]}")
  fi

  if (( DRY_RUN )); then
    log "DRY RUN: no files will be downloaded or modified."
    log "Destination: $FONT_DIR"
  else
    TEMP_DIR="$(mktemp -d "${TMPDIR:-/tmp}/medorbits-fonts.XXXXXXXX")"
    STAGE_DIR="${TEMP_DIR}/stage"
    mkdir -p -- "$STAGE_DIR"
  fi

  local spec slug family weights weight
  local downloaded=0

  for spec in "${selected_specs[@]}"; do
    IFS='|' read -r slug family weights <<< "$spec"

    log "Processing family: $family"

    for weight in $weights; do
      download_one "$slug" "$family" "$weight"
      ((downloaded += 1))
    done
  done

  if (( DRY_RUN )); then
    log "Dry-run complete. Planned font weights: $downloaded"
    return 0
  fi

  write_manifest
  publish_files

  printf '\n'
  log "Font download process completed."
  log "Families processed: ${#selected_specs[@]}"
  log "Font weights processed: $downloaded"
  log "Font directory: $FONT_DIR"
  log "Manifest: $MANIFEST"
  log "Existing TTF files were left untouched."
}

main "$@"
