
# =============================================================================
# MedOrbits Makefile
# File: /Makefile
# Project version: 3.0.0
# Configuration revision: 3.3.0
#
# Purpose:
#   Unified development, validation, testing, security and release readiness.
#
# Requirements:
#   Node.js >= 22.0.0
#   npm >= 10.8.2
#   Python >= 3.12
#   Git
#   GNU Make
#   Bash
#
# Safety:
#   - Default target is help.
#   - Validation targets do not intentionally modify source files.
#   - Installation targets may modify local dependencies.
#   - Formatting targets modify source files.
#   - Tests execute project-declared test commands.
#   - Cleanup is explicit and limited to known cache directories.
#   - No automatic commit, push, tag, migration or deployment.
# =============================================================================

.DEFAULT_GOAL := help
.DELETE_ON_ERROR:
.SUFFIXES:

SHELL := /bin/bash
.SHELLFLAGS := -eu -o pipefail -c
.SILENT:

NODE   ?= node
NPM    ?= npm
PYTHON ?= python3
PIP    ?= $(PYTHON) -m pip
GIT    ?= git
MAKE   ?= make

PYTEST ?= $(PYTHON) -m pytest
RUFF   ?= $(PYTHON) -m ruff
MYPY   ?= $(PYTHON) -m mypy

NODE_MIN_MAJOR := 22
NPM_MIN_MAJOR  := 10
NPM_MIN_MINOR  := 8
NPM_MIN_PATCH  := 2
PYTHON_MIN_MAJOR := 3
PYTHON_MIN_MINOR := 12

PACKAGE_FILE      ?= package.json
LOCK_FILE         ?= package-lock.json
API_PACKAGE_FILE  ?= api/package.json
API_LOCK_FILE     ?= api/package-lock.json

SERVER_FILE       ?= server.js
API_SERVER_FILE   ?= api/app.js
JSON_CHECKER      ?= scripts/check-json.mjs
SHARE_TOOL        ?= tools/compatible-share.js

REQUIREMENTS_FILE ?= requirements.txt
REQUIREMENTS_DEV  ?= requirements-dev.txt
PYPROJECT_FILE    ?= pyproject.toml

PROJECT_MANIFEST  ?= project.manifest.json
REPAIR_CONFIG     ?= repair-config.json

# Set to 1 to include API package checks in applicable targets.
CHECK_API ?= 1

# =============================================================================
# PHONY TARGETS
# =============================================================================

.PHONY: help \
        environment status \
        install install-api install-python install-python-dev \
        check check-all check-strict validate validate-strict \
        check-runtime check-syntax check-json check-json-strict \
        check-json-api check-json-all check-package-lock \
        check-api-package-lock check-manifests check-references \
        check-python-tools \
        test test-python test-node test-api test-verbose \
        test-collect test-fail-fast \
        lint lint-python lint-python-fix \
        format-python format-check typecheck-python quality \
        check-dependencies check-api-dependencies \
        check-python-dependencies audit-python audit-npm security \
        conflicts conflict-markers \
        release-preview release-validate \
        clean-cache clean-python-cache

# =============================================================================
# HELP
# =============================================================================

help: ## Show available targets
	@printf '\nMedOrbits development commands\n\n'
	@awk 'BEGIN {FS = ":.*## "} /^[a-zA-Z0-9_.-]+:.*## / {printf "  %-29s %s\n", $$1, $$2}' $(MAKEFILE_LIST)
	@printf '\nCommon workflow:\n'
	@printf '  make environment\n'
	@printf '  make status\n'
	@printf '  make check\n'
	@printf '  make quality\n'
	@printf '  make security\n'
	@printf '  make release-validate\n\n'
	@printf 'Preview a target without executing it:\n'
	@printf '  make -n TARGET\n\n'

# =============================================================================
# ENVIRONMENT
# =============================================================================

