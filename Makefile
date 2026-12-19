# =============================================================================
# MEDORBITS GLOBAL
# File: /Makefile
# Version: 6.0.0
# Project Version: 3.2.3
# Policy: MO-MAKEFILE-001
#
# PURPOSE
#   Unified development, validation, testing, security, dependency
#   management and release-readiness operations.
#
# RUNTIME REQUIREMENTS
#   Node.js: ^22.19.0 || ^24.0.0 || >=26.0.0
#   npm: >=10.9.0
#   Python: >=3.12
#   Git
#   GNU Make
#   Bash
#
# ARCHITECTURE
#   - ESM Node.js project.
#   - Next.js application.
#   - Python development tooling.
#   - Ruff linting and formatting.
#   - MyPy type checking.
#   - Node.js native testing.
#   - Vitest testing.
#   - Playwright browser testing.
#   - External PostgreSQL.
#
# SAFETY
#   - Default target is help.
#   - No automatic commit, push, tag or deployment.
#   - No automatic production database migration.
#   - Validation targets do not intentionally modify source files.
#   - Installation and formatting targets may modify local files.
#   - Cleanup is restricted to known Python cache artifacts.
# =============================================================================


# =============================================================================
# 01. MAKE BEHAVIOUR
# =============================================================================

.DEFAULT_GOAL := help

.DELETE_ON_ERROR:

.SUFFIXES:

.ONESHELL:

SHELL := /bin/bash
.SHELLFLAGS := -eu -o pipefail -c

MAKEFLAGS += --no-builtin-rules


# =============================================================================
# 02. TOOL CONFIGURATION
# =============================================================================

NODE   ?= node
NPM    ?= npm
PYTHON ?= python3
PIP    ?= $(PYTHON) -m pip
GIT    ?= git
DOCKER ?= docker

PYTEST ?= $(PYTHON) -m pytest
RUFF   ?= $(PYTHON) -m ruff
MYPY   ?= $(PYTHON) -m mypy

# Runtime requirements.

NODE_MIN_VERSION := 22.19.0
NPM_MIN_VERSION := 10.9.0

PYTHON_MIN_MAJOR := 3
PYTHON_MIN_MINOR := 12

# Project identity.

PROJECT_NAME := medorbits
PROJECT_VERSION ?= 3.2.3

# Project manifests.

PACKAGE_FILE ?= package.json
LOCK_FILE ?= package-lock.json

API_PACKAGE_FILE ?= api/package.json
API_LOCK_FILE ?= api/package-lock.json

# Python configuration.

REQUIREMENTS_FILE ?= requirements.txt
REQUIREMENTS_DEV ?= requirements-dev.txt

PYTHON_LOCK ?= requirements.lock
PYTHON_DEV_LOCK ?= requirements-dev.lock

PYPROJECT_FILE ?= pyproject.toml
MYPY_CONFIG ?= pyproject.toml

PYTHON_PACKAGE ?= src/python/medorbits

# Repository configuration.

PROJECT_MANIFEST ?= project.manifest.json
REPAIR_CONFIG ?= repair-config.json

# Docker configuration.

DOCKERFILE ?= Dockerfile
DOCKER_COMPOSE ?= docker-compose.yml

# Optional API package validation.

CHECK_API ?= 1

# Test arguments.

PYTEST_ARGS ?=
NODE_TEST_ARGS ?=
VITEST_ARGS ?=
PLAYWRIGHT_ARGS ?=

# Browser configuration.

BASE_URL ?= http://127.0.0.1:3000

export BASE_URL


# =============================================================================
# 03. PHONY TARGETS
# =============================================================================

.PHONY: \
	help environment status \
	install install-clean install-api \
	install-python install-python-dev \
	install-python-locked install-python-dev-locked \
	check-runtime check-package check-api-package \
	check-syntax check-json check-json-strict \
	check-package-lock check-api-package-lock \
	check-manifests check-references \
	test test-node test-node-watch \
	test-python test-collect test-fail-fast \
	test-vitest test-vitest-watch test-vitest-coverage \
	test-e2e test-e2e-list test-e2e-all \
	lint lint-python lint-python-fix \
	format-python format-python-check \
	typecheck-python check-python quality \
	check check-all check-strict validate validate-strict \
	check-dependencies check-api-dependencies \
	check-python-dependencies \
	audit-npm audit-api audit-python \
	security security-all \
	conflicts conflict-markers \
	docker-validate docker-build docker-up docker-down \
	docker-status docker-logs \
	release-preview release-validate \
	clean-cache clean-python-cache


