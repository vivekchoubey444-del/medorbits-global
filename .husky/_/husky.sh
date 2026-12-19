#!/usr/bin/env sh
# ============================================================
# MEDORBITS GLOBAL
# File: /.husky/_/husky.sh
# Version: 1.0.0
#
# Purpose:
#   Legacy Husky hook initialization compatibility.
#
# Note:
#   Husky v9 uses the internal "h" bootstrap.
#   This file is retained only if required by the
#   repository's existing Husky configuration.
# ============================================================

echo "husky - husky.sh is deprecated; use the current Husky bootstrap." >&2

. "$(dirname "$0")/h"