environment: ## Verify required tools and display versions
	@command -v "$(NODE)" >/dev/null || { echo "ERROR: Node.js not found"; exit 1; }
	@command -v "$(NPM)" >/dev/null || { echo "ERROR: npm not found"; exit 1; }
	@command -v "$(PYTHON)" >/dev/null || { echo "ERROR: Python not found"; exit 1; }
	@command -v "$(GIT)" >/dev/null || { echo "ERROR: Git not found"; exit 1; }
	@command -v "$(MAKE)" >/dev/null || { echo "ERROR: Make not found"; exit 1; }
	@$(NODE) -e '\
		const [major] = process.versions.node.split(".").map(Number); \
		if (major < $(NODE_MIN_MAJOR)) { \
			console.error("ERROR: Node.js >= $(NODE_MIN_MAJOR) required"); \
			process.exit(1); \
		}'
	@$(NPM) --version | $(NODE) -e '\
		let s = ""; \
		process.stdin.on("data", d => s += d); \
		process.stdin.on("end", () => { \
			const v = s.trim().split(".").map(Number); \
			const [a, b, c] = v; \
			if (a < $(NPM_MIN_MAJOR) || \
				(a === $(NPM_MIN_MAJOR) && b < $(NPM_MIN_MINOR)) || \
				(a === $(NPM_MIN_MAJOR) && b === $(NPM_MIN_MINOR) && c < $(NPM_MIN_PATCH))) { \
				console.error("ERROR: npm >= $(NPM_MIN_MAJOR).$(NPM_MIN_MINOR).$(NPM_MIN_PATCH) required"); \
				process.exit(1); \
			} \
		});'
	@$(PYTHON) -c '\
		import sys; \
		minimum = ($(PYTHON_MIN_MAJOR), $(PYTHON_MIN_MINOR)); \
		if sys.version_info[:2] < minimum: \
			sys.exit("ERROR: Python >= $(PYTHON_MIN_MAJOR).$(PYTHON_MIN_MINOR) required")'
	@echo "Node.js: $$($(NODE) --version)"
	@echo "npm: $$($(NPM) --version)"
	@echo "Python: $$($(PYTHON) --version)"
	@$(GIT) --version
	@$(MAKE) --version | sed -n '1p'

status: ## Show branch, working-tree status and HEAD
	@$(GIT) status --short --branch
	@$(GIT) log -1 --oneline

# =============================================================================
# RUNTIME AND PACKAGE CONFIGURATION
# =============================================================================

check-runtime: environment ## Validate runtime declarations
	@test -f "$(PACKAGE_FILE)" || { echo "ERROR: $(PACKAGE_FILE) is missing"; exit 1; }
	@$(NODE) --input-type=commonjs -e '\
		const fs = require("node:fs"); \
		const p = JSON.parse(fs.readFileSync("$(PACKAGE_FILE)", "utf8")); \
		if (!p || Array.isArray(p) || typeof p !== "object") throw Error("Invalid package.json root"); \
		if (p.type !== "module") throw Error("Expected package.json type=module"); \
		if (!p.engines || typeof p.engines.node !== "string") throw Error("Missing Node.js engine declaration"); \
		if (!p.engines.node.includes("22")) throw Error("Node engine must declare Node 22 compatibility"); \
		if (typeof p.engines.npm !== "string" || !p.engines.npm.includes("10.8.2")) throw Error("npm engine must declare npm 10.8.2 compatibility"); \
		console.log("Root package runtime declarations inspected.");'

check-api-package: ## Validate API package manifest when present
	@if [[ -f "$(API_PACKAGE_FILE)" ]]; then \
		$(NODE) --input-type=commonjs -e '\
			const fs = require("node:fs"); \
			const p = JSON.parse(fs.readFileSync("$(API_PACKAGE_FILE)", "utf8")); \
			if (!p || Array.isArray(p) || typeof p !== "object") throw Error("Invalid API package.json root"); \
			console.log("API package manifest is valid JSON.");'; \
	else \
		echo "INFO: No separate API package manifest found."; \
	fi

# =============================================================================
# DEPENDENCY INSTALLATION
# =============================================================================

install: ## Install root Node dependencies from lockfile
	@test -f "$(PACKAGE_FILE)" || { echo "ERROR: package.json is missing"; exit 1; }
	@test -f "$(LOCK_FILE)" || { echo "ERROR: package-lock.json is missing"; exit 1; }
	$(NPM) ci

install-api: ## Install API Node dependencies from its lockfile
	@test -f "$(API_PACKAGE_FILE)" || { echo "ERROR: $(API_PACKAGE_FILE) is missing"; exit 1; }
	@test -f "$(API_LOCK_FILE)" || { echo "ERROR: $(API_LOCK_FILE) is missing"; exit 1; }
	$(NPM) --prefix api ci

install-python: ## Install Python requirements into the active environment
	@test -f "$(REQUIREMENTS_FILE)" || { echo "ERROR: $(REQUIREMENTS_FILE) is missing"; exit 1; }
	$(PIP) install -r "$(REQUIREMENTS_FILE)"

install-python-dev: ## Install Python development requirements
	@test -f "$(REQUIREMENTS_DEV)" || { echo "ERROR: $(REQUIREMENTS_DEV) is missing"; exit 1; }
	$(PIP) install -r "$(REQUIREMENTS_DEV)"

