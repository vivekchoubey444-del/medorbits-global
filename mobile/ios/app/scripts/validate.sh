#!/usr/bin/env bash

# =============================================================================
# MEDORBITS GLOBAL
# File: /mobile/ios/app/scripts/validate.sh
# Version: 3.2.2
# Purpose: iOS Project Validation
# =============================================================================

set -Eeuo pipefail

# -----------------------------------------------------------------------------
# Paths
# -----------------------------------------------------------------------------

SCRIPT_DIR="$(
    cd "$(dirname "${BASH_SOURCE[0]}")" && pwd
)"

APP_ROOT="$(
    cd "$SCRIPT_DIR/.." && pwd
)"

IOS_ROOT="$(
    cd "$APP_ROOT/.." && pwd
)"

PROJECT_FILE="$APP_ROOT/MedOrbits.xcodeproj"
CONFIG_DIR="$IOS_ROOT/config"
SCRIPTS_DIR="$IOS_ROOT/scripts"

# -----------------------------------------------------------------------------
# Configuration
# -----------------------------------------------------------------------------

PROJECT_NAME="MedOrbits"
EXPECTED_BUNDLE_ID="com.medorbits.app"
EXPECTED_VERSION="3.2.2"

ERRORS=0
WARNINGS=0
CHECKS=0

# -----------------------------------------------------------------------------
# Output
# -----------------------------------------------------------------------------

if [[ -t 1 ]]; then
    RED='\033[0;31m'
    GREEN='\033[0;32m'
    YELLOW='\033[0;33m'
    BLUE='\033[0;34m'
    RESET='\033[0m'
else
    RED=''
    GREEN=''
    YELLOW=''
    BLUE=''
    RESET=''
fi

log_info() {
    printf "${BLUE}[INFO]${RESET} %s\n" "$1"
}

log_success() {
    printf "${GREEN}[PASS]${RESET} %s\n" "$1"
}

log_warning() {
    printf "${YELLOW}[WARN]${RESET} %s\n" "$1"
    WARNINGS=$((WARNINGS + 1))
}

log_error() {
    printf "${RED}[FAIL]${RESET} %s\n" "$1"
    ERRORS=$((ERRORS + 1))
}

check_count() {
    CHECKS=$((CHECKS + 1))
}

# -----------------------------------------------------------------------------
# Error Handling
# -----------------------------------------------------------------------------

on_error() {
    local exit_code=$?
    local line_number="${1:-unknown}"

    printf "${RED}[ERROR]${RESET} Unexpected failure at line %s (exit %s)\n" \
        "$line_number" "$exit_code"

    exit "$exit_code"
}

trap 'on_error $LINENO' ERR

# -----------------------------------------------------------------------------
# Header
# -----------------------------------------------------------------------------

printf "\n"
printf "============================================================\n"
printf " MEDORBITS GLOBAL - iOS PROJECT VALIDATION\n"
printf "============================================================\n"
printf " Project : %s\n" "$PROJECT_NAME"
printf " Version : %s\n" "$EXPECTED_VERSION"
printf " App     : %s\n" "$APP_ROOT"
printf "============================================================\n\n"

# -----------------------------------------------------------------------------
# Required Commands
# -----------------------------------------------------------------------------

log_info "Checking required validation tools..."

for command_name in bash find grep; do
    check_count

    if command -v "$command_name" >/dev/null 2>&1; then
        log_success "$command_name is available"
    else
        log_error "$command_name is not installed"
    fi
done

# -----------------------------------------------------------------------------
# Operating System
# -----------------------------------------------------------------------------

check_count

if [[ "$(uname -s)" == "Darwin" ]]; then
    log_success "Running on macOS"
else
    log_warning "Not running on macOS; Xcode validation is unavailable"
fi

# -----------------------------------------------------------------------------
# Xcode Tools
# -----------------------------------------------------------------------------

if [[ "$(uname -s)" == "Darwin" ]]; then

    for command_name in xcodebuild plutil; do
        check_count

        if command -v "$command_name" >/dev/null 2>&1; then
            log_success "$command_name is available"
        else
            log_error "$command_name is not installed"
        fi
    done

    if command -v xcodebuild >/dev/null 2>&1; then
        log_info "Installed Xcode version:"
        xcodebuild -version || log_warning "Unable to read Xcode version"
    fi
fi

# -----------------------------------------------------------------------------
# Node.js and npm
# -----------------------------------------------------------------------------

for command_name in node npm; do
    check_count

    if command -v "$command_name" >/dev/null 2>&1; then
        log_success "$command_name is available"
    else
        log_warning "$command_name is not installed"
    fi
done

# -----------------------------------------------------------------------------
# Required Project Structure
# -----------------------------------------------------------------------------

