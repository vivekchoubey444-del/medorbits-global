import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

let loaded = false;
let loadedPath = null;

const ENV_KEY_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;

/**
 * Removes matching quotes and handles basic escaped characters.
 *
 * @param {string} value
 * @returns {string}
 */
function parseEnvironmentValue(value) {
  const trimmed = value.trim();

  if (trimmed.length >= 2) {
    const first = trimmed[0];
    const last = trimmed.at(-1);

    if (
      (first === '"' && last === '"') ||
      (first === "'" && last === "'")
    ) {
      const unquoted = trimmed.slice(1, -1);

      if (first === '"') {
        return unquoted
          .replace(/\\n/g, "\n")
          .replace(/\\r/g, "\r")
          .replace(/\\"/g, '"')
          .replace(/\\\\/g, "\\");
      }

      return unquoted;
    }
  }

  // Remove unquoted inline comments.
  return trimmed.replace(/\s+#.*$/, "").trim();
}

/**
 * Parses a .env file without requiring dotenv.
 *
 * Does not overwrite variables already supplied by the host.
 *
 * @param {string} content
 * @param {NodeJS.ProcessEnv} target
 */
function parseEnvironmentFile(content, target = process.env) {
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();

    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }

    const match = trimmed.match(
      /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/
    );

    if (!match) {
      continue;
    }

    const [, key, rawValue] = match;

    if (
      !ENV_KEY_PATTERN.test(key) ||
      Object.prototype.hasOwnProperty.call(target, key)
    ) {
      continue;
    }

    target[key] = parseEnvironmentValue(rawValue);
  }
}

/**
 * Loads environment variables from a .env file.
 *
 * Production environments are expected to receive variables
 * directly from the hosting platform.
 *
 * @param {object} options
 * @param {string} [options.path] - Custom environment file path.
 * @param {boolean} [options.force=false] - Reload environment file.
 * @returns {boolean} Whether the environment file was loaded.
 */
export function loadEnvironment(options = {}) {
  const isProduction = process.env.NODE_ENV === "production";

  if (isProduction) {
    loaded = true;
    return false;
  }

  const envPath = path.resolve(
    options.path ?? path.resolve(process.cwd(), ".env")
  );

  if (loaded && !options.force) {
    return loadedPath === envPath;
  }

  if (!fs.existsSync(envPath)) {
    loaded = true;
    loadedPath = envPath;
    return false;
  }

  const stats = fs.statSync(envPath);

  if (!stats.isFile()) {
    throw new Error(`Environment path is not a file: ${envPath}`);
  }

  // Prefer dotenv when installed.
  // Hosting-provided variables must never be overwritten.
  try {
    const dotenv = require("dotenv");

    if (typeof dotenv.config === "function") {
      const result = dotenv.config({
        path: envPath,
        override: false,
        quiet: true
      });

      if (result.error) {
        throw result.error;
      }
    } else {
      parseEnvironmentFile(fs.readFileSync(envPath, "utf8"));
    }
  } catch (error) {
    if (error?.code !== "MODULE_NOT_FOUND") {
      throw error;
    }

    parseEnvironmentFile(fs.readFileSync(envPath, "utf8"));
  }

  loaded = true;
  loadedPath = envPath;

  return true;
}

/**
 * Validates required environment configuration.
 *
 * @param {NodeJS.ProcessEnv} env
 * @returns {true}
 */
export function validateEnvironment(env = process.env) {
  const enabled = String(env.OPENAI_ENABLED ?? "false")
    .trim()
    .toLowerCase() === "true";

  if (enabled && !env.OPENAI_API_KEY?.trim()) {
    throw new Error("Missing OPENAI_API_KEY.");
  }

  if (enabled && !env.OPENAI_MODEL?.trim()) {
    throw new Error("Missing OPENAI_MODEL.");
  }

  return true;
}

/**
 * Returns environment loader state.
 * Useful for diagnostics and tests.
 */
export function getEnvironmentLoadState() {
  return Object.freeze({
    loaded,
    path: loadedPath
  });
}

/**
 * Resets module state for isolated tests.
 *
 * Does not clear process.env.
 */
export function resetEnvironmentLoaderForTests() {
  loaded = false;
  loadedPath = null;
}

export default {
  loadEnvironment,
  validateEnvironment,
  getEnvironmentLoadState,
  resetEnvironmentLoaderForTests
};
