
#!/usr/bin/env bash
# ==============================================================================
# MEDORBITS - COMMIT MESSAGE VALIDATOR TEST SUITE
# File: .github/scripts/test-validate-commit-message.sh
# Version: 4.0.0
# Bash: 4+
#
# Tests validate-commit-message.sh v4.x
#
# Exit codes:
#   0 = All tests passed
#   1 = One or more tests failed
#   2 = Test suite configuration or execution error
#
# Safety:
#   - Uses an isolated temporary directory
#   - Does not modify repository files
#   - Cleans up temporary files on exit
# ==============================================================================

set -Eeuo pipefail
IFS=$'\n\t'
umask 077

# ==============================================================================
# CONFIGURATION
# ==============================================================================

readonly SCRIPT_NAME="test-validate-commit-message.sh"
readonly VERSION="4.0.0"

readonly SCRIPT_DIR="$(
    cd -- "$(dirname -- "${BASH_SOURCE[0]}")" &&
    pwd -P
)"

readonly VALIDATOR="${SCRIPT_DIR}/validate-commit-message.sh"

readonly MAX_MESSAGE_SIZE=1048576

# ==============================================================================
# LOGGING
# ==============================================================================

log() {
    printf '[TEST] %s\n' "$*"
}

log_error() {
    printf '[ERROR] %s\n' "$*" >&2
}

# ==============================================================================
# TEMPORARY DIRECTORY
# ==============================================================================

TEMP_DIR=""

cleanup() {
    if [[ -n "$TEMP_DIR" && -d "$TEMP_DIR" ]]; then
        rm -rf -- "$TEMP_DIR"
    fi
}

trap cleanup EXIT

trap '
    printf "\n[ERROR] Test suite interrupted.\n" >&2
    exit 2
' INT TERM

# ==============================================================================
# DEPENDENCY VALIDATION
# ==============================================================================

for dependency in \
    bash mktemp cmp cp wc od awk grep tr sed rm mkdir ln
do
    if ! command -v "$dependency" >/dev/null 2>&1; then
        log_error "Required command unavailable: ${dependency}"
        exit 2
    fi
done

if (( BASH_VERSINFO[0] < 4 )); then
    log_error "Bash 4 or later is required."
    exit 2
fi

# ==============================================================================
# VALIDATOR AVAILABILITY
# ==============================================================================

if [[ ! -f "$VALIDATOR" || -L "$VALIDATOR" ]]; then
    log_error "Validator is missing or is a symbolic link."
    exit 2
fi

if [[ ! -r "$VALIDATOR" ]]; then
    log_error "Validator is not readable."
    exit 2
fi

# ==============================================================================
# TEMPORARY DIRECTORY INITIALIZATION
# ==============================================================================

TEMP_DIR="$(
    mktemp -d "${TMPDIR:-/tmp}/medorbits-commit-tests.XXXXXX"
)" || {
    log_error "Unable to create temporary directory."
    exit 2
}

readonly TEMP_DIR

# ==============================================================================
# TEST COUNTERS
# ==============================================================================

TOTAL=0
PASSED=0
FAILED=0

# ==============================================================================
# TEST RESULT HANDLING
# ==============================================================================

record_result() {
    local name="$1"
    local expected="$2"
    local actual="$3"

    TOTAL=$((TOTAL + 1))

    if [[ "$actual" == "$expected" ]]; then
        PASSED=$((PASSED + 1))
        printf '[PASS] %s\n' "$name"
    else
        FAILED=$((FAILED + 1))

        printf '[FAIL] %s\n' "$name"
        printf '       Expected exit code: %s\n' "$expected"
        printf '       Actual exit code:   %s\n' "$actual"

        if [[ -s "${TEMP_DIR}/stdout.log" ]]; then
            printf '       Standard output:\n'
            sed 's/^/         /' "${TEMP_DIR}/stdout.log"
        fi

        if [[ -s "${TEMP_DIR}/stderr.log" ]]; then
            printf '       Standard error:\n'
            sed 's/^/         /' "${TEMP_DIR}/stderr.log"
        fi
    fi
}

# ==============================================================================
# EXECUTION HELPERS
# ==============================================================================

execute_validator() {
    local message_file="$1"
    local actual

    : > "${TEMP_DIR}/stdout.log"
    : > "${TEMP_DIR}/stderr.log"

    if bash "$VALIDATOR" "$message_file" \
        >"${TEMP_DIR}/stdout.log" \
        2>"${TEMP_DIR}/stderr.log"; then
        actual=0
    else
        actual=$?
    fi

    printf '%s' "$actual"
}

