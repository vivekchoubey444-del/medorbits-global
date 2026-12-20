#!/usr/bin/env node
"use strict";

// =============================================================================
// MEDORBITS GLOBAL -- NODE.JS RUNTIME VERSION VALIDATOR
// =============================================================================
//
// File: scripts/check-node-version.js
// Version: 2.0.0
// Policy: MO-NODE-RUNTIME-001
//
// PURPOSE:
//   - Enforce the minimum supported Node.js version.
//   - Validate the active Node.js runtime.
//   - Reject unsupported and prerelease versions.
//   - Provide actionable developer and CI feedback.
//   - Support machine-readable JSON output.
//
// MINIMUM SUPPORTED VERSION:
//   Node.js >= 22.13.0
//
// DEPENDENCIES:
//   Node.js built-in modules only.
//
// USAGE:
//   node scripts/check-node-version.js
//   node scripts/check-node-version.js --strict
//   node scripts/check-node-version.js --json
//   node scripts/check-node-version.js --help
//
// =============================================================================

const SCRIPT_NAME = "MedOrbits Node.js Version Check";
const SCRIPT_VERSION = "2.0.0";
const POLICY_ID = "MO-NODE-RUNTIME-001";

const MINIMUM_NODE_VERSION = Object.freeze({
  major: 22,
  minor: 13,
  patch: 0,
  prerelease: null
});

const VERSION_PATTERN =
  /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;

const PRERELEASE_IDENTIFIER_PATTERN =
  /^[0-9A-Za-z-]+$/;

const args = process.argv.slice(2);

function parseArguments(argv) {
  const options = {
    json: false,
    strict: false,
    help: false
  };

  for (const argument of argv) {
    switch (argument) {
      case "--json":
        options.json = true;
        break;

      case "--strict":
        options.strict = true;
        break;

      case "--help":
      case "-h":
        options.help = true;
        break;

      default:
        throw new Error(`Unknown argument: ${argument}`);
    }
  }

  return options;
}

/**
 * Parse a semantic version.
 *
 * @param {string} version
 * @returns {{
 *   major: number,
 *   minor: number,
 *   patch: number,
 *   prerelease: string[] | null
 * } | null}
 */
function parseVersion(version) {
  if (typeof version !== "string") {
    return null;
  }

  const match = VERSION_PATTERN.exec(version.trim());

  if (!match) {
    return null;
  }

  const [, majorText, minorText, patchText, prereleaseText] = match;

  const major = Number(majorText);
  const minor = Number(minorText);
  const patch = Number(patchText);

  if (
    !Number.isSafeInteger(major) ||
    !Number.isSafeInteger(minor) ||
    !Number.isSafeInteger(patch)
  ) {
    return null;
  }

  let prerelease = null;

  if (prereleaseText !== undefined) {
    const identifiers = prereleaseText.split(".");

    if (
      identifiers.length === 0 ||
      identifiers.some(
        (identifier) =>
          !identifier ||
          !PRERELEASE_IDENTIFIER_PATTERN.test(identifier)
      )
    ) {
      return null;
    }

    for (const identifier of identifiers) {
      if (
        /^\d+$/.test(identifier) &&
        identifier.length > 1 &&
        identifier.startsWith("0")
      ) {
        return null;
      }
    }

    prerelease = identifiers;
  }

  return {
    major,
    minor,
    patch,
    prerelease
  };
}

/**
 * Compare semantic-version prerelease identifiers.
 *
 * SemVer precedence:
 * - Numeric identifiers have lower precedence than nonnumeric ones.
 * - Numeric identifiers are compared numerically.
 * - Nonnumeric identifiers are compared lexically.
 * - A version without prerelease identifiers is higher than
 *   the corresponding prerelease version.
 */
function comparePrerelease(current, minimum) {
  if (current === null && minimum === null) {
    return 0;
  }

  if (current === null) {
    return 1;
  }

  if (minimum === null) {
    return -1;
  }

  const length = Math.max(current.length, minimum.length);

  for (let index = 0; index < length; index++) {
    if (index >= current.length) {
      return -1;
    }

    if (index >= minimum.length) {
      return 1;
    }

    const left = current[index];
    const right = minimum[index];

    if (left === right) {
      continue;
    }

    const leftNumeric = /^\d+$/.test(left);
    const rightNumeric = /^\d+$/.test(right);

    if (leftNumeric && rightNumeric) {
      const leftNumber = BigInt(left);
      const rightNumber = BigInt(right);

      if (leftNumber < rightNumber) return -1;
      if (leftNumber > rightNumber) return 1;

      continue;
    }

    if (leftNumeric && !rightNumeric) {
      return -1;
    }

    if (!leftNumeric && rightNumeric) {
      return 1;
    }

    return left < right ? -1 : 1;
  }

  return 0;
}

/**
 * Compare two parsed semantic versions.
 *
 * Returns:
 *   -1 when current is lower.
 *    0 when equal.
 *    1 when current is higher.
 *
 * @param {object} current
 * @param {object} minimum
 * @returns {number}
 */