# =============================================================================
# 04. HELP
# =============================================================================

help: ## Display available development commands
	printf '\n'
	printf '============================================================\n'
	printf ' MEDORBITS DEVELOPMENT COMMAND CENTER\n'
	printf '============================================================\n\n'

	awk 'BEGIN {FS = ":.*## "} \
		/^[a-zA-Z0-9_.-]+:.*## / { \
			printf "  %-32s %s\n", $$1, $$2 \
		}' $(MAKEFILE_LIST)

	printf '\nCOMMON WORKFLOW\n'
	printf '  make environment\n'
	printf '  make install\n'
	printf '  make check\n'
	printf '  make quality\n'
	printf '  make security\n'
	printf '  make release-validate\n'

	printf '\nTESTING\n'
	printf '  make test-node\n'
	printf '  make test-python\n'
	printf '  make test-vitest\n'
	printf '  make test-e2e\n'

	printf '\nDOCKER\n'
	printf '  make docker-validate\n'
	printf '  make docker-build\n'
	printf '  make docker-up\n'
	printf '  make docker-status\n'

	printf '\nSAFE PREVIEW\n'
	printf '  make -n TARGET\n\n'


# =============================================================================
# 05. ENVIRONMENT VALIDATION
# =============================================================================

environment: ## Verify required development tools and versions

	for tool in "$(NODE)" "$(NPM)" "$(PYTHON)" "$(GIT)" make; do
		if ! command -v "$$tool" >/dev/null 2>&1; then
			echo "ERROR: Required tool not found: $$tool"
			exit 1
		fi
	done

	$(NODE) -e '
		const [nodeVersion, npmVersion] = process.argv.slice(1);

		function parse(value) {
			return value.replace(/^v/, "").split(".").map(Number);
		}

		function compare(actual, minimum) {
			for (let i = 0; i < 3; i++) {
				const a = actual[i] || 0;
				const b = minimum[i] || 0;

				if (a > b) return 1;
				if (a < b) return -1;
			}

			return 0;
		}

		const node = parse(nodeVersion);
		const npm = parse(npmVersion);

		const supportedNode =
			(node[0] === 22 && node[1] >= 19) ||
			node[0] === 24 ||
			node[0] >= 26;

		if (!supportedNode) {
			throw new Error(
				"Supported Node.js: ^22.19.0 || ^24.0.0 || >=26.0.0"
			);
		}

		if (compare(npm, [10, 9, 0]) < 0) {
			throw new Error("npm >=10.9.0 required.");
		}
	' "$$($(NODE) --version)" "$$($(NPM) --version)"

	$(PYTHON) -c '
import sys

if sys.version_info < (3, 12):
    raise SystemExit("Python >=3.12 required.")
'

	printf '\nEnvironment validation passed.\n'
	printf 'Node.js: %s\n' "$$($(NODE) --version)"
	printf 'npm:     %s\n' "$$($(NPM) --version)"
	printf 'Python:  %s\n' "$$($(PYTHON) --version)"
	printf 'Git:     %s\n' "$$($(GIT) --version)"
	printf 'Make:    %s\n' "$$(make --version | head -n 1)"
	printf '\n'


status: ## Show Git branch, working tree and latest commit
	$(GIT) status --short --branch
	printf '\nLatest commit:\n'
	$(GIT) log -1 --oneline


# =============================================================================
# 06. PACKAGE VALIDATION
# =============================================================================

check-package: ## Validate root package manifest

	test -f "$(PACKAGE_FILE)" || {
		echo "ERROR: $(PACKAGE_FILE) is missing."
		exit 1
	}

	$(NODE) --input-type=module -e '
		import fs from "node:fs";

		const pkg = JSON.parse(
			fs.readFileSync("$(PACKAGE_FILE)", "utf8")
		);

		if (!pkg || Array.isArray(pkg) || typeof pkg !== "object") {
			throw new Error("Invalid package.json root.");
		}

		if (!pkg.name || !pkg.version) {
			throw new Error("Package name or version is missing.");
		}

		if (pkg.version !== "$(PROJECT_VERSION)") {
			throw new Error("Project version mismatch.");
		}

		if (pkg.type !== "module") {
			throw new Error("Expected ESM package configuration.");
		}

		console.log("Root package manifest is valid.");
	'