# =============================================================================
# JAVASCRIPT AND JSON
# =============================================================================

check-syntax: ## Check configured Node.js entry-point syntax
	@test -f "$(SERVER_FILE)" || { echo "ERROR: $(SERVER_FILE) is missing"; exit 1; }
	$(NODE) --check "$(SERVER_FILE)"
	@if [[ -f "$(JSON_CHECKER)" ]]; then \
		$(NODE) --check "$(JSON_CHECKER)"; \
	else \
		echo "WARNING: $(JSON_CHECKER) not found; JSON checker syntax skipped."; \
	fi
	@if [[ -f "$(SHARE_TOOL)" ]]; then \
		$(NODE) --check "$(SHARE_TOOL)"; \
	else \
		echo "INFO: $(SHARE_TOOL) not found; optional share tool skipped."; \
	fi
	@if [[ -f "$(API_SERVER_FILE)" ]]; then \
		$(NODE) --check "$(API_SERVER_FILE)"; \
	else \
		echo "INFO: $(API_SERVER_FILE) not found; API entry-point check skipped."; \
	fi
	@echo "Configured JavaScript syntax checks completed."

check-json: ## Validate JSON using the project checker
	@test -f "$(JSON_CHECKER)" || { echo "ERROR: $(JSON_CHECKER) is missing"; exit 1; }
	$(NODE) "$(JSON_CHECKER)"

check-json-strict: ## Run strict JSON validation
	@test -f "$(JSON_CHECKER)" || { echo "ERROR: $(JSON_CHECKER) is missing"; exit 1; }
	$(NODE) "$(JSON_CHECKER)" --strict

check-json-api: ## Validate JSON under api/
	@test -d api || { echo "ERROR: api/ directory is missing"; exit 1; }
	@test -f "$(JSON_CHECKER)" || { echo "ERROR: $(JSON_CHECKER) is missing"; exit 1; }
	$(NODE) "$(JSON_CHECKER)" --root ./api

check-json-all: ## Include hidden paths if supported by the checker
	@test -f "$(JSON_CHECKER)" || { echo "ERROR: $(JSON_CHECKER) is missing"; exit 1; }
	$(NODE) "$(JSON_CHECKER)" --include-hidden

check-package-lock: ## Validate root package and lockfile metadata
	@test -f "$(PACKAGE_FILE)" || { echo "ERROR: $(PACKAGE_FILE) is missing"; exit 1; }
	@test -f "$(LOCK_FILE)" || { echo "ERROR: $(LOCK_FILE) is missing"; exit 1; }
	$(NODE) --input-type=commonjs -e '\
		const fs = require("node:fs"); \
		const p = JSON.parse(fs.readFileSync("$(PACKAGE_FILE)", "utf8")); \
		const l = JSON.parse(fs.readFileSync("$(LOCK_FILE)", "utf8")); \
		if (!p || Array.isArray(p) || typeof p !== "object") throw Error("Invalid package.json root"); \
		if (!l || Array.isArray(l) || typeof l !== "object") throw Error("Invalid package-lock.json root"); \
		if (![2, 3].includes(l.lockfileVersion)) throw Error("Expected lockfileVersion 2 or 3"); \
		const root = l.packages && l.packages[""]; \
		if (!root) throw Error("Missing packages[\"\"] metadata"); \
		for (const k of ["name", "version"]) { \
			if (p[k] !== undefined && root[k] !== p[k]) throw Error("Lockfile mismatch for " + k); \
		} \
		console.log("Root package and lockfile metadata are valid.");'

check-api-package-lock: ## Validate API package and lockfile metadata
	@test -f "$(API_PACKAGE_FILE)" || { echo "ERROR: $(API_PACKAGE_FILE) is missing"; exit 1; }
	@test -f "$(API_LOCK_FILE)" || { echo "ERROR: $(API_LOCK_FILE) is missing"; exit 1; }
	$(NODE) --input-type=commonjs -e '\
		const fs = require("node:fs"); \
		const p = JSON.parse(fs.readFileSync("$(API_PACKAGE_FILE)", "utf8")); \
		const l = JSON.parse(fs.readFileSync("$(API_LOCK_FILE)", "utf8")); \
		if (!p || Array.isArray(p) || typeof p !== "object") throw Error("Invalid API package.json root"); \
		if (!l || Array.isArray(l) || typeof l !== "object") throw Error("Invalid API lockfile root"); \
		if (![2, 3].includes(l.lockfileVersion)) throw Error("Expected API lockfileVersion 2 or 3"); \
		const root = l.packages && l.packages[""]; \
		if (!root) throw Error("Missing API packages[\"\"] metadata"); \
		for (const k of ["name", "version"]) { \
			if (p[k] !== undefined && root[k] !== p[k]) throw Error("API lockfile mismatch for " + k); \
		} \
		console.log("API package and lockfile metadata are valid.");'

