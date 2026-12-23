#!/usr/bin/env sh
# =============================================================================
# MEDORBITS GLOBAL
# FILESYSTEM UTILITIES
# File: shell/functions/filesystem.sh
# Version: 2.0.0
# Project: MedOrbits Global 4.1.0
# Policy: MO-SHELL-FILESYSTEM-002
# Runtime: POSIX sh
#
# PURPOSE
#   Centralized filesystem operations for repository scripts and automation.
#
# FEATURES
#   - File, directory and symbolic-link inspection
#   - File and directory validation
#   - Read, write and execute permission checks
#   - Directory and private-file creation
#   - Project path validation
#   - File size, line count and metadata
#   - Permission management
#   - Temporary file and directory management
#   - Controlled file removal and copying
#   - Directory content inspection
#
# USAGE
#   . "$MEDORBITS_PROJECT_ROOT/shell/functions/filesystem.sh"
#   medorbits_fs_file_exists package.json
#   medorbits_fs_require_directory src
#   medorbits_fs_project_path data/manifest.json
#
# REQUIREMENTS
#   - POSIX-compatible sh
#   - Standard POSIX utilities
#
# SAFETY
#   - No filesystem changes during initialization.
#   - Private creation uses umask 077.
#   - Existing symbolic-link targets are rejected by creation helpers.
#   - Project containment resolves the physical parent directory.
#   - Temporary cleanup does not recursively delete directories.
# =============================================================================

# =============================================================================
# 00. LOAD GUARD
# =============================================================================

if [ "${MEDORBITS_FILESYSTEM_LOADED:-false}" = "true" ]; then
  return 0 2>/dev/null || exit 0
fi

# =============================================================================
# 01. PROJECT ROOT VALIDATION
# =============================================================================

if [ -z "${MEDORBITS_PROJECT_ROOT:-}" ] ||
  [ ! -d "$MEDORBITS_PROJECT_ROOT" ]; then
  printf '[ERROR] MEDORBITS_PROJECT_ROOT must be initialized before filesystem.sh.\n' >&2
  return 1 2>/dev/null || exit 1
fi

MEDORBITS_FS_ROOT="$(
  CDPATH= cd -P "$MEDORBITS_PROJECT_ROOT" 2>/dev/null &&
  pwd -P
)" || {
  printf '[ERROR] Unable to resolve project root.\n' >&2
  return 1 2>/dev/null || exit 1
}

MEDORBITS_FILESYSTEM_VERSION="2.0.0"
MEDORBITS_FILESYSTEM_POLICY="MO-SHELL-FILESYSTEM-002"

# =============================================================================
# 02. INTERNAL HELPERS
# =============================================================================

medorbits_fs_error() {
  printf '[ERROR] %s\n' "$*" >&2
}

medorbits_fs_warning() {
  printf '[WARN] %s\n' "$*" >&2
}

medorbits_fs_info() {
  printf '[INFO] %s\n' "$*"
}

medorbits_fs_require_path() {
  if [ "$#" -ne 1 ] || [ -z "$1" ]; then
    medorbits_fs_error "A non-empty path argument is required."
    return 2
  fi

  return 0
}

medorbits_fs_absolute_path() {
  medorbits_fs_require_path "$@" || return $?

  case "$1" in
    /*)
      printf '%s\n' "$1"
      ;;
    *)
      printf '%s/%s\n' "$PWD" "$1"
      ;;
  esac
}

medorbits_fs_is_safe_name() {
  [ "$#" -eq 1 ] || return 1

  case "$1" in
    ""|.|..|*/*)
      return 1
      ;;
    *)
      return 0
      ;;
  esac
}

# Resolve an existing directory to its physical path.
medorbits_fs_resolve_directory() {
  medorbits_fs_require_path "$@" || return $?

  if [ ! -d "$1" ] || [ -L "$1" ]; then
    return 1
  fi

  CDPATH= cd -P "$1" 2>/dev/null &&
    pwd -P
}

# Resolve the physical parent directory of a file path.
# The final component is not followed, allowing callers to inspect symlinks.
medorbits_fs_resolve_parent() {
  medorbits_fs_require_path "$@" || return $?

  MEDORBITS_FS_PARENT="$(dirname "$1")"

  if [ ! -d "$MEDORBITS_FS_PARENT" ]; then
    return 1
  fi

  CDPATH= cd -P "$MEDORBITS_FS_PARENT" 2>/dev/null &&
    pwd -P
}