check-runtime: environment check-package ## Validate runtime declarations

	$(NODE) --input-type=module -e '
		import fs from "node:fs";

		const pkg = JSON.parse(
			fs.readFileSync("$(PACKAGE_FILE)", "utf8")
		);

		if (pkg.engines?.node !==
			"^22.19.0 || ^24.0.0 || >=26.0.0") {
			throw new Error("Unexpected Node.js engine declaration.");
		}

		if (pkg.engines?.npm !== ">=10.9.0") {
			throw new Error("Expected npm >=10.9.0.");
		}

		console.log("Runtime declarations are valid.");
	'


check-api-package: ## Validate separate API package when present

	if [[ ! -f "$(API_PACKAGE_FILE)" ]]; then
		echo "INFO: No separate API package manifest found."
		exit 0
	fi

	$(NODE) --input-type=module -e '
		import fs from "node:fs";

		const pkg = JSON.parse(
			fs.readFileSync("$(API_PACKAGE_FILE)", "utf8")
		);

		if (!pkg || Array.isArray(pkg) || typeof pkg !== "object") {
			throw new Error("Invalid API package manifest.");
		}

		console.log("API package manifest is valid.");
	'


# =============================================================================
# 07. DEPENDENCY INSTALLATION
# =============================================================================

install: ## Install root Node.js dependencies from lockfile

	test -f "$(PACKAGE_FILE)"
	test -f "$(LOCK_FILE)"

	$(NPM) ci


install-clean: ## Clean reinstall of root Node.js dependencies

	test -f "$(LOCK_FILE)"

	$(NPM) ci


install-api: ## Install separate API dependencies when configured

	test -f "$(API_PACKAGE_FILE)" || {
		echo "ERROR: API package manifest is missing."
		exit 1
	}

	test -f "$(API_LOCK_FILE)" || {
		echo "ERROR: API lockfile is missing."
		exit 1
	}

	$(NPM) --prefix api ci


install-python: ## Install Python runtime and development dependencies

	test -f "$(REQUIREMENTS_FILE)"
	test -f "$(REQUIREMENTS_DEV)"

	$(PIP) install \
		-r "$(REQUIREMENTS_FILE)" \
		-r "$(REQUIREMENTS_DEV)"


install-python-dev: install-python ## Install complete Python development environment


install-python-locked: ## Install Python runtime dependencies from lockfile

	test -f "$(PYTHON_LOCK)"

	$(PIP) install --require-hashes -r "$(PYTHON_LOCK)"


install-python-dev-locked: ## Install complete Python development lockfile

	test -f "$(PYTHON_DEV_LOCK)"

	$(PIP) install --require-hashes -r "$(PYTHON_DEV_LOCK)"


# =============================================================================
# 08. JAVASCRIPT SYNTAX VALIDATION
# =============================================================================

check-syntax: ## Validate JavaScript and module syntax

	$(NODE) --input-type=module -e '
		import fs from "node:fs";
		import path from "node:path";
		import { spawnSync } from "node:child_process";

		const ignored = new Set([
			".git",
			"node_modules",
			".next",
			"dist",
			"build",
			"coverage",
			".venv",
			"venv",
		]);

		const extensions = new Set([
			".js",
			".mjs",
			".cjs",
		]);

		const files = [];

		function walk(directory) {
			for (const entry of fs.readdirSync(directory, {
				withFileTypes: true
			})) {
				if (ignored.has(entry.name)) continue;

				const absolute = path.join(directory, entry.name);

				if (entry.isSymbolicLink()) continue;

				if (entry.isDirectory()) {
					walk(absolute);
				} else if (
					entry.isFile() &&
					extensions.has(path.extname(entry.name))
				) {
					files.push(absolute);
				}
			}
		}

		walk(".");

		for (const file of files) {
			const result = spawnSync(
				process.execPath,
				["--check", file],
				{ stdio: "inherit" }
			);

			if (result.status !== 0) {
				process.exit(result.status ?? 1);
			}
		}

		console.log(`Validated ${files.length} JavaScript files.`);
	'


# =============================================================================
# 09. JSON VALIDATION
# =============================================================================

check-json: ## Validate repository JSON files

	$(PYTHON) - <<'PY'
import json
from pathlib import Path

root = Path.cwd()

