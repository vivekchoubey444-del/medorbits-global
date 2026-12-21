#!/usr/bin/env node

// =============================================================================
// MEDORBITS GLOBAL
// HTML STRUCTURE AND LOCAL REFERENCE VALIDATOR
// File: tools/validate-html.js
// Version: 3.1.0
//
// REQUIREMENTS
//   - Node.js >= 22
//   - parse5
//
// INSTALLATION
//   npm install --save-dev parse5
//
// USAGE
//   node tools/validate-html.js
//   node tools/validate-html.js pages
//   node tools/validate-html.js index.html
//   node tools/validate-html.js --strict
//   node tools/validate-html.js --max-files 5000
//   node tools/validate-html.js --json
//
// CHECKS
//   - HTML parser errors
//   - Missing local script, stylesheet, image and link targets
//   - Duplicate IDs
//   - Missing image alt attributes
//   - Broken local HTML fragment references
//   - Local references resolved using HTML base href
//   - Unsafe paths and symbolic links
//   - UTF-8 validity and file-size limits
//
// SECURITY
//   - Read-only operation.
//   - Does not execute application code.
//   - Does not install dependencies.
//   - Does not follow symbolic links.
//   - Rejects paths outside the repository.
//   - Rejects symbolic links in path components.
//   - Uses O_NOFOLLOW where supported.
//   - Limits file sizes and scan counts.
//   - Does not fetch remote URLs.
//
// EXIT CODES
//   0 = Validation passed.
//   1 = Validation failures.
//   2 = Execution error or incomplete validation.
// =============================================================================

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { TextDecoder } from "node:util";

// =============================================================================
// CONFIGURATION
// =============================================================================

const VERSION = "3.1.0";

const SCRIPT_FILE = fileURLToPath(import.meta.url);
const SCRIPT_DIR = path.dirname(SCRIPT_FILE);

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const DEFAULT_MAX_FILES = 20000;

const UTF8_DECODER = new TextDecoder("utf-8", {
  fatal: true
});

const EXCLUDED_DIRS = new Set([
  ".git",
  ".hg",
  ".svn",
  "node_modules",
  ".venv",
  "venv",
  "vendor",
  "__pycache__",
  "dist",
  "build",
  "coverage",
  ".next",
  ".nuxt",
  ".output",
  ".cache",
  ".turbo",
  ".pytest_cache",
  ".mypy_cache",
  ".ruff_cache",
  "repository-reports"
]);

const HTML_EXTENSIONS = new Set([
  ".html",
  ".htm"
]);

const REFERENCE_ATTRIBUTES = Object.freeze({
  script: ["src"],
  img: ["src", "srcset"],
  source: ["src", "srcset"],
  video: ["src", "poster"],
  audio: ["src"],
  iframe: ["src"],
  embed: ["src"],
  track: ["src"],
  link: ["href"],
  a: ["href"],
  form: ["action"]
});

const results = {
  discovered: 0,
  checked: 0,
  passed: 0,
  failed: 0,
  skipped: 0
};

const failures = [];
const warnings = [];

let ROOT;
let strictMode = false;
let jsonMode = false;

// =============================================================================
// OUTPUT
// =============================================================================

function logInfo(message) {
  if (!jsonMode) {
    console.log(message);
  }
}

function logWarning(message) {
  warnings.push(message);

  if (!jsonMode) {
    console.warn(`[WARNING] ${message}`);
  }
}

function logError(message) {
  failures.push(message);

  if (!jsonMode) {
    console.error(`[ERROR] ${message}`);
  }
}

function relativePath(file) {
  return path.relative(ROOT, file)
    .split(path.sep)
    .join("/") || ".";
}

function printHelp() {
  console.log(`
MedOrbits HTML Validator v${VERSION}

Usage:
  node tools/validate-html.js [options] [paths...]

Examples:
  node tools/validate-html.js
  node tools/validate-html.js pages
  node tools/validate-html.js index.html
  node tools/validate-html.js --strict
  node tools/validate-html.js --max-files 5000
  node tools/validate-html.js --json

Options:
  --help, -h          Show help.
  --version           Show version.
  --strict            Treat warnings, skips and incomplete scans as failures.
  --max-files N       Maximum HTML files to inspect.
  --json              Emit a machine-readable JSON report.
  --                  End option parsing.

Dependency:
  npm install --save-dev parse5

Exit codes:
  0 = Validation passed.
  1 = Validation failures.
  2 = Execution error or incomplete validation.
`);
}