run_case() {
    local name="$1"
    local expected="$2"
    local message="$3"
    local max_subject="${4:-}"
    local max_header="${5:-}"

    local message_file
    local actual

    message_file="${TEMP_DIR}/message-$((TOTAL + 1)).txt"

    printf '%s' "$message" > "$message_file"

    : > "${TEMP_DIR}/stdout.log"
    : > "${TEMP_DIR}/stderr.log"

    if [[ -n "$max_subject" || -n "$max_header" ]]; then
        if env \
            MAX_SUBJECT_LENGTH="${max_subject:-100}" \
            MAX_HEADER_LENGTH="${max_header:-120}" \
            bash "$VALIDATOR" "$message_file" \
            >"${TEMP_DIR}/stdout.log" \
            2>"${TEMP_DIR}/stderr.log"; then
            actual=0
        else
            actual=$?
        fi
    else
        if bash "$VALIDATOR" "$message_file" \
            >"${TEMP_DIR}/stdout.log" \
            2>"${TEMP_DIR}/stderr.log"; then
            actual=0
        else
            actual=$?
        fi
    fi

    record_result "$name" "$expected" "$actual"
}

run_command_case() {
    local name="$1"
    local expected="$2"

    shift 2

    local actual

    : > "${TEMP_DIR}/stdout.log"
    : > "${TEMP_DIR}/stderr.log"

    if bash "$VALIDATOR" "$@" \
        >"${TEMP_DIR}/stdout.log" \
        2>"${TEMP_DIR}/stderr.log"; then
        actual=0
    else
        actual=$?
    fi

    record_result "$name" "$expected" "$actual"
}

run_file_case() {
    local name="$1"
    local expected="$2"
    local message_file="$3"

    local actual

    actual="$(execute_validator "$message_file")"

    record_result "$name" "$expected" "$actual"
}

# ==============================================================================
# VALID COMMIT MESSAGE TESTS
# ==============================================================================

echo
echo "============================================================"
echo "VALID COMMIT MESSAGE TESTS"
echo "============================================================"

run_case "Basic feature" 0 \
    "feat: add login page"

run_case "Feature with scope" 0 \
    "feat(auth): add login validation"

run_case "Fix with scope" 0 \
    "fix(api): handle missing response"

run_case "Documentation update" 0 \
    "docs: update installation guide"

run_case "Style update" 0 \
    "style(ui): improve button spacing"

run_case "Refactoring" 0 \
    "refactor(core): simplify configuration"

run_case "Performance improvement" 0 \
    "perf(database): optimize query execution"

run_case "Test update" 0 \
    "test(auth): add authentication tests"

run_case "Build update" 0 \
    "build: update build configuration"

run_case "CI update" 0 \
    "ci: improve workflow validation"

run_case "Chore update" 0 \
    "chore: clean unused files"

run_case "Revert update" 0 \
    "revert: restore previous configuration"

run_case "Security update" 0 \
    "security(auth): strengthen token validation"

run_case "Scope with slash" 0 \
    "fix(api/auth): handle expired sessions"

run_case "Scope with underscore" 0 \
    "fix(user_profile): correct field mapping"

run_case "Scope with dot" 0 \
    "feat(api.v2): add endpoint"

run_case "Scope with hyphen" 0 \
    "feat(user-panel): add dashboard"

run_case "Uppercase subject" 0 \
    "feat: Add dashboard"

run_case "Numeric subject" 0 \
    "fix: resolve error 404"

run_case "Commit message with body" 0 \
    $'feat(auth): add login\n\nAdd fallback validation.'

run_case "Commit message with footer" 0 \
    $'fix(api): handle timeout\n\nFixes #123'

run_case "Subject at maximum length" 0 \
    "feat: $(printf '%0100d' 0)"

run_case "Breaking change without scope" 0 \
    "feat!: change authentication protocol"

run_case "Breaking change with scope" 0 \
    "feat(api)!: remove legacy endpoint"

run_case "Breaking change with complex scope" 0 \
    "refactor(api/v2-auth)!: change response format"

run_case "Subject with numbers and punctuation" 0 \
    "fix: resolve HTTP 500 error."

