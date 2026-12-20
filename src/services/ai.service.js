'use strict';

/**
 * MedOrbits Global - AI Service
 * File: src/services/ai.service.js
 *
 * Purpose:
 *   Centralized AI provider integration with explicit provider registration.
 *
 * Security:
 *   - AI is disabled by default.
 *   - No provider is trusted automatically.
 *   - No API keys or credentials are exposed.
 *   - Provider registration requires an explicit implementation.
 *   - Request timeouts are enforced.
 *   - Provider failures are handled without exposing internal details.
 *
 * Provider interface:
 *   generateText({ prompt, signal, ...options })
 *   healthCheck() // Optional asynchronous health check
 */

const DEFAULT_TIMEOUT_MS = 30_000;
const MAX_TIMEOUT_MS = 120_000;
const MAX_PROMPT_LENGTH = 100_000;

let activeProvider = null;
let providerName = null;

/**
 * Resolve and validate the configured request timeout.
 */
function getTimeoutMs() {
  const raw = process.env.AI_REQUEST_TIMEOUT_MS;

  if (raw === undefined || raw.trim() === '') {
    return DEFAULT_TIMEOUT_MS;
  }

  if (!/^\d+$/.test(raw)) {
    return DEFAULT_TIMEOUT_MS;
  }

  const value = Number(raw);

  if (
    !Number.isSafeInteger(value) ||
    value < 1_000 ||
    value > MAX_TIMEOUT_MS
  ) {
    return DEFAULT_TIMEOUT_MS;
  }

  return value;
}

/**
 * Validate provider implementation.
 */
function validateProvider(provider) {
  if (
    !provider ||
    typeof provider !== 'object' ||
    typeof provider.generateText !== 'function'
  ) {
    throw new TypeError(
      'AI provider must implement generateText().'
    );
  }

  if (
    provider.healthCheck !== undefined &&
    typeof provider.healthCheck !== 'function'
  ) {
    throw new TypeError(
      'AI provider healthCheck must be a function.'
    );
  }
}

/**
 * Register an explicitly approved AI provider.
 *
 * The provider implementation must be supplied by the application.
 * This service never selects or trusts a provider automatically.
 */
export function configureAIProvider(provider, options = {}) {
  validateProvider(provider);

  const name = options.name ?? 'custom-provider';

  if (
    typeof name !== 'string' ||
    name.trim().length === 0 ||
    name.length > 100
  ) {
    throw new TypeError('Invalid AI provider name.');
  }

  activeProvider = provider;
  providerName = name.trim();

  return {
    configured: true,
    provider: providerName,
  };
}

/**
 * Disable the currently registered provider.
 */
export function disableAIProvider() {
  activeProvider = null;
  providerName = null;

  return {
    configured: false,
    available: false,
  };
}

/**
 * Validate text-generation input.
 */
function normalizeInput(input) {
  const options =
    typeof input === 'string'
      ? { prompt: input }
      : input;

  if (
    !options ||
    typeof options !== 'object' ||
    Array.isArray(options)
  ) {
    throw new TypeError(
      'AI input must be a prompt string or an options object.'
    );
  }

  const { prompt } = options;

  if (typeof prompt !== 'string' || prompt.trim().length === 0) {
    throw new TypeError('A non-empty prompt is required.');
  }

  if (prompt.length > MAX_PROMPT_LENGTH) {
    throw new RangeError(
      `Prompt exceeds the maximum length of ${MAX_PROMPT_LENGTH} characters.`
    );
  }

  return {
    ...options,
    prompt,
  };
}

/**
 * Generate text through the explicitly registered provider.
 */
export async function generateText(input) {
  if (!activeProvider) {
    throw new Error(
      'AI service is not configured. Register an approved provider first.'
    );
  }

  const options = normalizeInput(input);
  const timeoutMs = getTimeoutMs();
  const controller = new AbortController();

  let timeout;

  try {
    timeout = setTimeout(() => {
      controller.abort();
    }, timeoutMs);

    const result = await activeProvider.generateText({
      ...options,
      signal: controller.signal,
    });

    if (controller.signal.aborted) {
      throw new Error('AI request timed out.');
    }

    if (typeof result !== 'string') {
      throw new TypeError(
        'AI provider returned an invalid response.'
      );
    }

    return result;
  } catch (error) {
    if (controller.signal.aborted) {
      throw new Error('AI request timed out.');
    }

    if (
      error instanceof TypeError ||
      error instanceof RangeError
    ) {
      throw error;
    }

    throw new Error('AI provider request failed.');
  } finally {
    if (timeout !== undefined) {
      clearTimeout(timeout);
    }
  }
}

/**
 * Check AI service availability without exposing credentials.
 */
export async function healthCheck() {
  if (!activeProvider) {
    return {
      configured: false,
      available: false,
      provider: null,
      status: 'disabled',
    };
  }

  if (typeof activeProvider.healthCheck !== 'function') {
    return {
      configured: true,
      available: false,
      provider: providerName,
      status: 'health-check-not-supported',
    };
  }

  try {
    const result = await activeProvider.healthCheck();

    const available =
      result === true ||
      (
        result !== null &&
        typeof result === 'object' &&
        result.available === true
      );

    return {
      configured: true,
      available,
      provider: providerName,
      status: available ? 'healthy' : 'unavailable',
    };
  } catch {
    return {
      configured: true,
      available: false,
      provider: providerName,
      status: 'health-check-failed',
    };
  }
}

export default Object.freeze({
  configureAIProvider,
  disableAIProvider,
  generateText,
  healthCheck,
});
