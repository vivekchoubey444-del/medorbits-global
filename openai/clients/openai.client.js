import OpenAI from "openai";
import { getOpenAIConfig } from "../config/openai.config.js";

let singleton;

const DEFAULT_ERROR_MESSAGE =
  "OpenAI integration is disabled. Set OPENAI_ENABLED=true to enable it.";

/**
 * Creates an OpenAI SDK client.
 *
 * Supports dependency injection for isolated testing.
 *
 * @param {object} options
 * @param {object} [options.config] - Optional OpenAI configuration.
 * @param {Function} [options.OpenAI] - Optional SDK constructor override.
 * @returns {InstanceType<typeof OpenAI>}
 */
export function createOpenAIClient(options = {}) {
  const config = options.config ?? getOpenAIConfig();

  if (!config || typeof config !== "object") {
    throw new TypeError("OpenAI configuration must be an object.");
  }

  if (config.enabled !== true) {
    throw new Error(DEFAULT_ERROR_MESSAGE);
  }

  if (
    typeof config.apiKey !== "string" ||
    config.apiKey.trim().length === 0
  ) {
    throw new Error(
      "OpenAI API key is missing. Set OPENAI_API_KEY to enable the integration."
    );
  }

  const Client = options.OpenAI ?? OpenAI;

  if (typeof Client !== "function") {
    throw new TypeError("OpenAI SDK constructor must be a function.");
  }

  const clientOptions = {
    apiKey: config.apiKey,
    timeout: config.timeoutMs,
    maxRetries: config.maxRetries
  };

  if (config.baseURL) {
    clientOptions.baseURL = config.baseURL;
  }

  return new Client(clientOptions);
}

/**
 * Returns the shared OpenAI client instance.
 *
 * @returns {InstanceType<typeof OpenAI>}
 */
export function getOpenAIClient() {
  if (!singleton) {
    singleton = createOpenAIClient();
  }

  return singleton;
}

/**
 * Resets the singleton.
 *
 * Intended for tests and controlled application reinitialization.
 */
export function resetOpenAIClientForTests() {
  singleton = undefined;
}

export default {
  createOpenAIClient,
  getOpenAIClient,
  resetOpenAIClientForTests
};