// =============================================================================
// CLI
// =============================================================================

function parseArguments(argv) {
  const options = {
    targets: [],
    maxFiles: DEFAULT_MAX_FILES,
    strict: false,
    json: false,
    help: false,
    version: false
  };

  let parseOptions = true;

  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index];

    if (parseOptions && arg === "--") {
      parseOptions = false;
      continue;
    }

    if (parseOptions && (arg === "--help" || arg === "-h")) {
      options.help = true;
      continue;
    }

    if (parseOptions && arg === "--version") {
      options.version = true;
      continue;
    }

    if (parseOptions && arg === "--strict") {
      options.strict = true;
      continue;
    }

    if (parseOptions && arg === "--json") {
      options.json = true;
      continue;
    }

    if (parseOptions && arg === "--max-files") {
      const value = argv[++index];

      if (!value || !/^[1-9]\d*$/.test(value)) {
        throw new Error(
          "--max-files requires a positive integer."
        );
      }

      options.maxFiles = Number(value);

      if (!Number.isSafeInteger(options.maxFiles)) {
        throw new Error(
          "--max-files is outside the supported range."
        );
      }

      continue;
    }

    if (parseOptions && arg.startsWith("--max-files=")) {
      const value = arg.slice("--max-files=".length);

      if (!/^[1-9]\d*$/.test(value)) {
        throw new Error(
          "--max-files requires a positive integer."
        );
      }

      options.maxFiles = Number(value);

      if (!Number.isSafeInteger(options.maxFiles)) {
        throw new Error(
          "--max-files is outside the supported range."
        );
      }

      continue;
    }

    if (parseOptions && arg.startsWith("-")) {
      throw new Error(`Unknown option: ${arg}`);
    }

    options.targets.push(arg);
  }

  return options;
}

// =============================================================================
// REPOSITORY ROOT VALIDATION
// =============================================================================

function findRepositoryRoot() {
  const candidate = path.resolve(SCRIPT_DIR, "..");

  const stat = fs.lstatSync(candidate);

  if (stat.isSymbolicLink()) {
    throw new Error(
      "Repository root cannot be a symbolic link."
    );
  }

  if (!stat.isDirectory()) {
    throw new Error(
      "Repository root must be a directory."
    );
  }

  const real = fs.realpathSync(candidate);

  if (path.resolve(real) !== path.resolve(candidate)) {
    throw new Error(
      "Repository root resolution is inconsistent."
    );
  }

  return real;
}

// =============================================================================
// PATH SECURITY
// =============================================================================

function isInsideRoot(target) {
  const relative = path.relative(ROOT, target);

  return (
    relative === "" ||
    (
      relative !== ".." &&
      !relative.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(relative)
    )
  );
}

function assertSafePath(input) {
  const absolute = path.resolve(ROOT, input);

  if (!isInsideRoot(absolute)) {
    throw new Error(
      `Path outside repository rejected: ${input}`
    );
  }

  const rootStat = fs.lstatSync(ROOT);

  if (
    rootStat.isSymbolicLink() ||
    !rootStat.isDirectory()
  ) {
    throw new Error(
      "Repository root must be a real directory."
    );
  }

  const relative = path.relative(ROOT, absolute);

  let current = ROOT;

  for (const part of relative.split(path.sep).filter(Boolean)) {
    current = path.join(current, part);

    let stat;

    try {
      stat = fs.lstatSync(current);
    } catch (error) {
      if (error.code === "ENOENT") {
        throw new Error(
          `Path does not exist: ${input}`
        );
      }

      throw error;
    }

    if (stat.isSymbolicLink()) {
      throw new Error(
        `Symbolic-link path rejected: ${input}`
      );
    }
  }

  return absolute;
}

function assertSafeExistingTarget(target) {
  if (!isInsideRoot(target)) {
    throw new Error(
      "Target escapes repository root."
    );
  }

  const relative = path.relative(ROOT, target);

  return assertSafePath(relative);
}

function isHtmlFile(file) {
  return HTML_EXTENSIONS.has(
    path.extname(file).toLowerCase()
  );
}

// =============================================================================
// FILE DISCOVERY
// =============================================================================

