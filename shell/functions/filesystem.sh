
#!/usr/bin/env sh
# =============================================================================
# MEDORBITS FILESYSTEM FUNCTIONS
# File: shell/functions/filesystem.sh
# Version: 1.0.0
# Project: MedOrbits 3.0.8
# Runtime: POSIX sh
#
# Usage:
#   . "$MEDORBITS_PROJECT_ROOT/shell/functions/filesystem.sh"
# =============================================================================

# =============================================================================
# INITIALIZATION
# =============================================================================

if [ "${MEDORBITS_FILESYSTEM_LOADED:-false}" = "true" ]; then
  return 0 2>/dev/null || exit 0
fi

MEDORBITS_FILESYSTEM_VERSION="1.0.0"

# Require an established project root.
if [ -z "${MEDORBITS_PROJECT_ROOT:-}" ] ||
  [ ! -d "$MEDORBITS_PROJECT_ROOT" ]; then
  printf '[ERROR] MEDORBITS_PROJECT_ROOT must be initialized before filesystem.sh.\n' >&2
  return 1 2>/dev/null || exit 1
fi

MEDORBITS_FS_ROOT="$(
  CDPATH= cd -- "$MEDORBITS_PROJECT_ROOT" && pwd -P
)" || {
  printf '[ERROR] Unable to resolve project root.\n' >&2
  return 1 2>/dev/null || exit 1
}

# =============================================================================
# INTERNAL HELPERS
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
}

medorbits_fs_absolute_path() {
  case "$1" in
    /*) printf '%s\n' "$1" ;;
    *) printf '%s/%s\n' "$PWD" "$1" ;;
  esac
}

# =============================================================================
# FILE CHECKS
# =============================================================================

medorbits_fs_file_exists() {
  medorbits_fs_require_path "$@" || return
  [ -f "$1" ]
}

medorbits_fs_directory_exists() {
  medorbits_fs_require_path "$@" || return
  [ -d "$1" ]
}

medorbits_fs_path_exists() {
  medorbits_fs_require_path "$@" || return
  [ -e "$1" ] || [ -L "$1" ]
}

medorbits_fs_is_symlink() {
  medorbits_fs_require_path "$@" || return
  [ -L "$1" ]
}

medorbits_fs_is_regular_file() {
  medorbits_fs_require_path "$@" || return
  [ -f "$1" ] && [ ! -L "$1" ]
}

medorbits_fs_is_regular_directory() {
  medorbits_fs_require_path "$@" || return
  [ -d "$1" ] && [ ! -L "$1" ]
}

medorbits_fs_is_readable() {
  medorbits_fs_require_path "$@" || return
  [ -r "$1" ]
}

medorbits_fs_is_writable() {
  medorbits_fs_require_path "$@" || return
  [ -w "$1" ]
}

medorbits_fs_is_executable() {
  medorbits_fs_require_path "$@" || return
  [ -x "$1" ]
}

# =============================================================================
# FILE VALIDATION
# =============================================================================

medorbits_fs_require_file() {
  medorbits_fs_require_path "$@" || return

  if ! medorbits_fs_is_regular_file "$1"; then
    medorbits_fs_error "Required regular file missing: $1"
    return 1
  fi

  if [ ! -r "$1" ]; then
    medorbits_fs_error "File is not readable: $1"
    return 1
  fi
}

medorbits_fs_require_directory() {
  medorbits_fs_require_path "$@" || return

  if ! medorbits_fs_is_regular_directory "$1"; then
    medorbits_fs_error "Required directory missing or symbolic link: $1"
    return 1
  fi

  if [ ! -r "$1" ]; then
    medorbits_fs_error "Directory is not readable: $1"
    return 1
  fi
}

medorbits_fs_require_writable_directory() {
  medorbits_fs_require_path "$@" || return

  if ! medorbits_fs_is_regular_directory "$1"; then
    medorbits_fs_error "Directory missing or symbolic link: $1"
    return 1
  fi

  if [ ! -w "$1" ]; then
    medorbits_fs_error "Directory is not writable: $1"
    return 1
  fi
}

medorbits_fs_require_executable_file() {
  medorbits_fs_require_path "$@" || return

  if ! medorbits_fs_is_regular_file "$1" || [ ! -x "$1" ]; then
    medorbits_fs_error "Required executable file missing or not executable: $1"
    return 1
  fi
}

# =============================================================================
# DIRECTORY OPERATIONS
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

  [ -d "$1" ] && [ ! -L "$1" ]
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

  if [ -L "$1" ] || [ ! -d "$1" ]; then
    medorbits_fs_error "Private directory validation failed: $1"
    return 1
  fi

  return 0
}

# =============================================================================
# FILE CREATION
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

  [ -f "$1" ] && [ ! -L "$1" ]
}

# =============================================================================
# PROJECT PATH VALIDATION
# =============================================================================

medorbits_fs_is_within_project() {
  medorbits_fs_require_path "$@" || return

  case "$1" in
    "$MEDORBITS_FS_ROOT"/*) return 0 ;;
    *) return 1 ;;
  esac
}

medorbits_fs_require_within_project() {
  medorbits_fs_require_path "$@" || return

  if ! medorbits_fs_is_within_project "$1"; then
    medorbits_fs_error "Path is outside the project root: $1"
    return 1
  fi
}

medorbits_fs_project_path() {
  if [ "$#" -ne 1 ] || [ -z "$1" ]; then
    medorbits_fs_error "Usage: medorbits_fs_project_path RELATIVE_PATH"
    return 2
  fi

  case "$1" in
    /*|..|../*|*/../*|*/..)
      medorbits_fs_error "Invalid project-relative path: $1"
      return 1
      ;;
  esac

  printf '%s/%s\n' "$MEDORBITS_FS_ROOT" "$1"
}