log_info "Checking required project files..."

required_files=(
    "$IOS_ROOT/package.json"
    "$IOS_ROOT/manifest.json"
    "$APP_ROOT/README.md"
    "$APP_ROOT/.gitignore"
    "$PROJECT_FILE/project.pbxproj"
    "$CONFIG_DIR/Shared.xcconfig"
    "$CONFIG_DIR/Debug.xcconfig"
    "$CONFIG_DIR/Staging.xcconfig"
    "$CONFIG_DIR/Release.xcconfig"
    "$CONFIG_DIR/Entitlements/Development.entitlements"
    "$CONFIG_DIR/Entitlements/Staging.entitlements"
    "$CONFIG_DIR/Entitlements/Production.entitlements"
    "$CONFIG_DIR/Export/ExportOptions.plist"
)

for file_path in "${required_files[@]}"; do
    check_count

    if [[ -f "$file_path" ]]; then
        log_success "Found: ${file_path#"$IOS_ROOT/"}"
    else
        log_error "Missing: ${file_path#"$IOS_ROOT/"}"
    fi
done

# -----------------------------------------------------------------------------
# Required Directories
# -----------------------------------------------------------------------------

required_directories=(
    "$APP_ROOT"
    "$APP_ROOT/MedOrbits"
    "$APP_ROOT/scripts"
    "$CONFIG_DIR"
    "$CONFIG_DIR/Entitlements"
    "$IOS_ROOT/docs"
)

for directory_path in "${required_directories[@]}"; do
    check_count

    if [[ -d "$directory_path" ]]; then
        log_success "Directory exists: ${directory_path#"$IOS_ROOT/"}"
    else
        log_warning "Directory missing: ${directory_path#"$IOS_ROOT/"}"
    fi
done

# -----------------------------------------------------------------------------
# JSON Validation
# -----------------------------------------------------------------------------

log_info "Validating JSON files..."

if command -v node >/dev/null 2>&1; then

    json_files=(
        "$IOS_ROOT/package.json"
        "$IOS_ROOT/manifest.json"
    )

    if [[ -f "$IOS_ROOT/package-lock.json" ]]; then
        json_files+=("$IOS_ROOT/package-lock.json")
    else
        log_warning "package-lock.json is missing"
    fi

    for json_file in "${json_files[@]}"; do
        if [[ ! -f "$json_file" ]]; then
            continue
        fi

        check_count

        if node -e '
            const fs = require("node:fs");
            JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
        ' "$json_file"; then
            log_success "Valid JSON: ${json_file#"$IOS_ROOT/"}"
        else
            log_error "Invalid JSON: ${json_file#"$IOS_ROOT/"}"
        fi
    done
else
    log_warning "JSON validation skipped: Node.js unavailable"
fi

# -----------------------------------------------------------------------------
# Package Metadata Validation
# -----------------------------------------------------------------------------

PACKAGE_FILE="$IOS_ROOT/package.json"

if [[ -f "$PACKAGE_FILE" ]] && command -v node >/dev/null 2>&1; then

    check_count

    if node - "$PACKAGE_FILE" <<'NODE'
const fs = require("node:fs");
const pkg = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));

const valid =
    pkg.name === "medorbits-mobile-ios" &&
    pkg.version === "3.2.2" &&
    pkg.private === true &&
    pkg.dependencies?.["@capacitor/core"] &&
    pkg.dependencies?.["@capacitor/ios"] &&
    pkg.devDependencies?.["@capacitor/cli"];

if (!valid) {
    console.error("Package metadata or Capacitor dependencies are inconsistent.");
    process.exit(1);
}
NODE
    then
        log_success "Package metadata and Capacitor dependencies verified"
    else
        log_error "Package metadata validation failed"
    fi
fi

# -----------------------------------------------------------------------------
# Property List Validation
# -----------------------------------------------------------------------------

log_info "Validating property lists..."

if command -v plutil >/dev/null 2>&1; then

    plist_files=(
        "$CONFIG_DIR/Entitlements/Development.entitlements"
        "$CONFIG_DIR/Entitlements/Staging.entitlements"
        "$CONFIG_DIR/Entitlements/Production.entitlements"
        "$CONFIG_DIR/Export/ExportOptions.plist"
        "$CONFIG_DIR/PrivacyInfo.xcprivacy"
        "$CONFIG_DIR/Info.plist"
    )

    for plist_file in "${plist_files[@]}"; do
        if [[ ! -f "$plist_file" ]]; then
            if [[ "$plist_file" == "$CONFIG_DIR/Info.plist" ]]; then
                log_warning "Info.plist missing; Info.plist.example is only a template"
            fi
            continue
        fi

        check_count

        if plutil -lint "$plist_file" >/dev/null 2>&1; then
            log_success "Valid plist: ${plist_file#"$IOS_ROOT/"}"
        else
            log_error "Invalid plist: ${plist_file#"$IOS_ROOT/"}"
        fi
    done