function collectHtmlFiles(directory, maxFiles, output) {
  const safeDirectory = assertSafePath(directory);

  const stat = fs.lstatSync(safeDirectory);

  if (!stat.isDirectory()) {
    throw new Error(
      `Expected a directory: ${relativePath(safeDirectory)}`
    );
  }

  const entries = fs.readdirSync(safeDirectory, {
    withFileTypes: true
  });

  entries.sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of entries) {
    const fullPath = path.join(
      safeDirectory,
      entry.name
    );

    if (entry.isSymbolicLink()) {
      logWarning(
        `${relativePath(fullPath)}: symbolic link skipped`
      );

      continue;
    }

    if (entry.isDirectory()) {
      if (EXCLUDED_DIRS.has(entry.name)) {
        continue;
      }

      if (
        output.length >= maxFiles
      ) {
        return true;
      }

      const truncated = collectHtmlFiles(
        fullPath,
        maxFiles,
        output
      );

      if (truncated) {
        return true;
      }

      continue;
    }

    if (entry.isFile() && isHtmlFile(fullPath)) {
      if (output.length >= maxFiles) {
        return true;
      }

      output.push(fullPath);
    }
  }

  return false;
}

function resolveTargets(targets, maxFiles) {
  const files = new Set();
  let truncated = false;

  const inputs = targets.length > 0
    ? targets
    : ["."];

  for (const input of inputs) {
    const target = assertSafePath(input);
    const stat = fs.lstatSync(target);

    if (stat.isSymbolicLink()) {
      throw new Error(
        `Symbolic links are not permitted: ${input}`
      );
    }

    if (stat.isFile()) {
      if (!isHtmlFile(target)) {
        throw new Error(
          `Not an HTML file: ${input}`
        );
      }

      if (!files.has(target)) {
        if (files.size >= maxFiles) {
          truncated = true;
          break;
        }

        files.add(target);
      }

      continue;
    }

    if (!stat.isDirectory()) {
      throw new Error(
        `Unsupported path: ${input}`
      );
    }

    const remaining = maxFiles - files.size;

    if (remaining <= 0) {
      truncated = true;
      break;
    }

    const collected = [];

    const wasTruncated = collectHtmlFiles(
      target,
      remaining + 1,
      collected
    );

    for (const file of collected) {
      if (files.has(file)) {
        continue;
      }

      if (files.size >= maxFiles) {
        truncated = true;
        break;
      }

      files.add(file);
    }

    if (truncated || wasTruncated) {
      truncated = true;
      break;
    }
  }

  return {
    files: [...files].sort(),
    truncated
  };
}

// =============================================================================
// SAFE FILE READING
// =============================================================================

function readUtf8File(file) {
  const safeFile = assertSafeExistingTarget(file);

  const noFollow = fs.constants.O_NOFOLLOW || 0;

  const descriptor = fs.openSync(
    safeFile,
    fs.constants.O_RDONLY | noFollow
  );

  try {
    const stat = fs.fstatSync(descriptor);

    if (!stat.isFile()) {
      throw new Error(
        "Expected a regular file."
      );
    }

    if (stat.size > MAX_FILE_SIZE) {
      throw new Error(
        `File exceeds ${MAX_FILE_SIZE / 1024 / 1024} MB size limit.`
      );
    }

    const chunks = [];
    const buffer = Buffer.alloc(64 * 1024);

    let total = 0;

    while (true) {
      const bytesRead = fs.readSync(
        descriptor,
        buffer,
        0,
        buffer.length,
        null
      );

      if (bytesRead === 0) {
        break;
      }

      total += bytesRead;

      if (total > MAX_FILE_SIZE) {
        throw new Error(
          `File exceeds ${MAX_FILE_SIZE / 1024 / 1024} MB size limit.`
        );
      }

      chunks.push(
        Buffer.from(
          buffer.subarray(0, bytesRead)
        )
      );
    }

    return UTF8_DECODER.decode(
      Buffer.concat(chunks)
    );
  } finally {
    fs.closeSync(descriptor);
  }
}

// =============================================================================
// HTML TREE UTILITIES
// =============================================================================

function walk(node, callback) {
  callback(node);

  for (const child of node.childNodes || []) {
    walk(child, callback);
  }

  if (node.content) {
    walk(node.content, callback);
  }
}

function getAttributes(node) {
  return Object.fromEntries(
    (node.attrs || []).map(attribute => [
      attribute.name.toLowerCase(),
      attribute.value
    ])
  );
}