check-manifests: ## Validate project and repair configuration JSON
	@test -f "$(PROJECT_MANIFEST)" || { echo "ERROR: $(PROJECT_MANIFEST) is missing"; exit 1; }
	@test -f "$(REPAIR_CONFIG)" || { echo "ERROR: $(REPAIR_CONFIG) is missing"; exit 1; }
	$(NODE) --input-type=commonjs -e '\
		const fs = require("node:fs"); \
		for (const f of ["$(PROJECT_MANIFEST)", "$(REPAIR_CONFIG)"]) { \
			const v = JSON.parse(fs.readFileSync(f, "utf8")); \
			if (!v || Array.isArray(v) || typeof v !== "object") throw Error(f + " must contain a JSON object"); \
			console.log(f + ": valid JSON object"); \
		}'

check-references: ## Run project JSON checker as reference validation
	@test -f "$(JSON_CHECKER)" || { echo "ERROR: $(JSON_CHECKER) is missing"; exit 1; }
	$(NODE) "$(JSON_CHECKER)"

# =============================================================================
# PYTHON TESTING AND QUALITY
# =============================================================================

check-python-tools: ## Verify required Python quality tools
	@$(PYTEST) --version >/dev/null
	@$(RUFF) --version >/dev/null
	@$(MYPY) --version >/dev/null
	@echo "Python quality tools are available."

test: test-python ## Run the default Python test suite

test-python: ## Run Python tests
	$(PYTEST)

test-node: ## Run the declared root npm test script
	@test -f "$(PACKAGE_FILE)" || { echo "ERROR: package.json is missing"; exit 1; }
	@$(NODE) --input-type=commonjs -e '\
		const p = require("./package.json"); \
		if (!p.scripts || typeof p.scripts.test !== "string") { \
			console.error("ERROR: No root npm test script is declared."); \
			process.exit(1); \
		}'
	$(NPM) test

test-api: ## Run the declared API npm test script
	@test -f "$(API_PACKAGE_FILE)" || { echo "ERROR: $(API_PACKAGE_FILE) is missing"; exit 1; }
	@$(NODE) --input-type=commonjs -e '\
		const fs = require("node:fs"); \
		const p = JSON.parse(fs.readFileSync("$(API_PACKAGE_FILE)", "utf8")); \
		if (!p.scripts || typeof p.scripts.test !== "string") { \
			console.error("ERROR: No API npm test script is declared."); \
			process.exit(1); \
		}'
	$(NPM) --prefix api test

test-verbose: ## Run Python tests verbosely
	$(PYTEST) -v

test-collect: ## Collect tests without executing them
	$(PYTEST) --collect-only

test-fail-fast: ## Stop Python tests at first failure
	$(PYTEST) -x

lint: lint-python ## Alias for Python lint

lint-python: ## Run Ruff lint checks
	$(RUFF) check .

lint-python-fix: ## Apply supported Ruff fixes; modifies source files
	$(RUFF) check --fix .

format-python: ## Format Python source files; modifies source files
	$(RUFF) format .

format-check: ## Verify Python formatting without modifying files
	$(RUFF) format --check .

typecheck-python: ## Run Mypy type checks
	$(MYPY) .

quality: check-python-tools lint-python format-check ## Run lint and formatting checks

# =============================================================================
# UNIFIED VALIDATION
# =============================================================================

check: check-syntax check-json check-manifests test ## Run standard checks

check-all: check quality ## Run standard checks and Python quality checks

check-strict: check-syntax check-json-strict check-manifests \
              check-python-tools test quality typecheck-python ## Run strict checks

validate: check-all ## Alias for standard validation

validate-strict: check-strict ## Alias for strict validation

# =============================================================================
# DEPENDENCIES AND SECURITY
# =============================================================================

check-dependencies: ## Inspect installed root Node dependencies
	$(NPM) ls --depth=0

check-api-dependencies: ## Inspect installed API Node dependencies
	@test -f "$(API_PACKAGE_FILE)" || { echo "ERROR: $(API_PACKAGE_FILE) is missing"; exit 1; }
	$(NPM) --prefix api ls --depth=0

check-python-dependencies: ## Check Python dependency compatibility
	$(PIP) check

audit-python: ## Audit Python dependencies with pip-audit
	@$(PYTHON) -m pip_audit --version >/dev/null 2>&1 || { echo "ERROR: pip-audit is not installed"; exit 1; }
	$(PYTHON) -m pip_audit

