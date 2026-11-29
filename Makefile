
# =============================================================================
# MedOrbits Makefile
# File: /Makefile
# Project version: 3.0.0
# Configuration revision: 3.2.0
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
#
# Safety:
#   - Default target is help.
#   - Validation targets do not intentionally modify source files.
#   - Installation targets may modify local dependencies.
#   - Formatting targets modify source files.
#   - Cleanup is explicit and limited to known cache directories.
#   - No automatic commit, push, tag or deployment.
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
PYTEST ?= $(PYTHON) -m pytest
RUFF   ?= $(PYTHON) -m ruff
MYPY   ?= $(PYTHON) -m mypy

NODE_MIN_MAJOR := 22
NPM_MIN_MAJOR  := 10
NPM_MIN_MINOR  := 8
NPM_MIN_PATCH  := 2

PACKAGE_FILE      := package.json
LOCK_FILE         := package-lock.json
SERVER_FILE       := server.js
JSON_CHECKER      := scripts/check-json.mjs
SHARE_TOOL        := tools/compatible-share.js
REQUIREMENTS_FILE := requirements.txt
PYPROJECT_FILE    := pyproject.toml
PROJECT_MANIFEST  := project.manifest.json
REPAIR_CONFIG     := repair-config.json

.PHONY: help environment status \
        install install-python \
        check check-all check-strict validate validate-strict \
        check-runtime check-syntax check-json check-json-strict \
        check-json-api check-json-all check-package-lock \
        check-manifests check-references \
        check-python-tools \
        test test-verbose test-collect test-fail-fast \
        lint lint-python lint-python-fix format-python format-check \
        typecheck-python quality \
        check-dependencies check-python-dependencies \
        audit-python audit-npm security \
        conflicts conflict-markers \
        release-preview release-validate \
        clean-cache

# -----------------------------------------------------------------------------
# Help
# -----------------------------------------------------------------------------

help: ## Show available targets
	@printf '\nMedOrbits development commands\n\n'
	@awk 'BEGIN {FS = ":.*## "} /^[a-zA-Z0-9_.-]+:.*## / {printf "  %-27s %s\n", $$1, $$2}' $(MAKEFILE_LIST)
	@printf '\nCommon workflow:\n'
	@printf '  make environment\n'
	@printf '  make status\n'
	@printf '  make check\n'
	@printf '  make quality\n'
	@printf '  make security\n'
	@printf '  make release-validate\n\n'
	@printf 'Preview a target without executing it:\n'
	@printf '  make -n TARGET\n\n'

# -----------------------------------------------------------------------------
# Environment and repository status
# -----------------------------------------------------------------------------

environment: ## Verify required tools and display versions
	@command -v "$(NODE)" >/dev/null || { echo "ERROR: Node.js not found"; exit 1; }
	@command -v "$(NPM)" >/dev/null || { echo "ERROR: npm not found"; exit 1; }
	@command -v "$(PYTHON)" >/dev/null || { echo "ERROR: Python not found"; exit 1; }
	@command -v "$(GIT)" >/dev/null || { echo "ERROR: Git not found"; exit 1; }
	@command -v make >/dev/null || { echo "ERROR: GNU Make not found"; exit 1; }
	@$(NODE) -e 'const v=process.versions.node.split(".").map(Number); if (v[0] < 22) { console.error("ERROR: Node.js >= 22.0.0 required"); process.exit(1); }'
	@$(NPM) --version | $(NODE) -e 'let s=""; process.stdin.on("data",d=>s+=d).on("end",()=>{const v=s.trim().split(".").map(Number); if(v[0]<10 || (v[0]===10 && (v[1]<8 || (v[1]===8 && v[2]<2)))) {console.error("ERROR: npm >= 10.8.2 required"); process.exit(1);}})'
	@$(PYTHON) -c 'import sys; sys.exit("ERROR: Python >= 3.12 required") if sys.version_info < (3, 12) else None'
	@echo "Node.js: $$($(NODE) --version)"
	@echo "npm: $$($(NPM) --version)"
	@echo "Python: $$($(PYTHON) --version)"
	@$(GIT) --version
	@make --version | head -1

check-runtime: environment ## Validate package runtime declarations
	@test -f "$(PACKAGE_FILE)" || { echo "ERROR: package.json is missing"; exit 1; }
	@$(NODE) --input-type=commonjs -e '\
		const fs = require("node:fs"); \
		const p = JSON.parse(fs.readFileSync("package.json", "utf8")); \
		if (p.type !== "module") throw Error("package.json must declare type=module"); \
		if (!p.engines || !p.engines.node || !p.engines.node.includes("22")) throw Error("Node.js engine declaration must include Node 22 compatibility"); \
		if (!p.engines.npm || !p.engines.npm.includes("10.8.2")) throw Error("npm engine declaration must include npm 10.8.2 compatibility"); \
		console.log("Package runtime declarations inspected.");'

