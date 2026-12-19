#!/usr/bin/env bash

# =============================================================================
# MEDORBITS GLOBAL
# iOS Platform Preparation Script
#
# File: mobile/ios/sripts/prepare-ios.sh
# Version: 3.2.2
#
# Purpose:
#   - Validate the local development environment.
#   - Verify Node.js, npm, and Xcode availability.
#   - Validate the mobile project structure.
#   - Install npm dependencies when required.
#   - Validate Capacitor configuration.
#   - Synchronize the iOS platform.
#
# Requirements:
#   - macOS
#   - Node.js >= 22.19.0
#   - npm >= 10.9.0
#   - Xcode
#   - CocoaPods (when required by installed plugins)
#
# =============================================================================

set -Eeuo pipefail

readonly SCRIPT_NAME="prepare-ios.sh"
readonly SCRIPT_VERSION="3.2.2"
readonly PLATFORM_NAME="iOS"
readonly APP_NAME="MedOrbits Global"

# Resolve script location.
readonly SCRIPT_DIR="$(
  cd -- "$(dirname -- "${BASH_SOURCE[0]}")" &&
  pwd
)"

# mobile/ios/sripts -> mobile
readonly MOBILE_DIR="$(
  cd -- "$SCRIPT_DIR/../.." &&
  pwd
)"

readonly PROJECT_ROOT="$(
  cd -- "$MOBILE_DIR/.." &&
  pwd
)"

readonly IOS_DIR="$MOBILE_DIR/ios"
readonly IOS_APP_DIR="$IOS_DIR/app"
readonly WEB_DIR="$MOBILE_DIR/www"
readonly PACKAGE_FILE="$MOBILE_DIR/package.json"
readonly LOCK_FILE="$MOBILE_DIR/package-lock.json"

readonly LOG_PREFIX="[MedOrbits:iOS]"

# =============================================================================
# Logging
# =============================================================================

log_info() {
  printf '%s INFO: %s\n' "$LOG_PREFIX" "$*"
}

log_success() {
  printf '%s SUCCESS: %s\n' "$LOG_PREFIX" "$*"
}

log_warn() {
  printf '%s WARNING: %s\n' "$LOG_PREFIX" "$*" >&2
}

log_error() {
  printf '%s ERROR: %s\n' "$LOG_PREFIX" "$*" >&2
}

die() {
  log_error "$*"
  exit 1
}

section() {
  printf '\n'
  printf '%s\n' "============================================================"
  printf '%s\n' "$*"
  printf '%s\n' "============================================================"
}

# =============================================================================
# Error Handling
# =============================================================================

on_error() {
  local exit_code="$1"
  local line_number="$2"

  log_error "Command failed at line ${line_number}."
  log_error "Exit code: ${exit_code}"

  exit "$exit_code"
}

trap 'on_error "$?" "$LINENO"' ERR

# =============================================================================
# Platform Validation
# =============================================================================

check_platform() {
  section "Platform Validation"

  [[ "$(uname -s)" == "Darwin" ]] ||
    die "iOS preparation requires macOS."

  log_success "macOS detected."
}

# =============================================================================
# Command Validation
# =============================================================================

require_command() {
  local command_name="$1"

  command -v "$command_name" >/dev/null 2>&1 ||
    die "Required command not found: $command_name"
}

# =============================================================================
# Node.js Validation
# =============================================================================

version_at_least() {
  local actual="$1"
  local required="$2"

  ACTUAL_VERSION="$actual" REQUIRED_VERSION="$required" \
    node --input-type=module -e '
      const parse = value =>
        value.replace(/^v/, "").split(".").map(Number);

      const actual = parse(process.env.ACTUAL_VERSION);
      const required = parse(process.env.REQUIRED_VERSION);

      for (let i = 0; i < 3; i++) {
        const a = actual[i] || 0;
        const r = required[i] || 0;

        if (a > r) process.exit(0);
        if (a < r) process.exit(1);
      }

      process.exit(0);
    '
}

check_node() {
  section "Node.js Validation"

  require_command node
  require_command npm

  local node_version
  local npm_version

  node_version="$(node --version)"
  npm_version="$(npm --version)"

  log_info "Node.js: $node_version"
  log_info "npm: $npm_version"

  version_at_least "${node_version#v}" "22.19.0" ||
    die "Node.js 22.19.0 or newer is required."

  version_at_least "$npm_version" "10.9.0" ||
    die "npm 10.9.0 or newer is required."

  log_success "Node.js and npm requirements satisfied."
}

# =============================================================================
# Xcode Validation
# =============================================================================

check_xcode() {
  section "Xcode Validation"

  require_command xcodebuild

  local xcode_version

  xcode_version="$(
    xcodebuild -version |
      head -n 1
  )"

  log_info "$xcode_version"

  if ! xcode-select -p >/dev/null 2>&1; then
    die "Xcode command-line tools are not configured."
  fi

  log_success "Xcode installation detected."
}

# =============================================================================
# CocoaPods Validation
# =============================================================================