function getAttribute(node, name) {
  const attribute = node.attrs?.find(
    item =>
      item.name.toLowerCase() === name.toLowerCase()
  );

  return attribute?.value;
}

function parseHtml(source, parse5) {
  const parseErrors = [];

  const document = parse5.parse(source, {
    sourceCodeLocationInfo: true,

    onParseError(error) {
      parseErrors.push(
        `HTML parse error at line ${error.startLine || "?"}, ` +
        `column ${error.startCol || "?"}: ${error.code}`
      );
    }
  });

  return {
    document,
    parseErrors
  };
}

// =============================================================================
// URL AND REFERENCE HANDLING
// =============================================================================

function isExternalReference(value) {
  return (
    /^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(value)
  );
}

function extractSrcset(value) {
  // Conservative parsing:
  // Data URLs contain commas and cannot safely be processed using
  // a simple comma split. Skip the entire attribute if one is present.

  if (/\bdata:/i.test(value)) {
    return {
      skipped: true,
      urls: []
    };
  }

  const urls = value
    .split(",")
    .map(candidate =>
      candidate.trim().split(/\s+/)[0]
    )
    .filter(Boolean);

  return {
    skipped: false,
    urls
  };
}

function resolveLocalReference(raw, htmlFile, baseDirectory) {
  const value = String(raw).trim();

  if (!value) {
    return null;
  }

  if (isExternalReference(value)) {
    return null;
  }

  if (
    value.startsWith("data:") ||
    value.startsWith("blob:") ||
    value.startsWith("javascript:")
  ) {
    return null;
  }

  if (/[${}]/.test(value)) {
    return {
      skipped: true,
      reason: "Dynamic template reference"
    };
  }

  const hashIndex = value.indexOf("#");

  const queryIndex = value.indexOf("?");

  let pathPart = value;

  if (
    queryIndex !== -1 &&
    (hashIndex === -1 || queryIndex < hashIndex)
  ) {
    pathPart = value.slice(0, queryIndex);
  }

  let fragment = "";

  if (hashIndex !== -1) {
    const hashPart = value.slice(hashIndex + 1);

    fragment = hashPart.split("?")[0];

    pathPart = pathPart.split("#")[0];
  }

  if (!pathPart) {
    return {
      target: htmlFile,
      fragment
    };
  }

  let decodedPath;

  try {
    decodedPath = decodeURIComponent(pathPart);
  } catch {
    return {
      error: `Invalid URL encoding: ${value}`
    };
  }

  if (decodedPath.includes("\0")) {
    return {
      error: `Invalid null byte in URL: ${value}`
    };
  }

  // Browser URL paths use forward slashes.
  // Backslashes are rejected to avoid platform-dependent resolution.
  if (decodedPath.includes("\\")) {
    return {
      error: `Backslash in local URL path is not permitted: ${value}`
    };
  }

  const isRootRelative = decodedPath.startsWith("/");

  const base = isRootRelative
    ? ROOT
    : baseDirectory;

  const target = path.resolve(
    base,
    decodedPath.replace(/^\/+/, "")
  );

  if (!isInsideRoot(target)) {
    return {
      error: `Reference escapes repository root: ${value}`
    };
  }

  return {
    target,
    fragment
  };
}

function inspectTarget(target) {
  try {
    const safeTarget = assertSafeExistingTarget(target);

    const stat = fs.lstatSync(safeTarget);

    if (stat.isSymbolicLink()) {
      return {
        error: "Target is a symbolic link."
      };
    }

    return {
      exists: true,
      isFile: stat.isFile(),
      isDirectory: stat.isDirectory()
    };
  } catch (error) {
    if (
      error.code === "ENOENT" ||
      error.message.startsWith("Path does not exist:")
    ) {
      return {
        exists: false
      };
    }

    return {
      error: error.message
    };
  }
}

// =============================================================================
// BASE HREF
// =============================================================================

