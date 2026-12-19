# =============================================================================
# MEDORBITS GLOBAL
# File: /Makefile
# Version: 5.0.0
# Project version: 3.2.3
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
#   - Python development tooling.
#   - Ruff linting and formatting.
#   - MyPy type checking.
#   - Node.js native test runner.
#   - Vitest unit and integration testing.
#   - Playwright browser E2E testing.
#   - External PostgreSQL database.
#
# SAFETY
#   - Default target is help.
#   - Validation targets do not intentionally modify source files.
#   - Installation targets may modify dependencies and lockfiles.
#   - Formatting and autofix targets modify source files.
#   - Tests execute project-declared commands.
#   - Cleanup is limited to known Python cache artifacts.
#   - No automatic commit, push, tag, migration or deployment.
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

PYTEST ?= $(PYTHON) -m pytest
RUFF   ?= $(PYTHON) -m ruff
MYPY   ?= $(PYTHON) -m mypy

# Runtime requirements.
NODE_MIN_VERSION := 22.19.0
NPM_MIN_VERSION := 10.9.0

PYTHON_MIN_MAJOR := 3
PYTHON_MIN_MINOR := 12

# Project identity.
PROJECT_VERSION ?= 3.2.3

# Project files.
PACKAGE_FILE ?= package.json
LOCK_FILE ?= package-lock.json

API_PACKAGE_FILE ?= api/package.json
API_LOCK_FILE ?= api/package-lock.json

REQUIREMENTS_FILE ?= requirements.txt
REQUIREMENTS_DEV ?= requirements-dev.txt

PYPROJECT_FILE ?= pyproject.toml
MYPY_CONFIG ?= mypy.ini

PROJECT_MANIFEST ?= project.manifest.json
REPAIR_CONFIG ?= repair-config.json

# Optional API validation.
CHECK_API ?= 1

# Test behaviour.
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
	help \
	environment status \
	install install-clean install-api \
	install-python install-python-dev \
	check-runtime check-package check-api-package \
	check-syntax check-json check-json-strict \
	check-package-lock check-api-package-lock \
	check-manifests check-references \
	test test-node test-python test-node-watch \
	test-vitest test-vitest-watch test-vitest-coverage \
	test-e2e test-e2e-list test-e2e-all \
	test-collect test-fail-fast \
	lint lint-python lint-python-fix \
	format-python format-python-check \
	typecheck-python check-python quality \
	check check-all check-strict validate validate-strict \
	check-dependencies check-api-dependencies \
	check-python-dependencies \
	audit-npm audit-api audit-python \
	security security-all \
	conflicts conflict-markers \
	release-preview release-validate \
	clean-cache clean-python-cache


# =============================================================================
# 04. HELP
# =============================================================================

help: ## Display available development commands
	printf '\n'
	printf '============================================================\n'
	printf ' MEDORBITS DEVELOPMENT COMMAND CENTER\n'
	printf '============================================================\n'
	printf '\n'

	awk 'BEGIN {FS = ":.*## "} \
		/^[a-zA-Z0-9_.-]+:.*## / { \
			printf "  %-32s %s\n", $$1, $$2 \
		}' $(MAKEFILE_LIST)

	printf '\n'
	printf 'COMMON WORKFLOW\n'
	printf '  make environment\n'
	printf '  make install\n'
	printf '  make check\n'
	printf '  make quality\n'
	printf '  make security\n'
	printf '  make release-validate\n'

	printf '\n'
	printf 'TESTING\n'
	printf '  make test-node\n'
	printf '  make test-python\n'
	printf '  make test-vitest\n'
	printf '  make test-e2e\n'

	printf '\n'
	printf 'SAFE PREVIEW\n'
	printf '  make -n TARGET\n'
	printf '\n'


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

		function parseVersion(value) {
			return value.replace(/^v/, "").split(".").map(Number);
		}

		function compareVersion(actual, minimum) {
			for (let i = 0; i < 3; i++) {
				const a = actual[i] || 0;
				const b = minimum[i] || 0;

				if (a > b) return 1;
				if (a < b) return -1;
			}

			return 0;
		}

		const node = parseVersion(nodeVersion);
		const npm = parseVersion(npmVersion);
		const nodeMajor = node[0];
		const nodeMinor = node[1] || 0;

		const supportedNode =
			(nodeMajor === 22 && nodeMinor >= 19) ||
			nodeMajor === 24 ||
			nodeMajor >= 26;

		if (!supportedNode) {
			console.error(
				"ERROR: Supported Node.js: ^22.19.0 || ^24.0.0 || >=26.0.0"
			);
			process.exit(1);
		}

		if (compareVersion(npm, [10, 9, 0]) < 0) {
			console.error("ERROR: npm >= 10.9.0 required.");
			process.exit(1);
		}
	' "$$($(NODE) --version)" "$$($(NPM) --version)"

	$(PYTHON) -c '
		import sys

		minimum = ($(PYTHON_MIN_MAJOR), $(PYTHON_MIN_MINOR))

		if sys.version_info[:2] < minimum:
			raise SystemExit(
				"ERROR: Python >= $(PYTHON_MIN_MAJOR).$(PYTHON_MIN_MINOR) required."
			)
	'

	printf '\n'
	printf 'Environment validation passed.\n'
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
# 06. PACKAGE AND RUNTIME VALIDATION
# =============================================================================