status: ## Show branch, working-tree status and HEAD
	@$(GIT) status --short --branch
	@$(GIT) log -1 --oneline

# -----------------------------------------------------------------------------
# Dependency installation
# -----------------------------------------------------------------------------

install: ## Install Node dependencies from the committed lockfile
	@test -f "$(PACKAGE_FILE)" || { echo "ERROR: package.json is missing"; exit 1; }
	@test -f "$(LOCK_FILE)" || { echo "ERROR: package-lock.json is missing"; exit 1; }
	$(NPM) ci

install-python: ## Install Python requirements into the active environment
	@test -f "$(REQUIREMENTS_FILE)" || { echo "ERROR: $(REQUIREMENTS_FILE) is missing"; exit 1; }
	$(PIP) install -r "$(REQUIREMENTS_FILE)"

install-python-dev: ## Install Python development and test requirements
	@test -f requirements-dev.txt || { echo "ERROR: requirements-dev.txt is missing"; exit 1; }
	$(PIP) install -r requirements-dev.txt

# -----------------------------------------------------------------------------
# JavaScript and JSON
# -----------------------------------------------------------------------------

check-syntax: ## Check all configured Node.js entry-point syntax
	@test -f "$(SERVER_FILE)" || { echo "ERROR: $(SERVER_FILE) is missing"; exit 1; }
	@test -f "$(JSON_CHECKER)" || { echo "ERROR: $(JSON_CHECKER) is missing"; exit 1; }
	@test -f "$(SHARE_TOOL)" || { echo "ERROR: $(SHARE_TOOL) is missing"; exit 1; }
	$(NODE) --check "$(SERVER_FILE)"
	$(NODE) --check "$(JSON_CHECKER)"
	$(NODE) --check "$(SHARE_TOOL)"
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

check-package-lock: ## Validate package and lockfile root metadata
	@test -f "$(PACKAGE_FILE)" || { echo "ERROR: package.json is missing"; exit 1; }
	@test -f "$(LOCK_FILE)" || { echo "ERROR: package-lock.json is missing"; exit 1; }
	$(NODE) --input-type=commonjs -e '\
		const fs = require("node:fs"); \
		const p = JSON.parse(fs.readFileSync("package.json", "utf8")); \
		const l = JSON.parse(fs.readFileSync("package-lock.json", "utf8")); \
		if (!p || Array.isArray(p) || typeof p !== "object") throw Error("package.json root must be an object"); \
		if (!l || Array.isArray(l) || typeof l !== "object") throw Error("package-lock.json root must be an object"); \
		if (![2, 3].includes(l.lockfileVersion)) throw Error("Expected lockfileVersion 2 or 3"); \
		const root = l.packages && l.packages[""]; \
		if (!root) throw Error("Missing packages[\"\"] metadata"); \
		for (const k of ["name", "version"]) { \
			if (p[k] !== undefined && root[k] !== p[k]) throw Error("Lockfile mismatch for " + k); \
		} \
		console.log("Package JSON and lockfile root metadata are valid.");'

check-manifests: ## Validate project and repair configuration JSON
	@test -f "$(PROJECT_MANIFEST)" || { echo "ERROR: $(PROJECT_MANIFEST) is missing"; exit 1; }
	@test -f "$(REPAIR_CONFIG)" || { echo "ERROR: $(REPAIR_CONFIG) is missing"; exit 1; }
	$(NODE) --input-type=commonjs -e '\
		const fs = require("node:fs"); \
		for (const f of ["project.manifest.json", "repair-config.json"]) { \
			const v = JSON.parse(fs.readFileSync(f, "utf8")); \
			if (!v || Array.isArray(v) || typeof v !== "object") throw Error(f + " must contain a JSON object"); \
			console.log(f + ": valid JSON object"); \
		}'

check-references: ## Run project JSON checker as a reference-validation pass
	@test -f "$(JSON_CHECKER)" || { echo "ERROR: $(JSON_CHECKER) is missing"; exit 1; }
	$(NODE) "$(JSON_CHECKER)"

# -----------------------------------------------------------------------------
# Python testing and quality
# -----------------------------------------------------------------------------

check-python-tools: ## Verify required Python quality tools are installed
	@$(PYTEST) --version >/dev/null
	@$(RUFF) --version >/dev/null
	@$(MYPY) --version >/dev/null
	@echo "Python quality tools are available."