function getBaseDirectory(document, htmlFile, errors) {
  let baseNode = null;

  walk(document, node => {
    if (
      !baseNode &&
      node.tagName === "base" &&
      getAttribute(node, "href") !== undefined
    ) {
      baseNode = node;
    }
  });

  if (!baseNode) {
    return path.dirname(htmlFile);
  }

  const rawBase = getAttribute(
    baseNode,
    "href"
  ).trim();

  if (!rawBase) {
    return path.dirname(htmlFile);
  }

  if (isExternalReference(rawBase)) {
    logWarning(
      `${relativePath(htmlFile)}: external base href; relative local references cannot be verified against the remote base`
    );

    return null;
  }

  const resolved = resolveLocalReference(
    rawBase,
    htmlFile,
    path.dirname(htmlFile)
  );

  if (
    !resolved ||
    resolved.error ||
    resolved.skipped
  ) {
    errors.push(
      `Invalid local base href: ${rawBase}`
    );

    return path.dirname(htmlFile);
  }

  const targetInfo = inspectTarget(
    resolved.target
  );

  if (targetInfo.error) {
    errors.push(
      `Cannot inspect base href target: ${targetInfo.error}`
    );

    return path.dirname(htmlFile);
  }

  if (!targetInfo.exists) {
    errors.push(
      `Missing base href target: ${rawBase}`
    );

    return path.dirname(htmlFile);
  }

  if (targetInfo.isDirectory) {
    return resolved.target;
  }

  if (targetInfo.isFile) {
    return path.dirname(resolved.target);
  }

  errors.push(
    `Base href does not resolve to a file or directory: ${rawBase}`
  );

  return path.dirname(htmlFile);
}

// =============================================================================
// FRAGMENT VALIDATION
// =============================================================================

function collectFragmentIds(document) {
  const ids = new Set();

  walk(document, node => {
    if (!node.tagName) {
      return;
    }

    const id = getAttribute(node, "id");

    if (id !== undefined) {
      ids.add(id);
    }

    if (node.tagName === "a") {
      const name = getAttribute(node, "name");

      if (name !== undefined) {
        ids.add(name);
      }
    }
  });

  return ids;
}

function getTargetFragmentIds(target, parse5, cache) {
  if (cache.has(target)) {
    return cache.get(target);
  }

  const source = readUtf8File(target);

  const document = parse5.parse(source);

  const ids = collectFragmentIds(document);

  cache.set(target, ids);

  return ids;
}

// =============================================================================
// HTML VALIDATION
// =============================================================================

function checkHtml(file, parse5, fragmentCache) {
  const errors = [];
  const ids = new Set();
  const references = [];

  let source;

  try {
    source = readUtf8File(file);
  } catch (error) {
    return [
      `Cannot read HTML file: ${error.message}`
    ];
  }

  const {
    document,
    parseErrors
  } = parseHtml(source, parse5);

  errors.push(...parseErrors);

  const baseDirectory = getBaseDirectory(
    document,
    file,
    errors
  );

  walk(document, node => {
    if (!node.tagName) {
      return;
    }

    const attrs = getAttributes(node);

    const line =
      node.sourceCodeLocation?.startLine || "?";

    // Duplicate IDs.
    if (Object.hasOwn(attrs, "id")) {
      const id = attrs.id;

      if (ids.has(id)) {
        errors.push(
          `Duplicate id="${id}" at line ${line}.`
        );
      }

      ids.add(id);
    }

    // Image alt attribute.
    if (
      node.tagName === "img" &&
      !Object.hasOwn(attrs, "alt")
    ) {
      errors.push(
        `Image missing alt attribute at line ${line}.`
      );
    }

    // Local references.
    for (
      const attribute of
      REFERENCE_ATTRIBUTES[node.tagName] || []
    ) {
      const value = attrs[attribute];

      if (
        value === undefined ||
        value.trim() === ""
      ) {
        continue;
      }

      if (attribute === "srcset") {
        const parsed = extractSrcset(value);

        if (parsed.skipped) {
          results.skipped++;

          logWarning(
            `${relativePath(file)}: srcset containing data URL skipped at line ${line}`
          );

          continue;
        }

        for (const url of parsed.urls) {
          references.push({
            url,
            line,
            tag: node.tagName,
            attribute
          });
        }
      } else {
        references.push({
          url: value,
          line,
          tag: node.tagName,
          attribute
        });
      }
    }
  });

  for (const reference of references) {
    const resolved = resolveLocalReference(
      reference.url,
      file,
      baseDirectory ?? path.dirname(file)
    );

    if (!resolved) {
      continue;
    }

    if (resolved.skipped) {
      results.skipped++;

      logWarning(
        `${relativePath(file)}: ${resolved.reason} skipped at line ${reference.line}`
      );

      continue;
    }

    if (resolved.error) {
      errors.push(
        `${resolved.error} at line ${reference.line}.`
      );

      continue;
    }

    // If the document uses a remote base URL, relative references
    // cannot be reliably resolved locally.
    if (baseDirectory === null) {
      results.skipped++;

      logWarning(
        `${relativePath(file)}: reference not checked because its base href is external at line ${reference.line}`
      );

      continue;
    }

    const targetInfo = inspectTarget(
      resolved.target
    );

    if (targetInfo.error) {
      errors.push(
        `${targetInfo.error} at line ${reference.line}: ${reference.url}`
      );

      continue;
    }

    if (!targetInfo.exists) {
      errors.push(
        `Missing local target at line ${reference.line}: ${reference.url}`
      );

      continue;
    }

    if (
      resolved.fragment &&
      targetInfo.isFile &&
      isHtmlFile(resolved.target)
    ) {
      let fragmentIds;

      try {
        fragmentIds = getTargetFragmentIds(
          resolved.target,
          parse5,
          fragmentCache
        );
      } catch (error) {
        errors.push(
          `Cannot inspect fragment target at line ${reference.line}: ${error.message}`
        );

        continue;
      }

      let decodedFragment;

      try {
        decodedFragment = decodeURIComponent(
          resolved.fragment
        );
      } catch {
        errors.push(
          `Invalid fragment encoding at line ${reference.line}: ${reference.url}`
        );

        continue;
      }

      if (!fragmentIds.has(decodedFragment)) {
        errors.push(
          `Missing fragment "#${decodedFragment}" at line ${reference.line}: ${reference.url}`
        );
      }
    }
  }

  return errors;
}