else
    log_warning "Property list validation skipped: plutil unavailable"
fi

# -----------------------------------------------------------------------------
# Xcode Project Validation
# -----------------------------------------------------------------------------

log_info "Checking Xcode project..."

if [[ -f "$PROJECT_FILE/project.pbxproj" ]]; then

    check_count

    if grep -q "PRODUCT_BUNDLE_IDENTIFIER" "$PROJECT_FILE/project.pbxproj"; then
        log_success "Xcode project contains bundle identifier settings"
    else
        log_warning "Bundle identifier setting not found in project file"
    fi

    check_count

    if grep -q "MedOrbits" "$PROJECT_FILE/project.pbxproj"; then
        log_success "MedOrbits project references found"
    else
        log_error "MedOrbits project references missing"
    fi

else
    log_warning "Xcode project file unavailable; project checks skipped"
fi

# -----------------------------------------------------------------------------
# XCConfig Validation
# -----------------------------------------------------------------------------

log_info "Checking environment configuration..."

xcconfig_files=(
    "$CONFIG_DIR/Shared.xcconfig"
    "$CONFIG_DIR/Debug.xcconfig"
    "$CONFIG_DIR/Staging.xcconfig"
    "$CONFIG_DIR/Release.xcconfig"
)

for config_file in "${xcconfig_files[@]}"; do

    if [[ ! -f "$config_file" ]]; then
        continue
    fi

    check_count

    if grep -q '#include "Shared.xcconfig"' "$config_file" ||
       [[ "$config_file" == "$CONFIG_DIR/Shared.xcconfig" ]]; then
        log_success "Configuration include verified: $(basename "$config_file")"
    else
        log_warning "Shared.xcconfig include not found: $(basename "$config_file")"
    fi
done

# -----------------------------------------------------------------------------
# Entitlements Reference Validation
# -----------------------------------------------------------------------------

log_info "Checking signing entitlement references..."

check_entitlement_reference() {
    local config_file="$1"
    local expected_file="$2"

    if [[ ! -f "$config_file" ]]; then
        return
    fi

    check_count

    if grep -Fq "CODE_SIGN_ENTITLEMENTS = $expected_file" "$config_file"; then
        log_success "Entitlements configured: $(basename "$config_file")"
    else
        log_warning "Entitlements reference missing or different in $(basename "$config_file")"
    fi
}

check_entitlement_reference \
    "$CONFIG_DIR/Debug.xcconfig" \
    "config/Entitlements/Development.entitlements"

check_entitlement_reference \
    "$CONFIG_DIR/Staging.xcconfig" \
    "config/Entitlements/Staging.entitlements"

check_entitlement_reference \
    "$CONFIG_DIR/Release.xcconfig" \
    "config/Entitlements/Production.entitlements"

# -----------------------------------------------------------------------------
# Secrets Validation
# -----------------------------------------------------------------------------

log_info "Checking local secrets configuration..."

if [[ -f "$CONFIG_DIR/Secrets.xcconfig" ]]; then
    log_success "Local Secrets.xcconfig exists"
else
    log_warning "Secrets.xcconfig not found; create it from Secrets.example.xcconfig"
fi

if [[ -f "$CONFIG_DIR/Secrets.example.xcconfig" ]]; then
    log_success "Secrets example template exists"
else
    log_warning "Secrets.example.xcconfig template missing"
fi

# -----------------------------------------------------------------------------
# Swift Source Validation
# -----------------------------------------------------------------------------

log_info "Checking Swift source files..."

swift_file_count=0

while IFS= read -r -d '' swift_file; do
    swift_file_count=$((swift_file_count + 1))
done < <(find "$APP_ROOT/MedOrbits" -type f -name '*.swift' -print0)

if [[ "$swift_file_count" -gt 0 ]]; then
    log_success "Found $swift_file_count Swift source file(s)"
else
    log_warning "No Swift source files found"
fi

if command -v swiftc >/dev/null 2>&1; then
    log_success "Swift compiler is available"
else
    log_warning "Swift compiler unavailable; syntax validation skipped"
fi

if command -v swiftlint >/dev/null 2>&1; then
    check_count

    if swiftlint lint --quiet "$APP_ROOT/MedOrbits"; then
        log_success "SwiftLint validation passed"
    else
        log_error "SwiftLint validation failed"
    fi
else
    log_warning "SwiftLint not installed; lint validation skipped"
fi

# -----------------------------------------------------------------------------
# Shell Script Syntax Validation
# -----------------------------------------------------------------------------