# =============================================================================
# 03. BASIC FILESYSTEM CHECKS
# =============================================================================

medorbits_fs_file_exists() {
  medorbits_fs_require_path "$@" || return $?
  [ -f "$1" ]
}

medorbits_fs_directory_exists() {
  medorbits_fs_require_path "$@" || return $?
  [ -d "$1" ]
}

medorbits_fs_path_exists() {
  medorbits_fs_require_path "$@" || return $?
  [ -e "$1" ] || [ -L "$1" ]
}

medorbits_fs_is_symlink() {
  medorbits_fs_require_path "$@" || return $?
  [ -L "$1" ]
}

medorbits_fs_is_regular_file() {
  medorbits_fs_require_path "$@" || return $?
  [ -f "$1" ] && [ ! -L "$1" ]
}

medorbits_fs_is_regular_directory() {
  medorbits_fs_require_path "$@" || return $?
  [ -d "$1" ] && [ ! -L "$1" ]
}

medorbits_fs_is_readable() {
  medorbits_fs_require_path "$@" || return $?
  [ -r "$1" ]
}

medorbits_fs_is_writable() {
  medorbits_fs_require_path "$@" || return $?
  [ -w "$1" ]
}

medorbits_fs_is_executable() {
  medorbits_fs_require_path "$@" || return $?
  [ -x "$1" ]
}

# =============================================================================
# 04. FILE VALIDATION
# =============================================================================

medorbits_fs_require_file() {
  medorbits_fs_require_path "$@" || return $?

  if ! medorbits_fs_is_regular_file "$1"; then
    medorbits_fs_error "Required regular file missing or invalid: $1"
    return 1
  fi

  if [ ! -r "$1" ]; then
    medorbits_fs_error "File is not readable: $1"
    return 1
  fi

  return 0
}

medorbits_fs_require_nonempty_file() {
  medorbits_fs_require_file "$@" || return $?

  if [ ! -s "$1" ]; then
    medorbits_fs_error "File is empty: $1"
    return 1
  fi

  return 0
}

medorbits_fs_require_writable_file() {
  medorbits_fs_require_path "$@" || return $?

  if [ -L "$1" ]; then
    medorbits_fs_error "File is a symbolic link: $1"
    return 1
  fi

  if [ -e "$1" ]; then
    if [ ! -f "$1" ] || [ ! -w "$1" ]; then
      medorbits_fs_error "File is not a writable regular file: $1"
      return 1
    fi
  else
    MEDORBITS_FS_PARENT="$(dirname "$1")"

    if [ ! -d "$MEDORBITS_FS_PARENT" ] ||
      [ ! -w "$MEDORBITS_FS_PARENT" ]; then
      medorbits_fs_error "File parent directory is not writable: $MEDORBITS_FS_PARENT"
      return 1
    fi
  fi

  return 0
}

# =============================================================================
# 05. DIRECTORY VALIDATION
# =============================================================================

medorbits_fs_require_directory() {
  medorbits_fs_require_path "$@" || return $?

  if ! medorbits_fs_is_regular_directory "$1"; then
    medorbits_fs_error "Required directory missing or symbolic link: $1"
    return 1
  fi

  if [ ! -r "$1" ] || [ ! -x "$1" ]; then
    medorbits_fs_error "Directory is not accessible: $1"
    return 1
  fi

  return 0
}

medorbits_fs_require_writable_directory() {
  medorbits_fs_require_directory "$@" || return $?

  if [ ! -w "$1" ]; then
    medorbits_fs_error "Directory is not writable: $1"
    return 1
  fi

  return 0
}

medorbits_fs_require_executable_file() {
  medorbits_fs_require_file "$@" || return $?

  if [ ! -x "$1" ]; then
    medorbits_fs_error "File is not executable: $1"
    return 1
  fi

  return 0
}

# =============================================================================
# 06. DIRECTORY CREATION
# =============================================================================