# =============================================================================
# FILE SIZE AND METADATA
# =============================================================================

medorbits_fs_file_size() {
  medorbits_fs_require_path "$@" || return

  if ! medorbits_fs_is_regular_file "$1"; then
    medorbits_fs_error "Cannot read size of non-regular file: $1"
    return 1
  fi

  wc -c < "$1" | tr -d '[:space:]'
}

medorbits_fs_line_count() {
  medorbits_fs_require_path "$@" || return

  if ! medorbits_fs_is_regular_file "$1"; then
    medorbits_fs_error "Cannot count lines in non-regular file: $1"
    return 1
  fi

  wc -l < "$1" | tr -d '[:space:]'
}

medorbits_fs_file_extension() {
  medorbits_fs_require_path "$@" || return

  MEDORBITS_FS_NAME=${1##*/}
  case "$MEDORBITS_FS_NAME" in
    *.*)
      MEDORBITS_FS_EXTENSION=${MEDORBITS_FS_NAME##*.}
      [ -n "$MEDORBITS_FS_EXTENSION" ] || return 1
      printf '%s\n' "$MEDORBITS_FS_EXTENSION"
      ;;
    *)
      return 1
      ;;
  esac
}

medorbits_fs_file_basename() {
  medorbits_fs_require_path "$@" || return
  basename "$1"
}

medorbits_fs_directory_name() {
  medorbits_fs_require_path "$@" || return
  dirname "$1"
}

# =============================================================================
# PERMISSION HELPERS
# =============================================================================

medorbits_fs_set_private_file_permissions() {
  medorbits_fs_require_path "$@" || return

  if ! medorbits_fs_is_regular_file "$1"; then
    medorbits_fs_error "Refusing to change permissions of non-regular file: $1"
    return 1
  fi

  chmod 600 "$1" || {
    medorbits_fs_error "Unable to set private file permissions: $1"
    return 1
  }
}

medorbits_fs_set_private_directory_permissions() {
  medorbits_fs_require_path "$@" || return

  if ! medorbits_fs_is_regular_directory "$1"; then
    medorbits_fs_error "Refusing to change permissions of non-regular directory: $1"
    return 1
  fi

  chmod 700 "$1" || {
    medorbits_fs_error "Unable to set private directory permissions: $1"
    return 1
  }
}