excluded = {
    ".git",
    "node_modules",
    ".next",
    "dist",
    "build",
    ".venv",
    "venv",
    "coverage",
    "__pycache__",
}

errors = []
count = 0

for path in root.rglob("*.json"):
    if any(part in excluded for part in path.parts):
        continue

    if path.is_symlink() or not path.is_file():
        continue

    try:
        with path.open(encoding="utf-8") as file:
            json.load(file)
        count += 1
    except (json.JSONDecodeError, UnicodeDecodeError, OSError) as exc:
        errors.append((path.relative_to(root), str(exc)))

for path, error in errors:
    print(f"INVALID: {path}: {error}")

if errors:
    raise SystemExit(f"{len(errors)} invalid JSON file(s).")

print(f"Validated {count} JSON files.")
PY


check-json-strict: check-json ## Run strict JSON validation


# =============================================================================
# 10. LOCKFILE VALIDATION
# =============================================================================

check-package-lock: ## Validate root npm lockfile metadata

	test -f "$(PACKAGE_FILE)"
	test -f "$(LOCK_FILE)"

	$(NODE) --input-type=module -e '
		import fs from "node:fs";

		const pkg = JSON.parse(fs.readFileSync(
			"$(PACKAGE_FILE)", "utf8"
		));

		const lock = JSON.parse(fs.readFileSync(
			"$(LOCK_FILE)", "utf8"
		));

		if (![2, 3].includes(lock.lockfileVersion)) {
			throw new Error("Unsupported package-lock version.");
		}

		const root = lock.packages?.[""];

		if (!root) {
			throw new Error("Missing root lockfile metadata.");
		}

		for (const key of ["name", "version"]) {
			if (pkg[key] !== undefined && root[key] !== pkg[key]) {
				throw new Error("Lockfile mismatch: " + key);
			}
		}

		console.log("Root npm lockfile is valid.");
	'


check-api-package-lock: ## Validate API npm lockfile metadata

	if [[ ! -f "$(API_PACKAGE_FILE)" ]]; then
		echo "INFO: No separate API package configured."
		exit 0
	fi

	test -f "$(API_LOCK_FILE)" || {
		echo "ERROR: API package-lock.json is missing."
		exit 1
	}

	$(NODE) --input-type=module -e '
		import fs from "node:fs";

		const pkg = JSON.parse(fs.readFileSync(
			"$(API_PACKAGE_FILE)", "utf8"
		));

		const lock = JSON.parse(fs.readFileSync(
			"$(API_LOCK_FILE)", "utf8"
		));

		if (![2, 3].includes(lock.lockfileVersion)) {
			throw new Error("Unsupported API lockfile version.");
		}

		const root = lock.packages?.[""];

		if (!root) {
			throw new Error("Missing API lockfile root metadata.");
		}

		for (const key of ["name", "version"]) {
			if (pkg[key] !== undefined && root[key] !== pkg[key]) {
				throw new Error("API lockfile mismatch: " + key);
			}
		}

		console.log("API lockfile is valid.");
	'


# =============================================================================
# 11. PROJECT MANIFESTS
# =============================================================================

check-manifests: ## Validate optional repository manifests

	for file in "$(PROJECT_MANIFEST)" "$(REPAIR_CONFIG)"; do
		if [[ -f "$$file" ]]; then
			$(NODE) -e '
				const fs = require("node:fs");
				const value = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));

				if (!value || Array.isArray(value) || typeof value !== "object") {
					throw new Error("Expected JSON object.");
				}
			' "$$file"

			echo "Valid: $$file"
		else
			echo "INFO: Optional manifest not present: $$file"
		fi
	done


check-references: ## Run repository reference validation

	$(NPM) run validate:repository --if-present


# =============================================================================
# 12. NODE.JS TESTING
# =============================================================================

test: test-node ## Run Node.js tests


test-node: ## Run Node.js native test runner

	$(NODE) --test $(NODE_TEST_ARGS)


test-node-watch: ## Run Node.js tests in watch mode

	$(NODE) --test --watch $(NODE_TEST_ARGS)


# =============================================================================
# 13. PYTHON TESTING
# =============================================================================

test-python: ## Run Python pytest suite

	$(PYTEST) $(PYTEST_ARGS)


test-collect: ## Collect Python tests without execution

	$(PYTEST) --collect-only -vv


test-fail-fast: ## Stop Python tests after first failure

	$(PYTEST) -x $(PYTEST_ARGS)