// =============================================================================
// REPORTING
// =============================================================================

function reportPass(file) {
  results.checked++;
  results.passed++;

  logInfo(
    `[PASS] ${relativePath(file)}`
  );
}

function reportFailure(file, errors) {
  results.checked++;
  results.failed++;

  const relative = relativePath(file);

  for (const error of errors) {
    logError(
      `${relative}: ${error}`
    );
  }

  if (!jsonMode) {
    console.error(`\n[FAIL] ${relative}`);

    for (const error of errors) {
      console.error(`  - ${error}`);
    }
  }
}

function buildReport(options, discovery) {
  const incomplete =
    discovery.truncated ||
    (strictMode && (
      warnings.length > 0 ||
      results.skipped > 0 ||
      results.discovered === 0
    ));

  return {
    validator: "MedOrbits HTML Validator",
    version: VERSION,
    status:
      results.failed > 0
        ? "failed"
        : incomplete
          ? "incomplete"
          : "passed",
    repository: ROOT,
    strict: strictMode,
    maxFiles: options.maxFiles,
    scanTruncated: discovery.truncated,
    counts: {
      ...results,
      warnings: warnings.length
    },
    warnings,
    failures,
    exitCode:
      results.failed > 0
        ? 1
        : incomplete
          ? 2
          : 0
  };
}

// =============================================================================
// MAIN
// =============================================================================