audit-npm: ## Audit root npm dependencies
	$(NPM) audit

audit-api: ## Audit API npm dependencies
	@test -f "$(API_PACKAGE_FILE)" || { echo "ERROR: $(API_PACKAGE_FILE) is missing"; exit 1; }
	$(NPM) --prefix api audit

security: audit-npm audit-python ## Run root npm and Python dependency audits

security-all: audit-npm audit-api audit-python ## Audit root, API and Python dependencies

# =============================================================================
# GIT INTEGRITY
# =============================================================================

conflicts: ## Report unresolved Git index conflicts
	@set -eu; \
	$(GIT) rev-parse --is-inside-work-tree >/dev/null 2>&1 || { echo "ERROR: Not inside a Git repository"; exit 1; }; \
	files="$$($(GIT) diff --name-only --diff-filter=U)"; \
	if [[ -n "$$files" ]]; then \
		echo "ERROR: Unresolved Git conflicts found:"; \
		printf '%s\n' "$$files"; \
		exit 1; \
	else \
		echo "No unresolved Git index conflicts."; \
	fi

conflict-markers: ## Scan tracked files for likely merge conflict markers
	@set -eu; \
	$(GIT) rev-parse --is-inside-work-tree >/dev/null 2>&1 || { echo "ERROR: Not inside a Git repository"; exit 1; }; \
	rc=0; \
	$(GIT) grep -nI -E '^(<<<<<<< |=======|>>>>>>> )' -- || rc=$$?; \
	if [[ "$$rc" -eq 0 ]]; then \
		echo "ERROR: Possible conflict markers found."; \
		exit 1; \
	elif [[ "$$rc" -eq 1 ]]; then \
		echo "No conflict-marker matches found in tracked working-tree files."; \
	else \
		echo "ERROR: Git conflict-marker scan failed with exit code $$rc"; \
		exit "$$rc"; \
	fi

# =============================================================================
# RELEASE READINESS
# =============================================================================

release-preview: ## Display release context without changing repository state
	@echo "Repository status:"
	@$(GIT) status --short --branch
	@echo
	@echo "Current commit:"
	@$(GIT) log -1 --format='%h %s'
	@echo
	@echo "Package version:"
	@$(NODE) -p 'JSON.parse(require("node:fs").readFileSync("package.json", "utf8")).version'
	@echo
	@echo "Recent tags:"
	@$(GIT) for-each-ref --count=10 --sort=-version:refname --format='%(refname:short)' refs/tags

release-validate: check-strict check-package-lock check-runtime ## Validate before release
	@if [[ "$(CHECK_API)" == "1" && -f "$(API_PACKAGE_FILE)" ]]; then \
		$(MAKE) check-api-package-lock; \
	fi
	@echo "Release validation checks passed."
	@echo "Review working-tree status, release notes and version before tagging."
	@echo "No tag, commit, push or deployment was performed."

# =============================================================================
# CACHE CLEANUP
# =============================================================================

clean-cache: clean-python-cache ## Clean known Python caches

clean-python-cache: ## Delete known Python cache directories and bytecode
	@echo "Cleaning only known Python cache directories and bytecode."
	@$(PYTHON) - <<'PY'
import os
import shutil
from pathlib import Path

root = Path(".").resolve()

skip_dirs = {
    ".git",
    "node_modules",
    ".venv",
    "venv",
    "env",
    "storage",
    "uploads",
    "backups",
}

cache_dirs = {
    ".pytest_cache",
    ".ruff_cache",
    "__pycache__",
}

removed = []

for current, dirs, files in os.walk(
    root,
    topdown=True,
    followlinks=False,
):
    base = Path(current)

    # Never traverse symlink directories or excluded locations.
    dirs[:] = [
        name
        for name in dirs
        if name not in skip_dirs
        and not (base / name).is_symlink()
    ]

    # Remove only the explicitly approved cache directories.
    for name in list(dirs):
        if name in cache_dirs:
            target = base / name

            if target.is_symlink():
                dirs.remove(name)
                continue

            shutil.rmtree(target)
            removed.append(str(target.relative_to(root)))
            dirs.remove(name)

    # Remove Python bytecode files only.
    for name in files:
        if not name.endswith((".pyc", ".pyo")):
            continue

        target = base / name

        if target.is_symlink() or not target.is_file():
            continue

        target.unlink()
        removed.append(str(target.relative_to(root)))

print(f"Removed {len(removed)} Python cache items.")

for item in removed:
    print(f"  {item}")
PY

# =============================================================================
# END OF MAKEFILE
# =============================================================================