run_case "Subject with hyphen" 0 \
    "feat: add role-based access"

run_case "Subject with slash" 0 \
    "docs: update setup/linux guide"

run_case "Final line without newline" 0 \
    "feat: support missing final newline"

run_case "Header exactly 120 characters" 0 \
    "feat($(printf '%0111d' 0 | tr '0' 'x')): a"

run_case "Uppercase scope" 0 \
    "feat(API): add endpoint"

# ==============================================================================
# INVALID COMMIT MESSAGE TESTS
# ==============================================================================

echo
echo "============================================================"
echo "INVALID COMMIT MESSAGE TESTS"
echo "============================================================"

run_case "Empty message" 1 ""

run_case "Missing type" 1 \
    "add login page"

run_case "Missing colon" 1 \
    "feat add login page"

run_case "Missing space after colon" 1 \
    "feat:add login page"

run_case "Uppercase type" 1 \
    "Feat: add login page"

run_case "Unsupported type" 1 \
    "update: add login page"

run_case "Empty scope" 1 \
    "feat(): add login page"

run_case "Empty subject" 1 \
    "feat: "

run_case "Subject begins with period" 1 \
    "feat: .add login validation"

run_case "Subject begins with hyphen" 1 \
    "feat: -add login validation"

run_case "Subject begins with underscore" 1 \
    "feat: _add login validation"

run_case "Subject begins with punctuation" 1 \
    "feat: !add login validation"

run_case "Leading whitespace" 1 \
    " feat: add login page"

run_case "Trailing header whitespace" 1 \
    "feat: add login page "

run_case "Subject longer than 100 characters" 1 \
    "feat: $(printf '%0101d' 0)"

run_case "Invalid scope with spaces" 1 \
    "feat(user profile): add login"

run_case "Merge commit" 1 \
    "Merge branch 'feature/login'"

run_case "Fixup commit" 1 \
    "fixup! feat: add login"

run_case "Squash commit" 1 \
    "squash! feat: add login"

run_case "Amend commit" 1 \
    "amend! feat: add login"

run_case "Conflict marker" 1 \
    "feat: add <<<<<<< conflict"

run_case "Header with tabs" 1 \
    $'feat:\tadd login page'

run_case "Header with CRLF" 1 \
    $'feat: add login page\r'

run_case "Header with BOM" 1 \
    $'\xEF\xBB\xBFfeat: add login page'

run_case "Header exceeding maximum length" 1 \
    "feat($(printf '%0112d' 0 | tr '0' 'x')): a"

run_case "Generic subject update" 1 \
    "feat: update"

run_case "Generic subject changes" 1 \
    "fix: changes"

run_case "Breaking marker in wrong position" 1 \
    "feat(api):! change response"

run_case "Multiple breaking markers" 1 \
    "feat(api)!!: change response"

run_case "Multiple spaces after colon" 1 \
    "feat:  add login page"

run_case "Invalid scope characters" 1 \
    "feat(api@v2): add endpoint"

run_case "Empty header with body" 1 \
    $'\n\nCommit body without header'

# ==============================================================================
# BINARY AND FILE SIZE TESTS
# ==============================================================================

echo
echo "============================================================"
echo "BINARY AND FILE SIZE TESTS"
echo "============================================================"

NULL_FILE="${TEMP_DIR}/null-byte-message.txt"

printf 'feat: add login\0page' > "$NULL_FILE"

run_file_case \
    "Null byte in complete message" \
    1 \
    "$NULL_FILE"

BOM_BODY_FILE="${TEMP_DIR}/bom-body-message.txt"

printf 'feat: add login\n\n\357\273\277body' > "$BOM_BODY_FILE"

run_file_case \
    "BOM at start of body" \
    0 \
    "$BOM_BODY_FILE"

CR_BODY_FILE="${TEMP_DIR}/cr-body-message.txt"

printf 'feat: add login\n\nBody with CR\rcharacter' > "$CR_BODY_FILE"

run_file_case \
    "Carriage return in body" \
    1 \
    "$CR_BODY_FILE"

OVERSIZED_FILE="${TEMP_DIR}/oversized-message.txt"

{
    printf 'feat: add login\n'
    head -c "$MAX_MESSAGE_SIZE" /dev/zero | tr '\000' 'x'
} > "$OVERSIZED_FILE"

run_file_case \
    "Message exceeding 1 MB" \
    1 \
    "$OVERSIZED_FILE"