check-runtime: environment ## Validate package runtime declarations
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

		if (pkg.type !== "module") {
			throw new Error("Expected package.json type=module.");
		}

		if (pkg.version !== "$(PROJECT_VERSION)") {
			throw new Error(
				"Expected project version $(PROJECT_VERSION), received " + pkg.version
			);
		}

		if (
			pkg.engines?.node !==
			"^22.19.0 || ^24.0.0 || >=26.0.0"
		) {
			throw new Error("Unexpected Node.js engine declaration.");
		}

		if (pkg.engines?.npm !== ">=10.9.0") {
			throw new Error("Expected npm engine >=10.9.0.");
		}

		console.log("Package runtime declarations are valid.");
	'


check-package: ## Validate root package manifest and metadata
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
			throw new Error("Invalid package manifest.");
		}

		if (!pkg.name || !pkg.version) {
			throw new Error("Package name or version is missing.");
		}

		if (pkg.version !== "$(PROJECT_VERSION)") {
			throw new Error("Project version mismatch.");
		}

		if (!pkg.scripts || typeof pkg.scripts !== "object") {
			throw new Error("Package scripts object is missing.");
		}

		console.log("Package manifest is valid.");
	'


check-api-package: ## Validate API package manifest if available
	if [[ -f "$(API_PACKAGE_FILE)" ]]; then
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
	else
		echo "INFO: No separate API package manifest found."
	fi


# =============================================================================
# 07. DEPENDENCY INSTALLATION
# =============================================================================

install: ## Install root Node.js dependencies using npm ci
	test -f "$(PACKAGE_FILE)" || {
		echo "ERROR: package.json is missing."
		exit 1
	}

	test -f "$(LOCK_FILE)" || {
		echo "ERROR: package-lock.json is missing."
		exit 1
	}

	$(NPM) ci


install-clean: ## Reinstall root Node.js dependencies from lockfile
	test -f "$(LOCK_FILE)" || {
		echo "ERROR: package-lock.json is missing."
		exit 1
	}

	$(NPM) ci


install-api: ## Install API dependencies when a separate package exists
	test -f "$(API_PACKAGE_FILE)" || {
		echo "ERROR: $(API_PACKAGE_FILE) is missing."
		exit 1
	}

	test -f "$(API_LOCK_FILE)" || {
		echo "ERROR: $(API_LOCK_FILE) is missing."
		exit 1
	}

	$(NPM) --prefix api ci


install-python: ## Install application Python requirements
	test -f "$(REQUIREMENTS_FILE)" || {
		echo "ERROR: $(REQUIREMENTS_FILE) is missing."
		exit 1
	}

	$(PIP) install -r "$(REQUIREMENTS_FILE)"


install-python-dev: ## Install Python development dependencies
	test -f "$(REQUIREMENTS_DEV)" || {
		echo "ERROR: $(REQUIREMENTS_DEV) is missing."
		exit 1
	}

	$(PIP) install -r "$(REQUIREMENTS_DEV)"


# =============================================================================
# 08. JAVASCRIPT AND DATA VALIDATION
# =============================================================================

check-syntax: ## Run project JavaScript syntax validation
	$(NPM) run check:syntax


check-json: ## Run project JSON validation
	$(NPM) run check:data


check-json-strict: ## Run strict project JSON validation
	$(NPM) run check:data:strict


check-references: ## Run repository reference validation
	$(NPM) run validate:repository


# =============================================================================
# 09. LOCKFILE VALIDATION
# =============================================================================