medorbits_fs_mkdir() {
  if [ "$#" -ne 1 ] || [ -z "$1" ]; then
    medorbits_fs_error "Usage: medorbits_fs_mkdir DIRECTORY"
    return 2
  fi

  if [ -L "$1" ]; then
    medorbits_fs_error "Refusing symbolic-link directory: $1"
    return 1
  fi

  if [ -d "$1" ]; then
    return 0
  fi

  if [ -e "$1" ]; then
    medorbits_fs_error "Path exists and is not a directory: $1"
    return 1
  fi

  if ! mkdir -p "$1"; then
    medorbits_fs_error "Unable to create directory: $1"
    return 1
  fi

  if [ ! -d "$1" ] || [ -L "$1" ]; then
    medorbits_fs_error "Directory creation verification failed: $1"
    return 1
  fi

  return 0
}

medorbits_fs_mkdir_private() {
  if [ "$#" -ne 1 ] || [ -z "$1" ]; then
    medorbits_fs_error "Usage: medorbits_fs_mkdir_private DIRECTORY"
    return 2
  fi

  if [ -e "$1" ] || [ -L "$1" ]; then
    medorbits_fs_error "Private directory target already exists: $1"
    return 1
  fi

  (
    umask 077
    mkdir -p "$1"
  ) || {
    medorbits_fs_error "Unable to create private directory: $1"
    return 1
  }

  if [ ! -d "$1" ] || [ -L "$1" ]; then
    medorbits_fs_error "Private directory validation failed: $1"
    return 1
  fi

  chmod 700 "$1" || {
    medorbits_fs_error "Unable to set private directory permissions: $1"
    return 1
  }

  return 0
}

# =============================================================================
# 07. FILE CREATION
# =============================================================================

medorbits_fs_touch() {
  if [ "$#" -ne 1 ] || [ -z "$1" ]; then
    medorbits_fs_error "Usage: medorbits_fs_touch FILE"
    return 2
  fi

  if [ -L "$1" ]; then
    medorbits_fs_error "Refusing symbolic-link file: $1"
    return 1
  fi

  if [ -e "$1" ] && [ ! -f "$1" ]; then
    medorbits_fs_error "Target is not a regular file: $1"
    return 1
  fi

  if [ ! -e "$1" ]; then
    (
      umask 077
      set -C
      : > "$1"
    ) 2>/dev/null || {
      medorbits_fs_error "Unable to create file: $1"
      return 1
    }
  else
    touch "$1" || {
      medorbits_fs_error "Unable to update file timestamp: $1"
      return 1
    }
  fi

  return 0
}

medorbits_fs_create_private_file() {
  if [ "$#" -ne 1 ] || [ -z "$1" ]; then
    medorbits_fs_error "Usage: medorbits_fs_create_private_file FILE"
    return 2
  fi

  if [ -e "$1" ] || [ -L "$1" ]; then
    medorbits_fs_error "Refusing to overwrite existing path: $1"
    return 1
  fi

  (
    umask 077
    set -C
    : > "$1"
  ) 2>/dev/null || {
    medorbits_fs_error "Unable to create private file: $1"
    return 1
  }

  if [ ! -f "$1" ] || [ -L "$1" ]; then
    medorbits_fs_error "Private file verification failed: $1"
    return 1
  fi

  chmod 600 "$1" || {
    medorbits_fs_error "Unable to set private file permissions: $1"
    return 1
  }

  return 0
}

# =============================================================================
# 08. PROJECT PATH VALIDATION
# =============================================================================