# =============================================================================
# TEMPORARY FILE MANAGEMENT
# =============================================================================

medorbits_fs_temp_directory() {
  MEDORBITS_FS_TMP_ROOT="${TMPDIR:-/tmp}"

  if ! medorbits_fs_is_regular_directory "$MEDORBITS_FS_TMP_ROOT"; then
    medorbits_fs_error "Temporary root is missing or is a symbolic link."
    return 1
  fi

  MEDORBITS_FS_TMP_DIR="$MEDORBITS_FS_TMP_ROOT/medorbits-shell-$$"

  if [ -e "$MEDORBITS_FS_TMP_DIR" ] || [ -L "$MEDORBITS_FS_TMP_DIR" ]; then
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

  printf '%s\n' "$MEDORBITS_FS_TMP_DIR"
}

medorbits_fs_temp_file() {
  MEDORBITS_FS_TMP_DIR=$(medorbits_fs_temp_directory) || return 1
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

  printf '%s\n' "$MEDORBITS_FS_TMP_FILE"
}

medorbits_fs_remove_temp_directory() {
  if [ "$#" -ne 1 ] || [ -z "$1" ]; then
    medorbits_fs_error "Usage: medorbits_fs_remove_temp_directory DIRECTORY"
    return 2
  fi

  MEDORBITS_FS_TMP_ROOT="${TMPDIR:-/tmp}"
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

  # Only remove direct children of the private temporary directory.
  for MEDORBITS_FS_ITEM in "$1"/*
  do
    [ -e "$MEDORBITS_FS_ITEM" ] || [ -L "$MEDORBITS_FS_ITEM" ] || continue

    if [ -d "$MEDORBITS_FS_ITEM" ] && [ ! -L "$MEDORBITS_FS_ITEM" ]; then
      medorbits_fs_warning "Nested directory left untouched: $MEDORBITS_FS_ITEM"
      continue
    fi

    rm -f "$MEDORBITS_FS_ITEM" || return 1
  done

  rmdir "$1" || {
    medorbits_fs_error "Unable to remove temporary directory."
    return 1
  }
}

# =============================================================================
# SAFE FILE REMOVAL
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
}

# =============================================================================
# DIRECTORY CONTENT INSPECTION
# =============================================================================

medorbits_fs_is_empty_directory() {
  medorbits_fs_require_path "$@" || return

  if ! medorbits_fs_is_regular_directory "$1"; then
    return 1
  fi

  MEDORBITS_FS_FIRST_ENTRY=

  for MEDORBITS_FS_FIRST_ENTRY in "$1"/* "$1"/.[!.]* "$1"/..?*
  do
    if [ -e "$MEDORBITS_FS_FIRST_ENTRY" ] ||
      [ -L "$MEDORBITS_FS_FIRST_ENTRY" ]; then
      return 1
    fi
  done

  return 0
}

medorbits_fs_count_files() {
  medorbits_fs_require_path "$@" || return

  if ! medorbits_fs_is_regular_directory "$1"; then
    medorbits_fs_error "Cannot count files in invalid directory: $1"
    return 1
  fi

  find "$1" -type f -print | wc -l | tr -d '[:space:]'
}

# =============================================================================
# DIRECTORY COPY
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

  (
    umask 077
    set -C
    cp "$1" "$2"
  ) || {
    medorbits_fs_error "File copy failed."
    return 1
  }

  [ -f "$2" ] && [ ! -L "$2" ]
}

# =============================================================================
# FILESYSTEM SUMMARY
# =============================================================================

medorbits_fs_summary() {
  printf 'Filesystem module: MedOrbits\n'
  printf 'Module version: %s\n' "$MEDORBITS_FILESYSTEM_VERSION"
  printf 'Project root: %s\n' "$MEDORBITS_FS_ROOT"
  printf 'Temporary root: %s\n' "${TMPDIR:-/tmp}"
}

# =============================================================================
# INITIALIZATION COMPLETE
# =============================================================================

MEDORBITS_FILESYSTEM_LOADED=true
export MEDORBITS_FILESYSTEM_LOADED

# =============================================================================
# END
# =============================================================================
