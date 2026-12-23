# =============================================================================
# MEDORBITS GLOBAL
# File: /Makefile
# Version: 8.0.0
# Project Version: 3.2.3
# Policy: MO-MAKEFILE-002
#
# PURPOSE
#   Production-oriented development, validation, testing, security,
#   dependency management, Next.js operations, Docker and release gates.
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
#   - Cleanup is restricted to approved Python cache artifacts.
#   - Docker targets require explicit invocation.
#   - Release validation does not publish or deploy artifacts.
#
# IMPORTANT
#   This Makefile validates repository configuration and invokes project
#   tooling. It does not replace application-level integration testing,
#   production infrastructure validation or deployment approval.
#
# =============================================================================


# =============================================================================
# 01. MAKE BEHAVIOUR
# =============================================================================

.DEFAULT_GOAL := help

.DELETE_ON_ERROR:

.SUFFIXES:

.ONESHELL:

SHELL := /bin/bash
.SHELLFLAGS := -Eeuo pipefail -c

MAKEFLAGS += --no-builtin-rules

# =============================================================================
# 02. TOOL CONFIGURATION
# =============================================================================

NODE ?= node
NPM ?= npm
PYTHON ?= python3
GIT ?= git
DOCKER ?= docker

PYTEST ?= $(PYTHON) -m pytest
RUFF ?= $(PYTHON) -m ruff
MYPY ?= $(PYTHON) -m mypy

# Runtime requirements.

NODE_MIN_VERSION := 22.19.0
NPM_MIN_VERSION := 10.9.0

PYTHON_MIN_MAJOR := 3
PYTHON_MIN_MINOR := 12

SUPPORTED_NODE_POLICY := ^22.19.0 || ^24.0.0 || >=26.0.0

# Project identity.

PROJECT_NAME := medorbits
PROJECT_VERSION ?= 3.2.3

export PROJECT_VERSION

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

PYTHON_PATHS ?= src/python tests scripts tools

# Repository configuration.

PROJECT_MANIFEST ?= project.manifest.json
REPAIR_CONFIG ?= repair-config.json

# Docker configuration.

DOCKERFILE ?= Dockerfile
DOCKER_COMPOSE ?= docker-compose.yml
DOCKER_SERVICE ?= app

# Optional API package validation.

CHECK_API ?= 1

# Next.js configuration.

NEXT_CONFIG ?= next.config.js

# Test arguments.

PYTEST_ARGS ?=
NODE_TEST_ARGS ?=
VITEST_ARGS ?=
PLAYWRIGHT_ARGS ?=

# Browser configuration.

BASE_URL ?= http://127.0.0.1:3000

export BASE_URL

# JSON and syntax scan exclusions.

SCAN_EXCLUDES := \
	.git \
	node_modules \
	.next \
	dist \
	build \
	coverage \
	.venv \
	venv \
	env \
	__pycache__ \
	.pytest_cache \
	.ruff_cache \
	.mypy_cache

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
	check-manifests check-references check-next-config \
	dev build start build-standalone \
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
	clean-cache clean-python-cache \
	_check-python-paths _check-tooling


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

	printf '\nNEXT.JS\n'
	printf '  make dev\n'
	printf '  make build\n'
	printf '  make start\n'
	printf '  make build-standalone\n'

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
# 05. INTERNAL VALIDATION HELPERS
# =============================================================================

_check-tooling:
	for tool in "$(NODE)" "$(NPM)" "$(PYTHON)" "$(GIT)" make; do
		if ! command -v "$$tool" >/dev/null 2>&1; then
			echo "ERROR: Required tool not found: $$tool"
			exit 1
		fi
	done

_check-python-paths:
	python_paths=()

	for path in $(PYTHON_PATHS); do
		if [[ -d "$$path" ]]; then
			python_paths+=("$$path")
		elif [[ -f "$$path" ]]; then
			python_paths+=("$$path")
		else
			echo "INFO: Python quality path not present: $$path"
		fi
	done

	if [[ "$${#python_paths[@]}" -eq 0 ]]; then
		echo "ERROR: No configured Python source paths exist."
		exit 1
	fi