medorbits_fs_is_within_project() {
  medorbits_fs_require_path "$@" || return $?

  MEDORBITS_FS_CANDIDATE="$1"

  case "$MEDORBITS_FS_CANDIDATE" in
    "$MEDORBITS_FS_ROOT")
      return 0
      ;;
  esac

  if [ -d "$MEDORBITS_FS_CANDIDATE" ] &&
    [ ! -L "$MEDORBITS_FS_CANDIDATE" ]; then

    MEDORBITS_FS_RESOLVED="$(
      medorbits_fs_resolve_directory "$MEDORBITS_FS_CANDIDATE"
    )" || return 1

  else
    if [ -L "$MEDORBITS_FS_CANDIDATE" ]; then
      return 1
    fi

    MEDORBITS_FS_PARENT="$(
      medorbits_fs_resolve_parent "$MEDORBITS_FS_CANDIDATE"
    )" || return 1

    MEDORBITS_FS_NAME="$(basename "$MEDORBITS_FS_CANDIDATE")"

    case "$MEDORBITS_FS_NAME" in
      ""|.|..)
        return 1
        ;;
    esac

    MEDORBITS_FS_RESOLVED="$MEDORBITS_FS_PARENT/$MEDORBITS_FS_NAME"
  fi

  case "$MEDORBITS_FS_RESOLVED" in
    "$MEDORBITS_FS_ROOT"/*)
      return 0
      ;;
    *)
      return 1
      ;;
  esac
}

medorbits_fs_require_within_project() {
  medorbits_fs_require_path "$@" || return $?

  if ! medorbits_fs_is_within_project "$1"; then
    medorbits_fs_error "Path is outside the project root or cannot be safely resolved: $1"
    return 1
  fi

  return 0
}

medorbits_fs_project_path() {
  if [ "$#" -ne 1 ] || [ -z "$1" ]; then
    medorbits_fs_error "Usage: medorbits_fs_project_path RELATIVE_PATH"
    return 2
  fi

  case "$1" in
    /*|.|..|../*|*/../*|*/..|./*|*/./*)
      medorbits_fs_error "Invalid project-relative path: $1"
      return 1
      ;;
  esac

  MEDORBITS_FS_PROJECT_RESULT="$MEDORBITS_FS_ROOT/$1"

  # Existing final symlinks are not accepted.
  if [ -L "$MEDORBITS_FS_PROJECT_RESULT" ]; then
    medorbits_fs_error "Project path cannot be a symbolic link: $1"
    return 1
  fi

  # If the parent exists, verify its physical location.
  MEDORBITS_FS_PARENT="$(dirname "$MEDORBITS_FS_PROJECT_RESULT")"

  if [ -d "$MEDORBITS_FS_PARENT" ]; then
    medorbits_fs_require_within_project "$MEDORBITS_FS_PROJECT_RESULT" ||
      return 1
  fi

  printf '%s\n' "$MEDORBITS_FS_PROJECT_RESULT"
}

# =============================================================================
# 09. FILE SIZE AND METADATA
# =============================================================================

medorbits_fs_file_size() {
  medorbits_fs_require_file "$@" || return $?

  wc -c < "$1" | tr -d '[:space:]'
}

medorbits_fs_line_count() {
  medorbits_fs_require_file "$@" || return $?

  wc -l < "$1" | tr -d '[:space:]'
}

medorbits_fs_file_extension() {
  medorbits_fs_require_path "$@" || return $?

  MEDORBITS_FS_NAME="${1##*/}"

  case "$MEDORBITS_FS_NAME" in
    *.*)
      MEDORBITS_FS_EXTENSION="${MEDORBITS_FS_NAME##*.}"

      if [ -z "$MEDORBITS_FS_EXTENSION" ]; then
        return 1
      fi

      printf '%s\n' "$MEDORBITS_FS_EXTENSION"
      ;;
    *)
      return 1
      ;;
  esac
}

medorbits_fs_file_basename() {
  medorbits_fs_require_path "$@" || return $?
  basename "$1"
}

medorbits_fs_directory_name() {
  medorbits_fs_require_path "$@" || return $?
  dirname "$1"
}

# =============================================================================
# 10. PERMISSION MANAGEMENT
# =============================================================================

medorbits_fs_set_private_file_permissions() {
  medorbits_fs_require_file "$@" || return $?

  chmod 600 "$1" || {
    medorbits_fs_error "Unable to set private file permissions: $1"
    return 1
  }

  return 0
}

medorbits_fs_set_private_directory_permissions() {
  medorbits_fs_require_directory "$@" || return $?

  chmod 700 "$1" || {
    medorbits_fs_error "Unable to set private directory permissions: $1"
    return 1
  }

  return 0
}

# =============================================================================
# 11. TEMPORARY DIRECTORY MANAGEMENT
# =============================================================================