check_cocoapods() {
  section "CocoaPods Validation"

  if command -v pod >/dev/null 2>&1; then
    log_info "CocoaPods: $(pod --version)"
  else
    log_warn "CocoaPods is not installed."

    log_warn \
      "Install CocoaPods if an installed Capacitor plugin requires it."
  fi
}

# =============================================================================
# Project Structure Validation
# =============================================================================

check_project_structure() {
  section "Project Structure Validation"

  [[ -d "$MOBILE_DIR" ]] ||
    die "Mobile directory not found: $MOBILE_DIR"

  [[ -f "$PACKAGE_FILE" ]] ||
    die "Mobile package.json not found."

  [[ -f "$WEB_DIR/index.html" ]] ||
    die "Mobile web entry point not found: $WEB_DIR/index.html"

  log_success "Mobile project structure detected."
}

# =============================================================================
# Package Validation
# =============================================================================

check_package() {
  section "Package Configuration"

  node --input-type=module - "$PACKAGE_FILE" <<'NODE'
import fs from 'node:fs';

const packagePath = process.argv[2];

const pkg = JSON.parse(
  fs.readFileSync(packagePath, 'utf8')
);

if (pkg.name !== 'medorbits-mobile') {
  console.warn(
    '[MedOrbits] Package name differs from the expected mobile package name.'
  );
}

if (!pkg.version) {
  throw new Error('Mobile package version is missing.');
}

if (pkg.version !== '3.2.2') {
  console.warn(
    `[MedOrbits] Package version is ${pkg.version}, expected 3.2.2.`
  );
}

if (pkg.type !== 'module') {
  throw new Error('Mobile package must use ESM.');
}

console.log(`[MedOrbits] Package: ${pkg.name}`);
console.log(`[MedOrbits] Version: ${pkg.version}`);
console.log(`[MedOrbits] Module system: ${pkg.type}`);
NODE

  log_success "Package configuration validated."
}

# =============================================================================
# Dependency Installation
# =============================================================================

install_dependencies() {
  section "Dependency Installation"

  cd "$MOBILE_DIR"

  if [[ -f "$LOCK_FILE" ]]; then
    log_info "Installing locked npm dependencies."

    npm ci
  else
    log_warn "package-lock.json not found."
    log_info "Installing dependencies using npm install."

    npm install
  fi

  log_success "npm dependency installation completed."
}

# =============================================================================
# Capacitor Validation
# =============================================================================

check_capacitor() {
  section "Capacitor Validation"

  local capacitor_cli

  capacitor_cli="$MOBILE_DIR/node_modules/.bin/cap"

  [[ -x "$capacitor_cli" ]] ||
    die "Capacitor CLI not found. Check mobile package dependencies."

  local capacitor_config=""

  for candidate in \
    capacitor.config.ts \
    capacitor.config.js \
    capacitor.config.json \
    capacitor.config.mjs
  do
    if [[ -f "$MOBILE_DIR/$candidate" ]]; then
      capacitor_config="$MOBILE_DIR/$candidate"
      break
    fi
  done

  [[ -n "$capacitor_config" ]] ||
    die "Capacitor configuration file not found."

  log_info "Capacitor configuration: $capacitor_config"

  log_success "Capacitor CLI and configuration detected."
}

# =============================================================================
# iOS Platform Synchronization
# =============================================================================

sync_ios() {
  section "Capacitor iOS Synchronization"

  cd "$MOBILE_DIR"

  local capacitor_cli="$MOBILE_DIR/node_modules/.bin/cap"

  "$capacitor_cli" sync ios

  log_success "Capacitor iOS synchronization completed."
}

# =============================================================================
# iOS Project Verification
# =============================================================================

verify_ios_project() {
  section "iOS Project Verification"

  [[ -d "$IOS_DIR" ]] ||
    die "iOS platform directory was not generated."

  local project_found=false

  if find "$IOS_DIR" \
    -maxdepth 4 \
    \( -name "*.xcodeproj" -o -name "*.xcworkspace" \) \
    -print -quit |
    grep -q .
  then
    project_found=true
  fi

  [[ "$project_found" == true ]] ||
    die "No Xcode project or workspace found in $IOS_DIR."

  log_success "iOS Xcode project detected."
}

# =============================================================================
# Summary
# =============================================================================

print_summary() {
  section "Preparation Summary"

  printf 'Application : %s\n' "$APP_NAME"
  printf 'Version     : %s\n' "$SCRIPT_VERSION"
  printf 'Platform    : %s\n' "$PLATFORM_NAME"
  printf 'Mobile      : %s\n' "$MOBILE_DIR"
  printf 'iOS         : %s\n' "$IOS_DIR"
  printf 'Web assets  : %s\n' "$WEB_DIR"

  printf '\n'

  log_success "iOS preparation completed."
}

# =============================================================================
# Main
# =============================================================================

main() {
  section "$APP_NAME -- iOS Preparation"

  log_info "Script: $SCRIPT_NAME"
  log_info "Version: $SCRIPT_VERSION"

  check_platform
  check_node
  check_xcode
  check_cocoapods
  check_project_structure
  check_package

  install_dependencies

  check_capacitor
  sync_ios
  verify_ios_project

  print_summary
}

main "$@"
