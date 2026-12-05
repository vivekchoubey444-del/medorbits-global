
#!/usr/bin/env node

/**
 * MedOrbits HTML Validator
 * File: tools/validate-html.js
 * Version: 3.0.0
 *
 * Requirements:
 *   Node.js >= 22
 *
 * Optional development dependency:
 *   npm install --save-dev parse5
 *
 * Usage:
 *   node tools/validate-html.js
 *   node tools/validate-html.js pages
 *   node tools/validate-html.js index.html
 *   node tools/validate-html.js --strict
 *   node tools/validate-html.js --max-files 5000
 *
 * Checks:
 *   - HTML parser errors
 *   - Missing local script, stylesheet, image and link targets
 *   - Duplicate IDs
 *   - Missing image alt attributes
 *   - Broken local HTML fragment references
 *   - Local references resolved using HTML base href
 *   - Unsafe paths and symbolic links
 *
 * Safety:
 *   - Read-only.
 *   - Does not execute application code.
 *   - Does not install dependencies.
 *   - Does not follow symbolic links.
 *   - Rejects paths outside the repository.
 *   - Limits file sizes and scan counts.
 *
 * Limitations:
 *   - Does not validate external URLs.
 *   - Does not evaluate JavaScript-generated references.
 *   - Does not perform a complete accessibility audit.
 *   - Does not validate CSS url() references.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { TextDecoder } from "node:util";

// -----------------------------------------------------------------------------
// CONFIGURATION
// -----------------------------------------------------------------------------

const VERSION = "3.0.0";

const SCRIPT_FILE = fileURLToPath(import.meta.url);
const SCRIPT_DIR = path.dirname(SCRIPT_FILE);
const ROOT = fs.realpathSync(path.resolve(SCRIPT_DIR, ".."));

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

const REFERENCE_ATTRIBUTES = {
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
};

const results = {
  discovered: 0,
  checked: 0,
  passed: 0,
  failed: 0,
  skipped: 0
};

const failures = [];
const warnings = [];

let strictMode = false;

// -----------------------------------------------------------------------------
// CLI
// -----------------------------------------------------------------------------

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

Options:
  --help, -h          Show help.
  --version           Show version.
  --strict            Treat skipped checks and warnings as failures.
  --max-files N       Maximum number of HTML files to inspect.
  --                  End option parsing.

Dependency:
  npm install --save-dev parse5

Checks:
  HTML parsing, duplicate IDs, image alt attributes,
  local references, base href and HTML fragments.

Exit codes:
  0 = All applicable checks passed.
  1 = HTML validation errors found.
  2 = Execution error or incomplete validation.
`);
}

function parseArguments(argv) {
  const options = {
    targets: [],
    maxFiles: DEFAULT_MAX_FILES,
    strict: false
  };

  let parseOptions = true;

  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index];

    if (parseOptions && arg === "--") {
      parseOptions = false;
      continue;
    }

    if (parseOptions && (arg === "--help" || arg === "-h")) {
      printHelp();
      process.exit(0);
    }

    if (parseOptions && arg === "--version") {
      console.log(`MedOrbits HTML Validator v${VERSION}`);
      process.exit(0);
    }

    if (parseOptions && arg === "--strict") {
      options.strict = true;
      continue;
    }

    if (parseOptions && arg === "--max-files") {
      const value = argv[++index];

      if (!value || !/^[1-9]\d*$/.test(value)) {
        throw new Error("--max-files requires a positive integer.");
      }

      options.maxFiles = Number(value);

      if (!Number.isSafeInteger(options.maxFiles)) {
        throw new Error("--max-files is outside the supported range.");
      }

      continue;
    }

    if (parseOptions && arg.startsWith("--max-files=")) {
      const value = arg.slice("--max-files=".length);

      if (!/^[1-9]\d*$/.test(value)) {
        throw new Error("--max-files requires a positive integer.");
      }

      options.maxFiles = Number(value);

      if (!Number.isSafeInteger(options.maxFiles)) {
        throw new Error("--max-files is outside the supported range.");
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

// -----------------------------------------------------------------------------
// PATH SECURITY
// -----------------------------------------------------------------------------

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

function relativePath(file) {
  return path.relative(ROOT, file).split(path.sep).join("/") || ".";
}

function assertSafePath(input) {
  const absolute = path.resolve(ROOT, input);

  if (!isInsideRoot(absolute)) {
    throw new Error(`Path outside repository rejected: ${input}`);
  }

  const rootStat = fs.lstatSync(ROOT);

  if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) {
    throw new Error("Repository root must be a real directory.");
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
        throw new Error(`Path does not exist: ${input}`);
      }

      throw error;
    }

    if (stat.isSymbolicLink()) {
      throw new Error(`Symbolic-link path rejected: ${input}`);
    }
  }

  return absolute;
}

function isHtmlFile(file) {
  return HTML_EXTENSIONS.has(path.extname(file).toLowerCase());
}

// -----------------------------------------------------------------------------
// RESULT RECORDING
// -----------------------------------------------------------------------------

function reportPass(file) {
  results.checked++;
  results.passed++;

  console.log(`[PASS] ${relativePath(file)}`);
}

function reportFailure(file, errors) {
  results.checked++;
  results.failed++;

  const relative = relativePath(file);

  console.error(`\n[FAIL] ${relative}`);

  for (const error of errors) {
    console.error(`  - ${error}`);
    failures.push(`${relative}: ${error}`);
  }
}

function reportSkip(message) {
  results.skipped++;
  warnings.push(message);

  console.warn(`[SKIP] ${message}`);
}

// -----------------------------------------------------------------------------
// FILE DISCOVERY
// -----------------------------------------------------------------------------

function collectHtmlFiles(directory, maxFiles, output = []) {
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
    const fullPath = path.join(safeDirectory, entry.name);

    if (entry.isSymbolicLink()) {
      warnings.push(
        `${relativePath(fullPath)}: symbolic link skipped`
      );
      continue;
    }

    if (entry.isDirectory()) {
      if (EXCLUDED_DIRS.has(entry.name)) {
        continue;
      }

      if (
        collectHtmlFiles(fullPath, maxFiles, output)
      ) {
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

  if (targets.length === 0) {
    const collected = [];

    truncated = collectHtmlFiles(
      ROOT,
      maxFiles,
      collected
    );

    return {
      files: collected,
      truncated
    };
  }

  for (const input of targets) {
    const target = assertSafePath(input);
    const stat = fs.lstatSync(target);

    if (stat.isSymbolicLink()) {
      throw new Error(`Symbolic links are not permitted: ${input}`);
    }

    if (stat.isFile()) {
      if (!isHtmlFile(target)) {
        throw new Error(`Not an HTML file: ${input}`);
      }

      files.add(target);
      continue;
    }

    if (stat.isDirectory()) {
      const collected = [];
      const remaining = maxFiles - files.size;

      if (remaining <= 0) {
        truncated = true;
        break;
      }

      const wasTruncated = collectHtmlFiles(
        target,
        remaining,
        collected
      );

      for (const file of collected) {
        files.add(file);
      }

      if (wasTruncated || files.size >= maxFiles) {
        truncated = wasTruncated;
        break;
      }

      continue;
    }

    throw new Error(`Unsupported path: ${input}`);
  }

  return {
    files: [...files].sort(),
    truncated
  };
}

// -----------------------------------------------------------------------------
// SAFE FILE READING
// -----------------------------------------------------------------------------

function readUtf8File(file) {
  const safeFile = assertSafePath(
    path.relative(ROOT, file)
  );

  const noFollow = fs.constants.O_NOFOLLOW || 0;

  const descriptor = fs.openSync(
    safeFile,
    fs.constants.O_RDONLY | noFollow
  );

  try {
    const stat = fs.fstatSync(descriptor);

    if (!stat.isFile()) {
      throw new Error("Expected a regular file.");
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

      chunks.push(Buffer.from(buffer.subarray(0, bytesRead)));
    }

    return UTF8_DECODER.decode(Buffer.concat(chunks));
  } finally {
    fs.closeSync(descriptor);
  }
}

// -----------------------------------------------------------------------------
// HTML TREE UTILITIES
// -----------------------------------------------------------------------------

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
    item => item.name.toLowerCase() === name.toLowerCase()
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

// -----------------------------------------------------------------------------
// URL AND REFERENCE HANDLING
// -----------------------------------------------------------------------------

function isExternalReference(value) {
  return (
    /^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(value) ||
    value.startsWith("//")
  );
}

function extractSrcset(value) {
  // A data URL may contain commas, making simple srcset splitting unsafe.
  // Skip the entire attribute rather than generating false missing-file errors.
  if (/\bdata:/i.test(value)) {
    return {
      skipped: true,
      urls: []
    };
  }

  const urls = value
    .split(",")
    .map(candidate => candidate.trim().split(/\s+/)[0])
    .filter(Boolean);

  return {
    skipped: false,
    urls
  };
}

function resolveLocalReference(raw, htmlFile, baseDirectory) {
  const value = String(raw).trim();

  if (!value || isExternalReference(value)) {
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

  if (queryIndex !== -1 && (hashIndex === -1 || queryIndex < hashIndex)) {
    pathPart = value.slice(0, queryIndex);
  }

  if (hashIndex !== -1) {
    pathPart = pathPart.slice(0, pathPart.indexOf("#"));
  }

  const fragment = hashIndex !== -1
    ? value.slice(hashIndex + 1).split("?")[0]
    : "";

  // An empty path means the current HTML document.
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
  let stat;

  try {
    stat = fs.lstatSync(target);
  } catch (error) {
    if (error.code === "ENOENT") {
      return {
        exists: false
      };
    }

    return {
      error: `Cannot inspect target: ${error.message}`
    };
  }

  if (stat.isSymbolicLink()) {
    return {
      error: "Target is a symbolic link."
    };
  }

  const realPath = fs.realpathSync(target);

  if (!isInsideRoot(realPath)) {
    return {
      error: "Resolved target escapes repository root."
    };
  }

  return {
    exists: true,
    isFile: stat.isFile(),
    isDirectory: stat.isDirectory()
  };
}

// -----------------------------------------------------------------------------
// BASE HREF
// -----------------------------------------------------------------------------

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

  const rawBase = getAttribute(baseNode, "href").trim();

  if (!rawBase || isExternalReference(rawBase)) {
    if (rawBase && isExternalReference(rawBase)) {
      warnings.push(
        `${relativePath(htmlFile)}: external base href; local references are not checked against that remote base`
      );
    }

    return path.dirname(htmlFile);
  }

  const resolved = resolveLocalReference(
    rawBase,
    htmlFile,
    path.dirname(htmlFile)
  );

  if (!resolved || resolved.error || resolved.skipped) {
    errors.push(
      `Invalid local base href: ${rawBase}`
    );

    return path.dirname(htmlFile);
  }

  const targetInfo = inspectTarget(resolved.target);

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

// -----------------------------------------------------------------------------
// FRAGMENT VALIDATION
// -----------------------------------------------------------------------------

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

// -----------------------------------------------------------------------------
// HTML VALIDATION
// -----------------------------------------------------------------------------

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
    const line = node.sourceCodeLocation?.startLine || "?";

    if (Object.hasOwn(attrs, "id")) {
      const id = attrs.id;

      if (ids.has(id)) {
        errors.push(
          `Duplicate id="${id}" at line ${line}.`
        );
      }

      ids.add(id);
    }

    if (
      node.tagName === "img" &&
      !Object.hasOwn(attrs, "alt")
    ) {
      errors.push(
        `Image missing alt attribute at line ${line}.`
      );
    }

    for (const attribute of REFERENCE_ATTRIBUTES[node.tagName] || []) {
      const value = attrs[attribute];

      if (value === undefined || value.trim() === "") {
        continue;
      }

      if (attribute === "srcset") {
        const parsed = extractSrcset(value);

        if (parsed.skipped) {
          warnings.push(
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
      baseDirectory
    );

    if (!resolved) {
      continue;
    }

    if (resolved.skipped) {
      warnings.push(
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

    const targetInfo = inspectTarget(resolved.target);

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
        decodedFragment = decodeURIComponent(resolved.fragment);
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

// -----------------------------------------------------------------------------
// MAIN
// -----------------------------------------------------------------------------

async function main() {
  let options;

  try {
    options = parseArguments(process.argv.slice(2));
    strictMode = options.strict;
  } catch (error) {
    console.error(`[ERROR] ${error.message}`);
    printHelp();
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
      console.error("[ERROR] parse5 is not installed.");
      console.error("Run: npm install --save-dev parse5");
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
    console.error(`[ERROR] ${error.message}`);
    process.exitCode = 2;
    return;
  }

  const files = discovery.files;

  results.discovered = files.length;

  if (files.length === 0) {
    console.log("[INFO] No HTML files found.");
    return;
  }

  const fragmentCache = new Map();

  console.log("============================================================");
  console.log("MedOrbits HTML Validation");
  console.log("============================================================");
  console.log(`Repository: ${ROOT}`);
  console.log(`Version:    ${VERSION}`);
  console.log(`Files:      ${files.length}`);
  console.log(`Strict:     ${strictMode ? "ON" : "OFF"}`);
  console.log("============================================================");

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

  if (discovery.truncated) {
    warnings.push(
      `Maximum HTML file limit reached (${options.maxFiles}). Scan is incomplete.`
    );
  }

  console.log("\n============================================================");
  console.log("MedOrbits HTML Validation Summary");
  console.log("============================================================");
  console.log(`Discovered: ${results.discovered}`);
  console.log(`Checked:    ${results.checked}`);
  console.log(`Passed:     ${results.passed}`);
  console.log(`Failed:     ${results.failed}`);
  console.log(`Warnings:   ${warnings.length}`);
  console.log("============================================================");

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

  if (results.failed > 0) {
    console.error("\n[RESULT] HTML VALIDATION FAILED");
    process.exitCode = 1;
    return;
  }

  if (discovery.truncated || (strictMode && warnings.length > 0)) {
    console.warn(
      "\n[RESULT] PARTIAL VALIDATION. Review warnings and skipped checks."
    );
    process.exitCode = 2;
    return;
  }

  console.log(
    "\n[RESULT] All checked HTML files passed the configured checks."
  );

  console.log(
    "[INFO] This is not a complete accessibility, CSS, browser or application-runtime audit."
  );
}

main().catch(error => {
  console.error(`[FATAL] ${error.stack || error.message}`);
  process.exitCode = 2;
});