medorbits_fs_temp_directory() {
  MEDORBITS_FS_TMP_ROOT="${TMPDIR:-/tmp}"

  if [ ! -d "$MEDORBITS_FS_TMP_ROOT" ] ||
    [ -L "$MEDORBITS_FS_TMP_ROOT" ] ||
    [ ! -w "$MEDORBITS_FS_TMP_ROOT" ] ||
    [ ! -x "$MEDORBITS_FS_TMP_ROOT" ]; then
    medorbits_fs_error "Temporary root is missing or inaccessible."
    return 1
  fi

  MEDORBITS_FS_TMP_ROOT="$(
    CDPATH= cd -P "$MEDORBITS_FS_TMP_ROOT" 2>/dev/null &&
    pwd -P
  )" || {
    medorbits_fs_error "Unable to resolve temporary root."
    return 1
  }

  MEDORBITS_FS_TMP_DIR="$MEDORBITS_FS_TMP_ROOT/medorbits-shell-$$"

  if [ -e "$MEDORBITS_FS_TMP_DIR" ] ||
    [ -L "$MEDORBITS_FS_TMP_DIR" ]; then
    medorbits_fs_error "Temporary directory already exists."
    return 1
  fi

  (
    umask 077
    mkdir "$MEDORBITS_FS_TMP_DIR"
  ) || {
    medorbits_fs_error "Unable to create temporary directory."
    return 1
  }

  chmod 700 "$MEDORBITS_FS_TMP_DIR" || {
    rmdir "$MEDORBITS_FS_TMP_DIR" 2>/dev/null || :
    medorbits_fs_error "Unable to secure temporary directory."
    return 1
  }

  printf '%s\n' "$MEDORBITS_FS_TMP_DIR"
}

# =============================================================================
# 12. TEMPORARY FILE MANAGEMENT
# =============================================================================

medorbits_fs_temp_file() {
  MEDORBITS_FS_TMP_DIR="$(medorbits_fs_temp_directory)" || return 1

  MEDORBITS_FS_TMP_FILE="$MEDORBITS_FS_TMP_DIR/file"

  (
    umask 077
    set -C
    : > "$MEDORBITS_FS_TMP_FILE"
  ) 2>/dev/null || {
    rmdir "$MEDORBITS_FS_TMP_DIR" 2>/dev/null || :
    medorbits_fs_error "Unable to create temporary file."
    return 1
  }

  chmod 600 "$MEDORBITS_FS_TMP_FILE" || {
    rm -f "$MEDORBITS_FS_TMP_FILE"
    rmdir "$MEDORBITS_FS_TMP_DIR" 2>/dev/null || :
    medorbits_fs_error "Unable to secure temporary file."
    return 1
  }

  printf '%s\n' "$MEDORBITS_FS_TMP_FILE"
}

# =============================================================================
# 13. CONTROLLED TEMPORARY DIRECTORY CLEANUP
# =============================================================================