# =============================================================================
# 06. ENVIRONMENT VALIDATION
# =============================================================================

environment: _check-tooling ## Verify required development tools and versions

	$(NODE) --input-type=module -e '
		const [nodeVersion, npmVersion] = process.argv.slice(1);

		function parse(value) {
			const match = String(value).match(/^v?(\d+)\.(\d+)\.(\d+)/);

			if (!match) {
				throw new Error("Invalid runtime version: " + value);
			}

			return match.slice(1).map(Number);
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
			(node[0] === 22 && compare(node, [22, 19, 0]) >= 0) ||
			(node[0] === 24 && compare(node, [24, 0, 0]) >= 0) ||
			(node[0] >= 26);

		if (!supportedNode) {
			throw new Error(
				"Unsupported Node.js version: " + nodeVersion +
				". Required: " + process.env.SUPPORTED_NODE_POLICY
			);
		}

		if (compare(npm, [10, 9, 0]) < 0) {
			throw new Error("npm >=10.9.0 required.");
		}
	' "$$($(NODE) --version)" "$$($(NPM) --version)"

	SUPPORTED_NODE_POLICY="$(SUPPORTED_NODE_POLICY)" \
	$(PYTHON) -c '
import sys

if sys.version_info < (3, 12):
    raise SystemExit(
        "Python >=3.12 required. Found: "
        + sys.version.split()[0]
    )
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
# 07. PACKAGE VALIDATION
# =============================================================================

check-package: ## Validate root package manifest

	test -f "$(PACKAGE_FILE)" || {
		echo "ERROR: $(PACKAGE_FILE) is missing."
		exit 1
	}

	$(NODE) --input-type=module -e '
		import fs from "node:fs";

		const file = process.argv[1];
		const pkg = JSON.parse(fs.readFileSync(file, "utf8"));

		if (!pkg || Array.isArray(pkg) || typeof pkg !== "object") {
			throw new Error("Invalid package.json root.");
		}

		if (!pkg.name || typeof pkg.name !== "string") {
			throw new Error("Package name is missing or invalid.");
		}

		if (!pkg.version || typeof pkg.version !== "string") {
			throw new Error("Package version is missing or invalid.");
		}

		if (pkg.version !== process.env.PROJECT_VERSION) {
			throw new Error(
				"Project version mismatch. Expected " +
				process.env.PROJECT_VERSION +
				", found " + pkg.version
			);
		}

		if (pkg.type !== "module") {
			throw new Error("Expected ESM package configuration.");
		}

		if (!pkg.scripts || typeof pkg.scripts !== "object") {
			throw new Error("Package scripts object is missing.");
		}

		console.log("Root package manifest is valid.");
	' "$(PACKAGE_FILE)"


check-runtime: environment check-package ## Validate runtime declarations

	$(NODE) --input-type=module -e '
		import fs from "node:fs";

		const pkg = JSON.parse(
			fs.readFileSync(process.argv[1], "utf8")
		);

		if (pkg.engines?.node !==
			"^22.19.0 || ^24.0.0 || >=26.0.0") {
			throw new Error("Unexpected Node.js engine declaration.");
		}

		if (pkg.engines?.npm !== ">=10.9.0") {
			throw new Error("Expected npm >=10.9.0.");
		}

		console.log("Runtime declarations are valid.");
	' "$(PACKAGE_FILE)"


check-api-package: ## Validate separate API package when present

	if [[ ! -f "$(API_PACKAGE_FILE)" ]]; then
		echo "INFO: No separate API package found."
		exit 0
	fi

	$(NODE) --input-type=module -e '
		import fs from "node:fs";

		const pkg = JSON.parse(
			fs.readFileSync(process.argv[1], "utf8")
		);

		if (!pkg || Array.isArray(pkg) || typeof pkg !== "object") {
			throw new Error("Invalid API package manifest.");
		}

		if (!pkg.name || !pkg.version) {
			throw new Error("API package name or version is missing.");
		}

		console.log("API package manifest is valid.");
	' "$(API_PACKAGE_FILE)"


# =============================================================================
# 08. DEPENDENCY INSTALLATION
# =============================================================================

install: ## Install root Node.js dependencies from lockfile

	test -f "$(PACKAGE_FILE)"
	test -f "$(LOCK_FILE)"

	$(NPM) ci


install-clean: ## Clean reinstall of root Node.js dependencies

	test -f "$(PACKAGE_FILE)"
	test -f "$(LOCK_FILE)"

	$(NPM) ci


install-api: ## Install separate API dependencies from lockfile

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

	$(PYTHON) -m pip install \
		-r "$(REQUIREMENTS_FILE)" \
		-r "$(REQUIREMENTS_DEV)"


install-python-dev: install-python ## Install complete Python development environment


install-python-locked: ## Install Python runtime dependencies from hash lockfile

	test -f "$(PYTHON_LOCK)"

	$(PYTHON) -m pip install \
		--require-hashes \
		-r "$(PYTHON_LOCK)"


install-python-dev-locked: ## Install complete Python development lockfile

	test -f "$(PYTHON_DEV_LOCK)"

	$(PYTHON) -m pip install \
		--require-hashes \
		-r "$(PYTHON_DEV_LOCK)"


# =============================================================================
# 09. JAVASCRIPT SYNTAX VALIDATION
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
			"env",
			"__pycache__",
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

		files.sort();

		for (const file of files) {
			const result = spawnSync(
				process.execPath,
				["--check", file],
				{ stdio: "inherit" }
			);

			if (result.error) {
				throw result.error;
			}

			if (result.status !== 0) {
				process.exit(result.status ?? 1);
			}
		}

		console.log(`Validated ${files.length} JavaScript files.`);
	'


# =============================================================================
# 10. JSON VALIDATION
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
    "coverage",
    ".venv",
    "venv",
    "env",
    "__pycache__",
    ".pytest_cache",
    ".ruff_cache",
    ".mypy_cache",
}