function compareVersions(current, minimum) {
  for (const field of ["major", "minor", "patch"]) {
    if (current[field] < minimum[field]) {
      return -1;
    }

    if (current[field] > minimum[field]) {
      return 1;
    }
  }

  return comparePrerelease(
    current.prerelease,
    minimum.prerelease
  );
}

/**
 * Format a semantic version.
 */
function formatVersion(version) {
  const base =
    `${version.major}.${version.minor}.${version.patch}`;

  if (version.prerelease) {
    return `${base}-${version.prerelease.join(".")}`;
  }

  return base;
}

/**
 * Generate a machine-readable validation result.
 */
function createResult({
  status,
  detected,
  required,
  environment,
  message,
  recommendations,
  exitCode
}) {
  return {
    tool: SCRIPT_NAME,
    version: SCRIPT_VERSION,
    policy: POLICY_ID,
    status,
    runtime: {
      detected,
      required: `>= ${required}`,
      environment
    },
    message,
    recommendations,
    exitCode
  };
}

function printHelp() {
  console.log(`
${SCRIPT_NAME} v${SCRIPT_VERSION}

Usage:
  node scripts/check-node-version.js [options]

Options:
  --strict       Enforce strict runtime validation
  --json         Print machine-readable JSON
  --help, -h     Display help

Runtime requirement:
  Node.js >= ${formatVersion(MINIMUM_NODE_VERSION)}

Examples:
  node scripts/check-node-version.js
  node scripts/check-node-version.js --strict
  node scripts/check-node-version.js --json
`);
}

function printHumanResult(result) {
  console.log(`\n${SCRIPT_NAME}`);
  console.log("----------------------------------------");
  console.log(`Detected Node.js: ${result.runtime.detected}`);
  console.log(`Required Node.js: ${result.runtime.required}`);
  console.log(`Environment:      ${result.runtime.environment}`);
  console.log(`Status:           ${result.status.toUpperCase()}`);
  console.log("----------------------------------------");

  if (result.status === "passed") {
    console.log("\n[PASS] Node.js runtime version is supported.");
    console.log("[PASS] Runtime version validation completed.\n");
    return;
  }

  console.error("\n[FAIL] Unsupported Node.js runtime.");
  console.error(`[REASON] ${result.message}`);

  console.error("\nRecommended installation commands:");
  console.error("  nvm install 22");
  console.error("  nvm use 22");

  console.error("\nVerify your installation:");
  console.error("  node --version");
}

function main() {
  const options = parseArguments(args);

  if (options.help) {
    printHelp();
    return 0;
  }

  const detectedVersion = process.versions.node;
  const currentVersion = parseVersion(detectedVersion);
  const minimumVersion = MINIMUM_NODE_VERSION;

  const environment =
    process.env.NODE_ENV || "unspecified";

  const minimumFormatted = formatVersion(minimumVersion);

  if (!currentVersion) {
    const result = createResult({
      status: "failed",
      detected: detectedVersion,
      required: minimumFormatted,
      environment,
      message: "Unable to parse the active Node.js version.",
      recommendations: [
        "Install a valid supported Node.js release.",
        "Verify the active runtime using node --version."
      ],
      exitCode: 1
    });

    if (options.json) {
      console.log(JSON.stringify(result, null, 2));
    } else {
      printHumanResult(result);
    }

    return result.exitCode;
  }

  const comparison = compareVersions(
    currentVersion,
    minimumVersion
  );

  if (comparison < 0) {
    const result = createResult({
      status: "failed",
      detected: detectedVersion,
      required: minimumFormatted,
      environment,
      message:
        `Detected Node.js ${detectedVersion}; ` +
        `minimum supported version is ${minimumFormatted}.`,
      recommendations: [
        "Upgrade Node.js to version 22.13.0 or later.",
        "Use nvm install 22.",
        "Use nvm use 22.",
        "Verify the active runtime using node --version."
      ],
      exitCode: 1
    });

    if (options.json) {
      console.log(JSON.stringify(result, null, 2));
    } else {
      printHumanResult(result);
    }

    return result.exitCode;
  }

  const result = createResult({
    status: "passed",
    detected: detectedVersion,
    required: minimumFormatted,
    environment,
    message: "Active Node.js runtime meets the minimum requirement.",
    recommendations: [],
    exitCode: 0
  });

  if (options.json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    printHumanResult(result);
  }

  return result.exitCode;
}

try {
  process.exitCode = main();
} catch (error) {
  const result = {
    tool: SCRIPT_NAME,
    version: SCRIPT_VERSION,
    policy: POLICY_ID,
    status: "error",
    message: "An unexpected runtime validation error occurred.",
    exitCode: 2
  };

  if (process.env.NODE_ENV !== "production") {
    result.debug = error.message;
  }

  if (args.includes("--json")) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.error("\n[ERROR] Node.js version validation failed.");
    console.error(result.message);

    if (result.debug) {
      console.error(`[DEBUG] ${result.debug}`);
    }
  }

  process.exitCode = result.exitCode;
}