test: ## Run Python tests
	$(PYTEST)

test-verbose: ## Run Python tests verbosely
	$(PYTEST) -v

test-collect: ## Collect tests without executing them
	$(PYTEST) --collect-only

test-fail-fast: ## Stop at first test failure
	$(PYTEST) -x

lint: lint-python ## Alias for Python lint

lint-python: ## Run Ruff lint checks
	$(RUFF) check .

lint-python-fix: ## Apply supported Ruff fixes; modifies source files
	$(RUFF) check --fix .

format-python: ## Format Python source files; modifies files
	$(RUFF) format .

format-check: ## Verify Python formatting without modifying files
	$(RUFF) format --check .

typecheck-python: ## Run Mypy type checks
	$(MYPY) .

quality: check-python-tools lint-python format-check ## Run lint and formatting checks

# -----------------------------------------------------------------------------
# Unified validation
# -----------------------------------------------------------------------------

check: check-syntax check-json check-manifests test ## Run syntax, JSON, manifests and Python tests

check-all: check quality ## Run standard checks plus Python quality checks

check-strict: check-syntax check-json-strict check-manifests check-python-tools test quality typecheck-python ## Run strict validation

validate: check-all ## Alias for standard validation

validate-strict: check-strict ## Alias for strict validation

# -----------------------------------------------------------------------------
# Dependencies and security
# -----------------------------------------------------------------------------

check-dependencies: ## Inspect installed Node dependencies
	$(NPM) ls --depth=0

check-python-dependencies: ## Check installed Python dependency compatibility
	$(PIP) check

audit-python: ## Audit Python dependencies with pip-audit
	@$(PYTHON) -m pip_audit --version >/dev/null 2>&1 || { echo "ERROR: pip-audit is not installed"; exit 1; }
	$(PYTHON) -m pip_audit

audit-npm: ## Audit npm dependencies
	$(NPM) audit

security: audit-npm audit-python ## Run npm and Python dependency audits

# -----------------------------------------------------------------------------
# Git integrity
# -----------------------------------------------------------------------------

conflicts: ## Report unresolved Git index conflicts
	@set -eu; \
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
	tmp="$$(mktemp)"; \
	trap 'rm -f "$$tmp"' EXIT; \
	rc=0; \
	$(GIT) ls-files -z | xargs -0 -r grep -nI -E '^(<<<<<<< |=======|>>>>>>> )' -- >"$$tmp" 2>/dev/null || rc=$$?; \
	if [[ "$$rc" -eq 0 ]]; then \
		cat "$$tmp"; \
		echo "WARNING: Review matches; legitimate documentation may contain these markers."; \
		exit 1; \
	elif [[ "$$rc" -eq 1 ]]; then \
		echo "No conflict-marker matches found in tracked files."; \
	else \
		cat "$$tmp"; \
		echo "ERROR: Conflict-marker scan failed with exit code $$rc"; \
		exit "$$rc"; \
	fi

# -----------------------------------------------------------------------------
# Release readiness
# -----------------------------------------------------------------------------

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

release-validate: check-strict check-package-lock check-runtime ## Validate before release; does not create a tag
	@echo "Release validation checks passed."
	@echo "Review working-tree status, release notes and version before tagging."
	@echo "No tag, commit, push or deployment was performed."

# -----------------------------------------------------------------------------
# Explicit cache cleanup
# -----------------------------------------------------------------------------

clean-cache: ## Delete known Python cache directories and bytecode
	@echo "Cleaning only known Python cache directories and bytecode."
	@$(PYTHON) -c '\
import os; \
from pathlib import Path; \
root = Path(".").resolve(); \
skip = {".git", "node_modules", ".venv", "venv", "env", "storage", ".repair-backups"}; \
cache = {".pytest_cache", ".ruff_cache", "__pycache__"}; \
removed = []; \
for current, dirs, files in os.walk(root, topdown=True, followlinks=False): \
    dirs[:] = [d for d in dirs if d not in skip and not (Path(current) / d).is_symlink()]; \
    for d in list(dirs): \
        if d in cache: \
            target = Path(current) / d; \
            import shutil; shutil.rmtree(target); removed.append(str(target.relative_to(root))); dirs.remove(d); \
    for name in files: \
        if name.endswith((".pyc", ".pyo")): \
            target = Path(current) / name; \
            if not target.is_symlink(): target.unlink(); removed.append(str(target.relative_to(root))); \
print("Removed:", len(removed), "cache items"); \
[print("  ", item) for item in removed]'

# =============================================================================
# END OF MAKEFILE
# =============================================================================