errors = []
count = 0

for path in root.rglob("*.json"):
    if any(part in excluded for part in path.parts):
        continue

    if path.is_symlink() or not path.is_file():
        continue

    try:
        with path.open("r", encoding="utf-8") as file:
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
# 11. LOCKFILE VALIDATION
# =============================================================================

check-package-lock: ## Validate root npm lockfile metadata

	test -f "$(PACKAGE_FILE)"
	test -f "$(LOCK_FILE)"

	$(NODE) --input-type=module -e '
		import fs from "node:fs";

		const pkg = JSON.parse(fs.readFileSync(
			process.argv[1], "utf8"
		));

		const lock = JSON.parse(fs.readFileSync(
			process.argv[2], "utf8"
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

		console.log("Root npm lockfile metadata is valid.");
	' "$(PACKAGE_FILE)" "$(LOCK_FILE)"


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
			process.argv[1], "utf8"
		));

		const lock = JSON.parse(fs.readFileSync(
			process.argv[2], "utf8"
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

		console.log("API npm lockfile metadata is valid.");
	' "$(API_PACKAGE_FILE)" "$(API_LOCK_FILE)"


# =============================================================================
# 12. PROJECT MANIFESTS AND REFERENCES
# =============================================================================

check-manifests: ## Validate optional repository manifests

	for file in "$(PROJECT_MANIFEST)" "$(REPAIR_CONFIG)"; do
		if [[ -f "$$file" ]]; then
			$(NODE) --input-type=module -e '
				import fs from "node:fs";

				const value = JSON.parse(
					fs.readFileSync(process.argv[1], "utf8")
				);

				if (
					!value ||
					Array.isArray(value) ||
					typeof value !== "object"
				) {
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


check-next-config: ## Validate Next.js configuration syntax

	test -f "$(NEXT_CONFIG)"

	$(NODE) --check "$(NEXT_CONFIG)"

	echo "Next.js configuration syntax is valid."


# =============================================================================
# 13. NEXT.JS OPERATIONS
# =============================================================================

dev: ## Start Next.js development server

	$(NPM) exec -- next dev


build: ## Create optimized Next.js production build

	$(NPM) exec -- next build


start: ## Start Next.js production server

	$(NPM) exec -- next start


build-standalone: ## Build Next.js using standalone output mode

	NEXT_OUTPUT_MODE=standalone $(NPM) exec -- next build


# =============================================================================
# 14. NODE.JS TESTING
# =============================================================================

test: test-node ## Run Node.js native test runner


test-node: ## Run Node.js native test runner

	$(NODE) --test $(NODE_TEST_ARGS)


test-node-watch: ## Run Node.js tests in watch mode

	$(NODE) --test --watch $(NODE_TEST_ARGS)


# =============================================================================
# 15. PYTHON TESTING
# =============================================================================

test-python: ## Run Python pytest suite

	$(PYTEST) $(PYTEST_ARGS)


test-collect: ## Collect Python tests without execution

	$(PYTEST) --collect-only -vv


test-fail-fast: ## Stop Python tests after first failure

	$(PYTEST) -x $(PYTEST_ARGS)


# =============================================================================
# 16. VITEST
# =============================================================================

test-vitest: ## Run Vitest unit and integration tests

	$(NPM) exec -- vitest run $(VITEST_ARGS)


test-vitest-watch: ## Run Vitest watch mode

	$(NPM) exec -- vitest $(VITEST_ARGS)


test-vitest-coverage: ## Run Vitest with coverage

	$(NPM) exec -- vitest run --coverage $(VITEST_ARGS)


# =============================================================================
# 17. PLAYWRIGHT
# =============================================================================

test-e2e-list: ## List Playwright browser tests

	$(NPM) exec -- playwright test --list $(PLAYWRIGHT_ARGS)


test-e2e: ## Run Playwright Chromium tests

	$(NPM) exec -- playwright test --project=chromium $(PLAYWRIGHT_ARGS)


test-e2e-all: ## Run all configured Playwright browser projects

	$(NPM) exec -- playwright test $(PLAYWRIGHT_ARGS)


# =============================================================================
# 18. PYTHON QUALITY
# =============================================================================

lint: lint-python ## Alias for Python linting


lint-python: _check-python-paths ## Run Ruff lint checks

	$(RUFF) check "$${python_paths[@]}"


lint-python-fix: _check-python-paths ## Apply Ruff automatic fixes

	$(RUFF) check --fix "$${python_paths[@]}"


format-python: _check-python-paths ## Format Python files

	$(RUFF) format "$${python_paths[@]}"


format-python-check: _check-python-paths ## Verify Python formatting

	$(RUFF) format --check "$${python_paths[@]}"


typecheck-python: ## Run MyPy using pyproject.toml

	test -f "$(PYPROJECT_FILE)"
	test -d "$(PYTHON_PACKAGE)"

	$(MYPY) --config-file "$(MYPY_CONFIG)" "$(PYTHON_PACKAGE)"


check-python: lint-python format-python-check typecheck-python ## Run Python checks


quality: check-python ## Run complete Python quality checks


# =============================================================================
# 19. DEPENDENCY VALIDATION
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

	$(PYTHON) -m pip check


# =============================================================================
# 20. SECURITY AUDITING
# =============================================================================

audit-npm: ## Audit root npm dependencies

	test -f "$(LOCK_FILE)"

	$(NPM) audit --audit-level=high


audit-api: ## Audit separate API dependencies

	if [[ ! -f "$(API_PACKAGE_FILE)" ]]; then
		echo "INFO: No separate API package configured."
		exit 0
	fi

	test -f "$(API_LOCK_FILE)"

	$(NPM) --prefix api audit --audit-level=high


audit-python: ## Audit Python dependencies

	if [[ -f "$(PYTHON_LOCK)" ]]; then
		$(PYTHON) -m pip_audit -r "$(PYTHON_LOCK)"
	elif [[ -f "$(REQUIREMENTS_FILE)" ]]; then
		$(PYTHON) -m pip_audit -r "$(REQUIREMENTS_FILE)"
	else
		echo "ERROR: No Python dependency input found."
		exit 1
	fi


security: audit-npm audit-python ## Audit npm and Python dependencies


security-all: security ## Run all configured dependency audits

	if [[ "$(CHECK_API)" == "1" && -f "$(API_PACKAGE_FILE)" ]]; then
		$(MAKE) audit-api
	fi


# =============================================================================
# 21. UNIFIED VALIDATION
# =============================================================================

check: \
	check-runtime \
	check-package-lock \
	check-syntax \
	check-json \
	check-manifests \
	check-next-config \
	check-references \
	test-node ## Run baseline validation


check-all: check quality check-python-dependencies ## Run comprehensive checks


check-strict: check-all test-python test-vitest ## Run strict validation


validate: check-all ## Alias for comprehensive checks


validate-strict: check-strict ## Alias for strict validation


# =============================================================================
# 22. GIT INTEGRITY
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
# 23. DOCKER VALIDATION AND OPERATIONS
# =============================================================================

docker-validate: ## Validate Docker Compose configuration

	command -v "$(DOCKER)" >/dev/null 2>&1 || {
		echo "ERROR: Docker executable not found."
		exit 1
	}

	test -f "$(DOCKERFILE)"
	test -f "$(DOCKER_COMPOSE)"

	$(DOCKER) compose -f "$(DOCKER_COMPOSE)" config --quiet

	echo "Docker Compose configuration is valid."


docker-build: docker-validate ## Build production Docker image

	$(DOCKER) compose -f "$(DOCKER_COMPOSE)" build


docker-up: docker-validate ## Build and start application containers

	$(DOCKER) compose -f "$(DOCKER_COMPOSE)" up -d --build


docker-down: ## Stop application containers

	$(DOCKER) compose -f "$(DOCKER_COMPOSE)" down


docker-status: ## Display Docker application status

	$(DOCKER) compose -f "$(DOCKER_COMPOSE)" ps


docker-logs: ## Follow application logs

	$(DOCKER) compose -f "$(DOCKER_COMPOSE)" logs -f "$(DOCKER_SERVICE)"


# =============================================================================
# 24. RELEASE READINESS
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

	$(NODE) --input-type=module -e '
		import fs from "node:fs";

		const pkg = JSON.parse(
			fs.readFileSync(process.argv[1], "utf8")
		);

		console.log(pkg.version);
	' "$(PACKAGE_FILE)"

	echo
	echo "Recent tags:"

	$(GIT) for-each-ref \
		--count=10 \
		--sort=-version:refname \
		--format='%(refname:short)' \
		refs/tags

	echo


release-validate: \
	check-strict \
	check-package-lock \
	check-runtime \
	conflicts \
	conflict-markers \
	security-all ## Run release readiness validation

	if [[ "$(CHECK_API)" == "1" && -f "$(API_PACKAGE_FILE)" ]]; then
		$(MAKE) check-api-package
		$(MAKE) check-api-package-lock
		$(MAKE) check-api-dependencies
	fi

	echo
	echo "Release validation completed."
	echo "Review version, dependencies, release notes and working tree."
	echo "No commit, push, tag, migration, publication or deployment was performed."


# =============================================================================
# 25. SAFE CACHE CLEANUP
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
    ".next",
    "dist",
    "build",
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
