import { loadEnvironment } from "./environment.config.js";

const DEFAULTS = Object.freeze({
  baseURL: "https://api.openai.com/v1",
  timeoutMs: 60000,
  maxRetries: 2,
  maxOutputTokens: 1200
});

const ALLOWED_PROTOCOLS = new Set(["https:", "http:"]);

/**
 * Parses a positive integer environment value.
 *
 * @param {string|number|undefined|null} value
 * @param {number} fallback
 * @param {string} name
 * @returns {number}
 */
function parsePositiveInteger(value, fallback, name) {
  if (value === undefined || value === null || value === "") {
    return fallback;
  }

  const parsed = Number(value);

  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new Error(`${name} must be a positive integer.`);
  }

  return parsed;
}

/**
 * Parses the OpenAI integration enabled flag.
 *
 * Accepted values: true, false (case-insensitive).
 *
 * @param {string|boolean|undefined|null} value
 * @returns {boolean}
 */
function parseEnabled(value) {
  if (value === undefined || value === null || value === "") {
    return false;
  }

  if (typeof value === "boolean") {
    return value;
  }

  const normalized = String(value).trim().toLowerCase();

  if (normalized === "true") return true;
  if (normalized === "false") return false;

  throw new Error(
    "OPENAI_ENABLED must be either true or false."
  );
}

/**
 * Validates and normalizes the OpenAI base URL.
 *
 * Non-local endpoints must use HTTPS.
 *
 * @param {string} value
 * @returns {string}
 */
function validateBaseURL(value) {
  let parsed;

  try {
    parsed = new URL(value);
  } catch {
    throw new Error("OPENAI_BASE_URL must be a valid URL.");
  }

  if (!ALLOWED_PROTOCOLS.has(parsed.protocol)) {
    throw new Error("OPENAI_BASE_URL must use HTTP or HTTPS.");
  }

  const isLocalhost =
    parsed.hostname === "localhost" ||
    parsed.hostname === "127.0.0.1" ||
    parsed.hostname === "::1";

  if (parsed.protocol !== "https:" && !isLocalhost) {
    throw new Error(
      "Non-local OpenAI endpoints must use HTTPS."
    );
  }

  if (parsed.username || parsed.password) {
    throw new Error(
      "OPENAI_BASE_URL must not contain embedded credentials."
    );
  }

  if (parsed.search || parsed.hash) {
    throw new Error(
      "OPENAI_BASE_URL must not contain query parameters or fragments."
    );
  }

  return value.replace(/\/+$/, "");
}

/**
 * Creates a validated OpenAI configuration object.
 *
 * This function does not load .env files.
 * Pass an environment object directly for deterministic testing.
 *
 * @param {NodeJS.ProcessEnv|Record<string, string|undefined>} env
 * @returns {Readonly<object>}
 */
export function createOpenAIConfig(env = process.env) {
  const enabled = parseEnabled(env.OPENAI_ENABLED);

  const apiKey = String(env.OPENAI_API_KEY ?? "").trim();
  const model = String(env.OPENAI_MODEL ?? "").trim();

  const baseURL = validateBaseURL(
    String(env.OPENAI_BASE_URL ?? DEFAULTS.baseURL).trim()
  );

  const config = {
    enabled,
    apiKey,
    model,
    baseURL,
    timeoutMs: parsePositiveInteger(
      env.OPENAI_TIMEOUT_MS,
      DEFAULTS.timeoutMs,
      "OPENAI_TIMEOUT_MS"
    ),
    maxRetries: parsePositiveInteger(
      env.OPENAI_MAX_RETRIES,
      DEFAULTS.maxRetries,
      "OPENAI_MAX_RETRIES"
    ),
    maxOutputTokens: parsePositiveInteger(
      env.OPENAI_MAX_OUTPUT_TOKENS,
      DEFAULTS.maxOutputTokens,
      "OPENAI_MAX_OUTPUT_TOKENS"
    )
  };

  if (enabled) {
    if (!config.apiKey) {
      throw new Error(
        "OPENAI_API_KEY is required when OPENAI_ENABLED=true."
      );
    }

    if (!config.model) {
      throw new Error(
        "OPENAI_MODEL is required when OPENAI_ENABLED=true."
      );
    }
  }

  return Object.freeze(config);
}

/**
 * Loads environment variables and returns OpenAI configuration.
 *
 * @returns {Readonly<object>}
 */
export function getOpenAIConfig() {
  loadEnvironment();
  return createOpenAIConfig(process.env);
}

export default {
  createOpenAIConfig,
  getOpenAIConfig
};