# =============================================================================
# 14. VITEST
# =============================================================================

test-vitest: ## Run Vitest unit and integration tests

	$(NPM) exec -- vitest run $(VITEST_ARGS)


test-vitest-watch: ## Run Vitest watch mode

	$(NPM) exec -- vitest $(VITEST_ARGS)


test-vitest-coverage: ## Run Vitest with coverage

	$(NPM) exec -- vitest run --coverage $(VITEST_ARGS)


# =============================================================================
# 15. PLAYWRIGHT
# =============================================================================

test-e2e-list: ## List Playwright browser tests

	$(NPM) exec -- playwright test --list $(PLAYWRIGHT_ARGS)


test-e2e: ## Run Playwright E2E tests

	$(NPM) exec -- playwright test --project=chromium $(PLAYWRIGHT_ARGS)


test-e2e-all: ## Run all configured Playwright browser projects

	$(NPM) exec -- playwright test $(PLAYWRIGHT_ARGS)


# =============================================================================
# 16. PYTHON QUALITY
# =============================================================================

lint: lint-python ## Alias for Python linting


lint-python: ## Run Ruff lint checks

	$(RUFF) check src/python tests scripts tools


lint-python-fix: ## Apply Ruff automatic fixes

	$(RUFF) check --fix src/python tests scripts tools


format-python: ## Format Python files

	$(RUFF) format src/python tests scripts tools


format-python-check: ## Verify Python formatting

	$(RUFF) format --check src/python tests scripts tools


typecheck-python: ## Run MyPy using pyproject.toml

	test -f "$(PYPROJECT_FILE)"

	test -d "$(PYTHON_PACKAGE)"

	$(MYPY) --config-file "$(MYPY_CONFIG)" "$(PYTHON_PACKAGE)"


check-python: ## Run Python checks

	$(RUFF) check src/python tests scripts tools
	$(RUFF) format --check src/python tests scripts tools
	$(MYPY) --config-file "$(MYPY_CONFIG)" "$(PYTHON_PACKAGE)"


quality: lint-python format-python-check typecheck-python ## Run Python quality checks


# =============================================================================
# 17. DEPENDENCY VALIDATION
# =============================================================================

check-dependencies: ## Inspect root npm dependencies

	$(NPM) ls --depth=0


check-api-dependencies: ## Inspect separate API dependencies

	if [[ ! -f "$(API_PACKAGE_FILE)" ]]; then
		echo "INFO: No separate API package configured."
		exit 0
	fi

	$(NPM) --prefix api ls --depth=0


check-python-dependencies: ## Check Python dependency consistency

	$(PIP) check


# =============================================================================
# 18. SECURITY AUDITING
# =============================================================================

audit-npm: ## Audit root npm dependencies

	$(NPM) audit --audit-level=high


audit-api: ## Audit separate API dependencies

	if [[ ! -f "$(API_PACKAGE_FILE)" ]]; then
		echo "INFO: No separate API package configured."
		exit 0
	fi

	$(NPM) --prefix api audit --audit-level=high


audit-python: ## Audit Python dependencies

	if [[ -f "$(PYTHON_LOCK)" ]]; then
		$(PYTHON) -m pip_audit -r "$(PYTHON_LOCK)"
	else
		$(PYTHON) -m pip_audit -r "$(REQUIREMENTS_FILE)"
	fi


security: audit-npm audit-python ## Audit npm and Python dependencies


security-all: security ## Run all available security audits

	if [[ "$(CHECK_API)" == "1" && -f "$(API_PACKAGE_FILE)" ]]; then
		$(MAKE) audit-api
	fi


# =============================================================================
# 19. UNIFIED VALIDATION
# =============================================================================

check: check-runtime check-package-lock check-syntax check-json \
       check-manifests test-node ## Run baseline validation


check-all: check quality check-python-dependencies ## Run comprehensive checks


check-strict: check-all test-python ## Run strict validation


validate: check-all ## Alias for comprehensive validation


validate-strict: check-strict ## Alias for strict validation


# =============================================================================
# 20. GIT INTEGRITY
# =============================================================================

conflicts: ## Detect unresolved Git index conflicts

	$(GIT) rev-parse --is-inside-work-tree >/dev/null

	files="$$($(GIT) diff --name-only --diff-filter=U)"

	if [[ -n "$$files" ]]; then
		echo "ERROR: Unresolved Git conflicts:"
		printf '%s\n' "$$files"
		exit 1
	fi

	echo "No unresolved Git index conflicts."