# ==============================================================================
# CUSTOM CONFIGURATION TESTS
# ==============================================================================

echo
echo "============================================================"
echo "CUSTOM CONFIGURATION TESTS"
echo "============================================================"

run_case "Custom subject limit accepts exact length" 0 \
    "feat: abcde" 5

run_case "Custom subject limit rejects excessive length" 1 \
    "feat: abcdef" 5

run_case "Custom header limit rejects excessive length" 1 \
    "feat: hello" 100 10

run_case "Invalid zero subject limit" 2 \
    "feat: add login" 0

run_case "Invalid nonnumeric subject limit" 2 \
    "feat: add login" invalid

run_case "Invalid zero header limit" 2 \
    "feat: add login" 100 0

run_case "Subject limit above configuration maximum" 2 \
    "feat: add login" 10001

run_case "Header limit above configuration maximum" 2 \
    "feat: add login" 100 10001

# ==============================================================================
# ARGUMENT AND FILE VALIDATION TESTS
# ==============================================================================

echo
echo "============================================================"
echo "ARGUMENT AND FILE VALIDATION TESTS"
echo "============================================================"

run_command_case "Help option" 0 --help

run_command_case "Version option" 0 --version

run_command_case "Missing argument" 2

run_command_case "Too many arguments" 2 \
    "${TEMP_DIR}/one.txt" \
    "${TEMP_DIR}/two.txt"

run_command_case "Missing input file" 2 \
    "${TEMP_DIR}/does-not-exist.txt"

mkdir -p "${TEMP_DIR}/directory-input"

run_command_case "Directory supplied instead of file" 2 \
    "${TEMP_DIR}/directory-input"

# ==============================================================================
# SYMBOLIC LINK TEST
# ==============================================================================

echo
echo "============================================================"
echo "SYMBOLIC LINK TESTS"
echo "============================================================"

SYMLINK_TARGET="${TEMP_DIR}/symlink-target.txt"
SYMLINK_FILE="${TEMP_DIR}/symlink-message.txt"

printf '%s\n' "feat: test symlink rejection" > "$SYMLINK_TARGET"

if ln -s "$SYMLINK_TARGET" "$SYMLINK_FILE"; then
    run_file_case \
        "Symbolic-link input is rejected" \
        2 \
        "$SYMLINK_FILE"
else
    log_error "Unable to create symlink test fixture."
    exit 2
fi

# ==============================================================================
# INPUT IMMUTABILITY TEST
# ==============================================================================

echo
echo "============================================================"
echo "INPUT IMMUTABILITY TEST"
echo "============================================================"

SAFETY_FILE="${TEMP_DIR}/immutable-message.txt"

printf '%s\n' \
    "feat(core): verify input immutability" \
    > "$SAFETY_FILE"

cp -- "$SAFETY_FILE" "${TEMP_DIR}/immutable-original.txt"

if bash "$VALIDATOR" "$SAFETY_FILE" \
    >"${TEMP_DIR}/stdout.log" \
    2>"${TEMP_DIR}/stderr.log"; then

    if cmp -s "$SAFETY_FILE" "${TEMP_DIR}/immutable-original.txt"; then
        record_result "Validator does not modify input file" 0 0
    else
        record_result "Validator does not modify input file" 0 1
    fi
else
    actual=$?
    record_result "Validator does not modify input file" 0 "$actual"
fi

# ==============================================================================
# TEST REPORT
# ==============================================================================

echo
echo "============================================================"
echo "MEDORBITS COMMIT VALIDATOR TEST REPORT"
echo "============================================================"

printf 'Version     : %s\n' "$VERSION"
printf 'Validator   : %s\n' "$VALIDATOR"
printf 'Total tests : %d\n' "$TOTAL"
printf 'Passed      : %d\n' "$PASSED"
printf 'Failed      : %d\n' "$FAILED"

if (( TOTAL > 0 )); then
    printf 'Pass rate   : %d%%\n' "$((PASSED * 100 / TOTAL))"
fi

echo "============================================================"

if (( FAILED > 0 )); then
    printf '[FAILED] %d test(s) failed.\n' "$FAILED"
    exit 1
fi

printf '[SUCCESS] All %d tests passed.\n' "$TOTAL"
exit 0

# ==============================================================================
# END OF MEDORBITS COMMIT MESSAGE VALIDATOR TEST SUITE
# ==============================================================================