async function main() {
  let options;

  try {
    options = parseArguments(
      process.argv.slice(2)
    );
  } catch (error) {
    console.error(
      `[ERROR] ${error.message}`
    );

    printHelp();

    process.exitCode = 2;
    return;
  }

  if (options.help) {
    printHelp();
    return;
  }

  if (options.version) {
    console.log(
      `MedOrbits HTML Validator v${VERSION}`
    );

    return;
  }

  strictMode = options.strict;
  jsonMode = options.json;

  try {
    ROOT = findRepositoryRoot();
  } catch (error) {
    const message =
      `Repository initialization failed: ${error.message}`;

    if (jsonMode) {
      console.log(JSON.stringify({
        validator: "MedOrbits HTML Validator",
        version: VERSION,
        status: "error",
        error: message,
        exitCode: 2
      }, null, 2));
    } else {
      console.error(`[FATAL] ${message}`);
    }

    process.exitCode = 2;
    return;
  }

  let parse5;

  try {
    const imported = await import("parse5");

    parse5 = imported.default ?? imported;
  } catch (error) {
    if (
      error.code === "ERR_MODULE_NOT_FOUND" ||
      error.code === "MODULE_NOT_FOUND"
    ) {
      const message =
        "parse5 is not installed. Run: npm install --save-dev parse5";

      if (jsonMode) {
        console.log(JSON.stringify({
          validator: "MedOrbits HTML Validator",
          version: VERSION,
          status: "error",
          error: message,
          exitCode: 2
        }, null, 2));
      } else {
        console.error(`[ERROR] ${message}`);
      }

      process.exitCode = 2;
      return;
    }

    throw error;
  }

  let discovery;

  try {
    discovery = resolveTargets(
      options.targets,
      options.maxFiles
    );
  } catch (error) {
    const message =
      `File discovery failed: ${error.message}`;

    if (jsonMode) {
      console.log(JSON.stringify({
        validator: "MedOrbits HTML Validator",
        version: VERSION,
        status: "error",
        error: message,
        exitCode: 2
      }, null, 2));
    } else {
      console.error(`[ERROR] ${message}`);
    }

    process.exitCode = 2;
    return;
  }

  const files = discovery.files;

  results.discovered = files.length;

  if (discovery.truncated) {
    logWarning(
      `Maximum HTML file limit reached (${options.maxFiles}). Scan is incomplete.`
    );
  }

  if (files.length === 0) {
    if (strictMode) {
      logWarning(
        "No HTML files were discovered in strict mode."
      );
    } else {
      logInfo(
        "[INFO] No HTML files found."
      );
    }

    const report = buildReport(
      options,
      discovery
    );

    if (jsonMode) {
      console.log(
        JSON.stringify(report, null, 2)
      );
    }

    process.exitCode = report.exitCode;
    return;
  }

  const fragmentCache = new Map();

  if (!jsonMode) {
    console.log(
      "============================================================"
    );

    console.log(
      "MedOrbits HTML Validation"
    );

    console.log(
      "============================================================"
    );

    console.log(`Repository: ${ROOT}`);
    console.log(`Version:    ${VERSION}`);
    console.log(`Files:      ${files.length}`);
    console.log(`Strict:     ${strictMode ? "ON" : "OFF"}`);

    console.log(
      "============================================================"
    );
  }

  for (const file of files) {
    try {
      const errors = checkHtml(
        file,
        parse5,
        fragmentCache
      );

      if (errors.length > 0) {
        reportFailure(file, errors);
      } else {
        reportPass(file);
      }
    } catch (error) {
      reportFailure(file, [
        `Unexpected validation error: ${error.message}`
      ]);
    }
  }

  const report = buildReport(
    options,
    discovery
  );

  if (jsonMode) {
    console.log(
      JSON.stringify(report, null, 2)
    );
  } else {
    console.log(
      "\n============================================================"
    );

    console.log(
      "MedOrbits HTML Validation Summary"
    );

    console.log(
      "============================================================"
    );

    console.log(`Discovered: ${results.discovered}`);
    console.log(`Checked:    ${results.checked}`);
    console.log(`Passed:     ${results.passed}`);
    console.log(`Failed:     ${results.failed}`);
    console.log(`Skipped:    ${results.skipped}`);
    console.log(`Warnings:   ${warnings.length}`);

    console.log(
      "============================================================"
    );

    if (warnings.length > 0) {
      console.log("\nWarnings:");

      for (const warning of warnings) {
        console.log(`[WARNING] ${warning}`);
      }
    }

    if (failures.length > 0) {
      console.log("\nFailures:");

      for (const failure of failures) {
        console.log(`[ERROR] ${failure}`);
      }
    }

    if (report.status === "failed") {
      console.error(
        "\n[RESULT] HTML VALIDATION FAILED"
      );
    } else if (report.status === "incomplete") {
      console.warn(
        "\n[RESULT] HTML VALIDATION INCOMPLETE"
      );
    } else {
      console.log(
        "\n[RESULT] All checked HTML files passed."
      );
    }

    console.log(
      "[INFO] This is not a complete accessibility, CSS, browser or application-runtime audit."
    );
  }

  process.exitCode = report.exitCode;
}

// =============================================================================
// EXECUTION
// =============================================================================

main().catch(error => {
  if (jsonMode) {
    console.log(JSON.stringify({
      validator: "MedOrbits HTML Validator",
      version: VERSION,
      status: "fatal",
      error: error.message,
      exitCode: 2
    }, null, 2));
  } else {
    console.error(
      `[FATAL] ${error.stack || error.message}`
    );
  }

  process.exitCode = 2;
});