conflict-markers: ## Scan tracked files for conflict markers

	$(GIT) rev-parse --is-inside-work-tree >/dev/null

	set +e
	$(GIT) grep -nI -E '^(<<<<<<< |=======|>>>>>>> )' --
	rc=$$?
	set -e

	if [[ "$$rc" -eq 0 ]]; then
		echo "ERROR: Potential conflict markers found."
		exit 1
	elif [[ "$$rc" -eq 1 ]]; then
		echo "No conflict-marker matches found."
	else
		echo "ERROR: Git conflict scan failed."
		exit "$$rc"
	fi


# =============================================================================
# 21. DOCKER VALIDATION AND BUILD
# =============================================================================

docker-validate: ## Validate Docker Compose configuration

	command -v "$(DOCKER)" >/dev/null

	test -f "$(DOCKERFILE)"
	test -f "$(DOCKER_COMPOSE)"

	$(DOCKER) compose -f "$(DOCKER_COMPOSE)" config --quiet


docker-build: docker-validate ## Build production Docker image

	$(DOCKER) compose -f "$(DOCKER_COMPOSE)" build


docker-up: docker-validate ## Build and start application

	$(DOCKER) compose -f "$(DOCKER_COMPOSE)" up -d --build


docker-down: ## Stop application containers

	$(DOCKER) compose -f "$(DOCKER_COMPOSE)" down


docker-status: ## Display Docker application status

	$(DOCKER) compose -f "$(DOCKER_COMPOSE)" ps


docker-logs: ## Follow application logs

	$(DOCKER) compose -f "$(DOCKER_COMPOSE)" logs -f app


# =============================================================================
# 22. RELEASE READINESS
# =============================================================================

release-preview: ## Display release information without modifying files

	printf '\n'
	printf 'MEDORBITS RELEASE PREVIEW\n'
	printf '=========================\n\n'

	echo "Repository:"
	$(GIT) status --short --branch

	echo
	echo "Latest commit:"
	$(GIT) log -1 --format='%h %s'

	echo
	echo "Package version:"

	$(NODE) -e '
		const pkg = require("./package.json");
		console.log(pkg.version);
	'

	echo
	echo "Recent tags:"

	$(GIT) for-each-ref \
		--count=10 \
		--sort=-version:refname \
		--format='%(refname:short)' \
		refs/tags

	echo


release-validate: check-strict check-package-lock check-runtime conflicts ## Validate release readiness

	if [[ "$(CHECK_API)" == "1" && -f "$(API_PACKAGE_FILE)" ]]; then
		$(MAKE) check-api-package-lock
	fi

	echo "Release validation completed."
	echo "Review version, dependencies, release notes and working tree."
	echo "No commit, push, tag or deployment was performed."


# =============================================================================
# 23. SAFE CACHE CLEANUP
# =============================================================================

clean-cache: clean-python-cache ## Remove approved Python cache artifacts


clean-python-cache: ## Remove Python bytecode and cache directories

	$(PYTHON) - <<'PY'
import os
import shutil
from pathlib import Path

root = Path.cwd().resolve()

excluded = {
    ".git",
    "node_modules",
    ".venv",
    "venv",
    "env",
    "storage",
    "uploads",
    "backups",
    "vendor",
}

cache_names = {
    "__pycache__",
    ".pytest_cache",
    ".ruff_cache",
    ".mypy_cache",
}

removed = []

for current, directories, files in os.walk(
    root,
    topdown=True,
    followlinks=False,
):
    base = Path(current)

    directories[:] = [
        name
        for name in directories
        if name not in excluded
        and not (base / name).is_symlink()
    ]

    for name in list(directories):
        if name not in cache_names:
            continue

        target = base / name

        if target.is_symlink():
            directories.remove(name)
            continue

        shutil.rmtree(target)

        removed.append(str(target.relative_to(root)))
        directories.remove(name)

    for name in files:
        if not name.endswith((".pyc", ".pyo")):
            continue

        target = base / name

        if target.is_symlink() or not target.is_file():
            continue

        target.unlink()
        removed.append(str(target.relative_to(root)))

print(f"Removed {len(removed)} Python cache artifacts.")

for item in removed:
    print(f"  {item}")
PY


# =============================================================================
# END OF MEDORBITS MAKEFILE
# =============================================================================