check-package-lock: ## Validate root package-lock metadata
	test -f "$(PACKAGE_FILE)" || {
		echo "ERROR: package.json is missing."
		exit 1
	}

	test -f "$(LOCK_FILE)" || {
		echo "ERROR: package-lock.json is missing."
		exit 1
	}

	$(NODE) --input-type=module -e '
		import fs from "node:fs";

		const pkg = JSON.parse(
			fs.readFileSync("$(PACKAGE_FILE)", "utf8")
		);

		const lock = JSON.parse(
			fs.readFileSync("$(LOCK_FILE)", "utf8")
		);

		if (![2, 3].includes(lock.lockfileVersion)) {
			throw new Error("Unsupported package-lock version.");
		}

		const root = lock.packages?.[""];

		if (!root) {
			throw new Error("Lockfile root metadata is missing.");
		}

		for (const key of ["name", "version"]) {
			if (pkg[key] !== undefined && root[key] !== pkg[key]) {
				throw new Error("Root lockfile mismatch: " + key);
			}
		}

		console.log("Root package-lock metadata is valid.");
	'


check-api-package-lock: ## Validate API package-lock metadata if available
	if [[ ! -f "$(API_PACKAGE_FILE)" ]]; then
		echo "INFO: No separate API package manifest found."
		exit 0
	fi

	if [[ ! -f "$(API_LOCK_FILE)" ]]; then
		echo "ERROR: API package lockfile is missing."
		exit 1
	fi

	$(NODE) --input-type=module -e '
		import fs from "node:fs";

		const pkg = JSON.parse(
			fs.readFileSync("$(API_PACKAGE_FILE)", "utf8")
		);

		const lock = JSON.parse(
			fs.readFileSync("$(API_LOCK_FILE)", "utf8")
		);

		if (![2, 3].includes(lock.lockfileVersion)) {
			throw new Error("Unsupported API lockfile version.");
		}

		const root = lock.packages?.[""];

		if (!root) {
			throw new Error("API lockfile root metadata is missing.");
		}

		for (const key of ["name", "version"]) {
			if (pkg[key] !== undefined && root[key] !== pkg[key]) {
				throw new Error("API lockfile mismatch: " + key);
			}
		}

		console.log("API package-lock metadata is valid.");
	'


# =============================================================================
# 10. PROJECT MANIFEST VALIDATION
# =============================================================================

check-manifests: ## Validate project and repair configuration JSON
	test -f "$(PROJECT_MANIFEST)" || {
		echo "ERROR: $(PROJECT_MANIFEST) is missing."
		exit 1
	}

	test -f "$(REPAIR_CONFIG)" || {
		echo "ERROR: $(REPAIR_CONFIG) is missing."
		exit 1
	}

	$(NODE) --input-type=module -e '
		import fs from "node:fs";

		for (const file of [
			"$(PROJECT_MANIFEST)",
			"$(REPAIR_CONFIG)"
		]) {
			const value = JSON.parse(
				fs.readFileSync(file, "utf8")
			);

			if (!value || Array.isArray(value) || typeof value !== "object") {
				throw new Error(file + " must contain a JSON object.");
			}

			console.log(file + ": valid JSON object.");
		}
	'


# =============================================================================
# 11. NODE.JS TESTING
# =============================================================================

test: test-node ## Run the project's default Node.js test suite


test-node: ## Run the declared npm test script
	$(NPM) test -- $(NODE_TEST_ARGS)


test-node-watch: ## Run Node.js tests in watch mode
	$(NPM) run test:watch


# =============================================================================
# 12. PYTHON TESTING
# =============================================================================

test-python: ## Run Python pytest suite
	$(PYTEST) $(PYTEST_ARGS)


test-collect: ## Collect Python tests without executing them
	$(PYTEST) --collect-only -vv


test-fail-fast: ## Stop Python tests after the first failure
	$(PYTEST) -x $(PYTEST_ARGS)


# =============================================================================
# 13. VITEST TESTING
# =============================================================================

test-vitest: ## Run Vitest unit and integration tests
	$(NPM) run test:vitest -- $(VITEST_ARGS)


test-vitest-watch: ## Run Vitest in watch mode
	$(NPM) run test:vitest:watch


test-vitest-coverage: ## Run Vitest with coverage
	$(NPM) run test:vitest:coverage


# =============================================================================
# 14. PLAYWRIGHT END-TO-END TESTING
# =============================================================================

test-e2e-list: ## List discovered Playwright tests
	$(NPM) run test:e2e:list