medorbits_fs_remove_temp_directory() {
  if [ "$#" -ne 1 ] || [ -z "$1" ]; then
    medorbits_fs_error "Usage: medorbits_fs_remove_temp_directory DIRECTORY"
    return 2
  fi

  MEDORBITS_FS_TMP_ROOT="${TMPDIR:-/tmp}"

  if [ ! -d "$MEDORBITS_FS_TMP_ROOT" ] ||
    [ -L "$MEDORBITS_FS_TMP_ROOT" ]; then
    medorbits_fs_error "Temporary root is invalid."
    return 1
  fi

  MEDORBITS_FS_TMP_ROOT="$(
    CDPATH= cd -P "$MEDORBITS_FS_TMP_ROOT" 2>/dev/null &&
    pwd -P
  )" || return 1

  MEDORBITS_FS_EXPECTED_PREFIX="$MEDORBITS_FS_TMP_ROOT/medorbits-shell-"

  case "$1" in
    "$MEDORBITS_FS_EXPECTED_PREFIX"*)
      ;;
    *)
      medorbits_fs_error "Refusing to remove an unrecognized temporary directory."
      return 1
      ;;
  esac

  if [ -L "$1" ] || [ ! -d "$1" ]; then
    medorbits_fs_error "Temporary directory is invalid."
    return 1
  fi

  MEDORBITS_FS_TMP_RESOLVED="$(
    medorbits_fs_resolve_directory "$1"
  )" || return 1

  case "$MEDORBITS_FS_TMP_RESOLVED" in
    "$MEDORBITS_FS_EXPECTED_PREFIX"*)
      ;;
    *)
      medorbits_fs_error "Temporary directory resolved outside the expected root."
      return 1
      ;;
  esac

  # Delete only direct regular files and symbolic links.
  # Nested directories are deliberately not recursively removed.
  for MEDORBITS_FS_ITEM in \
    "$MEDORBITS_FS_TMP_RESOLVED"/* \
    "$MEDORBITS_FS_TMP_RESOLVED"/.[!.]* \
    "$MEDORBITS_FS_TMP_RESOLVED"/..?*
  do
    if [ ! -e "$MEDORBITS_FS_ITEM" ] &&
      [ ! -L "$MEDORBITS_FS_ITEM" ]; then
      continue
    fi

    if [ -d "$MEDORBITS_FS_ITEM" ] &&
      [ ! -L "$MEDORBITS_FS_ITEM" ]; then
      medorbits_fs_warning "Nested directory left untouched: $MEDORBITS_FS_ITEM"
      continue
    fi

    rm -f "$MEDORBITS_FS_ITEM" || {
      medorbits_fs_error "Unable to remove temporary entry."
      return 1
    }
  done

  rmdir "$MEDORBITS_FS_TMP_RESOLVED" || {
    medorbits_fs_error "Unable to remove temporary directory."
    return 1
  }

  return 0
}

# =============================================================================
# 14. SAFE FILE REMOVAL
# =============================================================================

medorbits_fs_remove_file() {
  if [ "$#" -ne 1 ] || [ -z "$1" ]; then
    medorbits_fs_error "Usage: medorbits_fs_remove_file FILE"
    return 2
  fi

  if [ -L "$1" ]; then
    rm -f "$1" || {
      medorbits_fs_error "Unable to remove symbolic link: $1"
      return 1
    }

    return 0
  fi

  if [ ! -f "$1" ]; then
    medorbits_fs_error "Refusing to remove non-regular file: $1"
    return 1
  fi

  rm -f "$1" || {
    medorbits_fs_error "Unable to remove file: $1"
    return 1
  }

  return 0
}

# =============================================================================
# 15. DIRECTORY CONTENT INSPECTION
# =============================================================================

medorbits_fs_is_empty_directory() {
  medorbits_fs_require_directory "$@" || return $?

  for MEDORBITS_FS_FIRST_ENTRY in \
    "$1"/* \
    "$1"/.[!.]* \
    "$1"/..?*
  do
    if [ -e "$MEDORBITS_FS_FIRST_ENTRY" ] ||
      [ -L "$MEDORBITS_FS_FIRST_ENTRY" ]; then
      return 1
    fi
  done

  return 0
}

medorbits_fs_count_files() {
  medorbits_fs_require_directory "$@" || return $?

  find "$1" -type f -print |
    wc -l |
    tr -d '[:space:]'
}

# =============================================================================
# 16. FILE COPYING
# =============================================================================

medorbits_fs_copy_file() {
  if [ "$#" -ne 2 ] || [ -z "$1" ] || [ -z "$2" ]; then
    medorbits_fs_error "Usage: medorbits_fs_copy_file SOURCE DESTINATION"
    return 2
  fi

  if ! medorbits_fs_is_regular_file "$1"; then
    medorbits_fs_error "Source must be a regular file: $1"
    return 1
  fi

  if [ -e "$2" ] || [ -L "$2" ]; then
    medorbits_fs_error "Destination already exists: $2"
    return 1
  fi

  # noclobber prevents overwriting an existing destination in this shell.
  (
    umask 077
    set -C
    cat "$1" > "$2"
  ) || {
    medorbits_fs_error "File copy failed."
    rm -f "$2" 2>/dev/null || :
    return 1
  }

  if [ ! -f "$2" ] || [ -L "$2" ]; then
    medorbits_fs_error "Copied file verification failed."
    return 1
  fi

  return 0
}

# =============================================================================
# 17. FILESYSTEM SUMMARY
# =============================================================================

medorbits_fs_summary() {
  printf '%s\n' 'MedOrbits Filesystem Utilities'
  printf 'Module version: %s\n' "$MEDORBITS_FILESYSTEM_VERSION"
  printf 'Policy: %s\n' "$MEDORBITS_FILESYSTEM_POLICY"
  printf 'Project root: %s\n' "$MEDORBITS_FS_ROOT"
  printf 'Temporary root: %s\n' "${TMPDIR:-/tmp}"
  printf 'Runtime: POSIX sh\n'
}

# =============================================================================
# 18. INITIALIZATION COMPLETE
# =============================================================================

export MEDORBITS_FS_ROOT
export MEDORBITS_FILESYSTEM_VERSION
export MEDORBITS_FILESYSTEM_POLICY

MEDORBITS_FILESYSTEM_LOADED=true
export MEDORBITS_FILESYSTEM_LOADED

# =============================================================================
# END OF MEDORBITS FILESYSTEM UTILITIES
# =============================================================================