log_info "Checking shell scripts..."

shell_file_count=0

while IFS= read -r -d '' shell_file; do
    shell_file_count=$((shell_file_count + 1))
    check_count

    if bash -n "$shell_file"; then
        log_success "Valid shell syntax: ${shell_file#"$IOS_ROOT/"}"
    else
        log_error "Shell syntax error: ${shell_file#"$IOS_ROOT/"}"
    fi
done < <(
    find "$IOS_ROOT/scripts" "$APP_ROOT/scripts" \
        -type f -name '*.sh' -print0 2>/dev/null || true
)

if [[ "$shell_file_count" -eq 0 ]]; then
    log_warning "No shell scripts found"
fi

# -----------------------------------------------------------------------------
# Capacitor Dependency Validation
# -----------------------------------------------------------------------------

log_info "Checking installed Capacitor dependencies..."

if [[ -d "$IOS_ROOT/node_modules" ]]; then

    check_count

    if [[ -d "$IOS_ROOT/node_modules/@capacitor/core" ]] &&
       [[ -d "$IOS_ROOT/node_modules/@capacitor/ios" ]] &&
       [[ -d "$IOS_ROOT/node_modules/@capacitor/cli" ]]; then
        log_success "Capacitor packages are installed"
    else
        log_warning "One or more Capacitor packages are missing"
    fi

else
    log_warning "node_modules not found; run npm ci in the iOS package root"
fi

# -----------------------------------------------------------------------------
# Capacitor Configuration Validation
# -----------------------------------------------------------------------------

capacitor_config_found=false

for capacitor_config in \
    "$IOS_ROOT/capacitor.config.ts" \
    "$IOS_ROOT/capacitor.config.json" \
    "$IOS_ROOT/capacitor.config.js" \
    "$IOS_ROOT/../capacitor.config.ts" \
    "$IOS_ROOT/../capacitor.config.json"; do

    if [[ -f "$capacitor_config" ]]; then
        capacitor_config_found=true
        log_success "Capacitor configuration found: $capacitor_config"
        break
    fi
done

if [[ "$capacitor_config_found" == false ]]; then
    log_warning "Capacitor configuration not found in expected locations"
fi

# -----------------------------------------------------------------------------
# Git Ignore Validation
# -----------------------------------------------------------------------------

log_info "Checking Git ignore configuration..."

if [[ -f "$APP_ROOT/.gitignore" ]]; then

    check_count

    if grep -q 'Secrets.xcconfig' "$APP_ROOT/.gitignore"; then
        log_success "Secrets configuration is excluded from Git"
    else
        log_warning "Secrets.xcconfig ignore rule not found"
    fi

    check_count

    if grep -q 'GoogleService-Info.plist' "$APP_ROOT/.gitignore"; then
        log_success "Firebase configuration is excluded from Git"
    else
        log_warning "Firebase configuration ignore rule not found"
    fi
else
    log_error "App .gitignore file is missing"
fi

# -----------------------------------------------------------------------------
# Build Configuration Consistency
# -----------------------------------------------------------------------------

log_info "Checking production identity..."

RELEASE_CONFIG="$CONFIG_DIR/Release.xcconfig"

if [[ -f "$RELEASE_CONFIG" ]]; then

    check_count

    if grep -Fq "PRODUCT_BUNDLE_IDENTIFIER = $EXPECTED_BUNDLE_ID" "$RELEASE_CONFIG"; then
        log_success "Production bundle identifier matches expected value"
    else
        log_error "Production bundle identifier mismatch"
    fi

    check_count

    if grep -Fq "MARKETING_VERSION = $EXPECTED_VERSION" "$RELEASE_CONFIG"; then
        log_success "Production version matches expected value"
    else
        log_warning "Production version differs from expected value"
    fi
fi

# -----------------------------------------------------------------------------
# Summary
# -----------------------------------------------------------------------------

printf "\n"
printf "============================================================\n"
printf " VALIDATION SUMMARY\n"
printf "============================================================\n"
printf " Checks   : %s\n" "$CHECKS"
printf " Errors   : %s\n" "$ERRORS"
printf " Warnings : %s\n" "$WARNINGS"
printf "============================================================\n"

if [[ "$ERRORS" -gt 0 ]]; then
    printf "${RED}[FAILED]${RESET} iOS validation found errors.\n\n"
    exit 1
fi

if [[ "$WARNINGS" -gt 0 ]]; then
    printf "${YELLOW}[PASSED WITH WARNINGS]${RESET} Review warnings before release.\n\n"
    exit 0
fi

printf "${GREEN}[PASSED]${RESET} All validation checks passed.\n\n"

exit 0

# =============================================================================
# END
# =============================================================================