test-e2e: ## Run Chromium browser E2E tests
	$(NPM) run test:e2e:chromium -- $(PLAYWRIGHT_ARGS)


test-e2e-all: ## Run Chromium, Firefox and WebKit E2E tests
	$(NPM) run test:e2e:all -- $(PLAYWRIGHT_ARGS)


# =============================================================================
# 15. PYTHON LINTING AND FORMATTING
# =============================================================================

lint: lint-python ## Alias for Python linting


lint-python: ## Run Ruff lint checks
	$(NPM) run lint:python


lint-python-fix: ## Apply automatic Ruff fixes; modifies source files
	$(NPM) run lint:python:fix


format-python: ## Format Python source files; modifies source files
	$(NPM) run format:python


format-python-check: ## Verify Python formatting without modifying files
	$(NPM) run format:python:check


typecheck-python: ## Run MyPy type checking
	$(MYPY) --config-file "$(MYPY_CONFIG)" .


check-python: ## Run declared Python quality checks
	$(NPM) run check:python


quality: lint-python format-python-check typecheck-python ## Run Python quality checks


# =============================================================================
# 16. DEPENDENCY CONSISTENCY
# =============================================================================

check-dependencies: ## Inspect root npm dependencies
	$(NPM) ls --depth=0


check-api-dependencies: ## Inspect API npm dependencies if available
	if [[ ! -f "$(API_PACKAGE_FILE)" ]]; then
		echo "INFO: No separate API package manifest found."
		exit 0
	fi

	$(NPM) --prefix api ls --depth=0


check-python-dependencies: ## Check installed Python dependency consistency
	$(PIP) check


# =============================================================================
# 17. SECURITY AUDITING
# =============================================================================

audit-npm: ## Audit root npm dependencies
	$(NPM) audit --audit-level=high


audit-api: ## Audit API npm dependencies if available
	if [[ ! -f "$(API_PACKAGE_FILE)" ]]; then
		echo "INFO: No separate API package manifest found."
		exit 0
	fi

	$(NPM) --prefix api audit --audit-level=high


audit-python: ## Audit Python dependencies
	$(PYTHON) -m pip_audit


security: audit-npm audit-python ## Audit root npm and Python dependencies


security-all: security ## Run all available security audits
	if [[ "$(CHECK_API)" == "1" && -f "$(API_PACKAGE_FILE)" ]]; then
		$(MAKE) audit-api
	fi


# =============================================================================
# 18. UNIFIED VALIDATION
# =============================================================================

check: check-runtime check-package check-syntax check-json \
       check-manifests check-package-lock test-node ## Run baseline validation


check-all: check quality check-python-dependencies ## Run comprehensive development checks


check-strict: check-all test-python ## Run strict validation including Python tests


validate: check-all ## Alias for comprehensive validation


validate-strict: check-strict ## Alias for strict validation


# =============================================================================
# 19. GIT INTEGRITY
# =============================================================================

conflicts: ## Detect unresolved Git index conflicts
	$(GIT) rev-parse --is-inside-work-tree >/dev/null 2>&1 || {
		echo "ERROR: Not inside a Git repository."
		exit 1
	}

	files="$$($(GIT) diff --name-only --diff-filter=U)"

	if [[ -n "$$files" ]]; then
		echo "ERROR: Unresolved Git conflicts found:"
		printf '%s\n' "$$files"
		exit 1
	else
		echo "No unresolved Git index conflicts."
	fi


conflict-markers: ## Scan tracked files for merge conflict markers
	$(GIT) rev-parse --is-inside-work-tree >/dev/null 2>&1 || {
		echo "ERROR: Not inside a Git repository."
		exit 1
	}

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
# 20. RELEASE READINESS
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
			fs.readFileSync("package.json", "utf8")
		);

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
	echo "Review release notes, version, dependencies and working-tree status."
	echo "No commit, push, tag or deployment was performed."


# =============================================================================
# 21. SAFE CACHE CLEANUP
# =============================================================================

clean-cache: clean-python-cache ## Remove known Python cache artifacts


clean-python-cache: ## Remove known Python cache directories and bytecode
	echo "Cleaning approved Python cache artifacts."

	$(PYTHON) - <<'PY'
import os
import shutil
from pathlib import Path

root = Path.cwd().resolve()

excluded_directories = {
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

cache_directories = {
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
        if name not in excluded_directories
        and not (base / name).is_symlink()
    ]

    for name in list(directories):
        if name not in cache_directories:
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
