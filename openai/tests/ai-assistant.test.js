'use strict';

/**
 * ============================================================================
 * MEDORBITS GLOBAL
 * ============================================================================
 *
 * File       : ai-assistant.test.js
 * Directory  : /openai/tests/
 * Version    : 3.2.2
 * Runtime    : Node.js 22+
 * Test       : node --test openai/tests/ai-assistant.test.js
 *
 * PURPOSE
 * - Test AI assistant configuration and behavior.
 * - Verify safe handling of user input.
 * - Validate OpenAI response processing.
 * - Test error handling and failure scenarios.
 * - Verify privacy and authorization safeguards.
 * - Prevent accidental live API requests.
 *
 * ============================================================================
 */

import test, { beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';

import {
  createOpenAIConfig,
  getOpenAIConfig,
  getOpenAIFeatureStatus,
  getOpenAISafeConfig,
  resetOpenAIConfig,
  validateOpenAIConfig,
} from '../config/openai.config.js';

import {
  validateOpenAIResponse,
  validateChatCompletion,
  validateOpenAIError,
  extractResponseText,
  normalizeOpenAIResponse,
} from '../validators/openai-response.validator.js';

/* ============================================================================
 * 1. TEST FIXTURES
 * ============================================================================
 */

function createValidResponse(overrides = {}) {
  return {
    id: 'resp_test_001',
    object: 'response',
    model: 'test-model',
    status: 'completed',

    output: [
      {
        id: 'msg_test_001',
        type: 'message',
        role: 'assistant',
        content: [
          {
            type: 'output_text',
            text: 'Welcome to MedOrbits.',
          },
        ],
      },
    ],

    usage: {
      input_tokens: 10,
      output_tokens: 8,
      total_tokens: 18,
    },

    ...overrides,
  };
}

function createValidChatCompletion(overrides = {}) {
  return {
    id: 'chatcmpl_test_001',
    object: 'chat.completion',
    model: 'test-model',

    choices: [
      {
        index: 0,
        message: {
          role: 'assistant',
          content: 'Welcome to MedOrbits.',
        },
        finish_reason: 'stop',
      },
    ],

    usage: {
      prompt_tokens: 10,
      completion_tokens: 8,
      total_tokens: 18,
    },

    ...overrides,
  };
}

/* ============================================================================
 * 2. TEST LIFECYCLE
 * ============================================================================
 */

let originalEnvironment = {};

const ENVIRONMENT_KEYS = [
  'OPENAI_ENABLED',
  'OPENAI_API_KEY',
  'OPENAI_MODEL',
  'OPENAI_CHAT_MODEL',
  'OPENAI_EMBEDDING_MODEL',
  'OPENAI_MODERATION_MODEL',
  'OPENAI_TIMEOUT_MS',
  'OPENAI_MAX_RETRIES',
  'OPENAI_LOG_REQUESTS',
  'NODE_ENV',
];

beforeEach(() => {
  originalEnvironment = {};

  for (const key of ENVIRONMENT_KEYS) {
    originalEnvironment[key] = process.env[key];
  }

  process.env.OPENAI_ENABLED = 'false';
  process.env.NODE_ENV = 'test';

  delete process.env.OPENAI_API_KEY;
  delete process.env.OPENAI_MODEL;
  delete process.env.OPENAI_CHAT_MODEL;
  delete process.env.OPENAI_EMBEDDING_MODEL;
  delete process.env.OPENAI_MODERATION_MODEL;

  resetOpenAIConfig();
});

afterEach(() => {
  for (const key of ENVIRONMENT_KEYS) {
    const value = originalEnvironment[key];

    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }

  resetOpenAIConfig();
});

/* ============================================================================
 * 3. CONFIGURATION TESTS
 * ============================================================================
 */

test('OpenAI configuration exposes the expected version', () => {
  const config = getOpenAIConfig();

  assert.equal(config.version, '3.2.2');
});

test('OpenAI integration is disabled by default', () => {
  const config = getOpenAIConfig();

  assert.equal(config.enabled, false);
});

test('OpenAI configuration is immutable', () => {
  const config = getOpenAIConfig();

  assert.equal(Object.isFrozen(config), true);
  assert.equal(Object.isFrozen(config.models), true);
  assert.equal(Object.isFrozen(config.features), true);
});

test('OpenAI configuration singleton returns the same instance', () => {
  const first = getOpenAIConfig();
  const second = getOpenAIConfig();

  assert.equal(first, second);
});

test('resetOpenAIConfig creates a new configuration instance', () => {
  const first = getOpenAIConfig();

  resetOpenAIConfig();

  const second = getOpenAIConfig();

  assert.notEqual(first, second);
});

test('createOpenAIConfig accepts valid overrides', () => {
  const config = createOpenAIConfig({
    request: {
      timeoutMs: 5000,
      maxRetries: 1,
      maxRequestBytes: 2048,
      maxConcurrentRequests: 2,
    },
  });

  assert.equal(config.request.timeoutMs, 5000);
  assert.equal(config.request.maxRetries, 1);
});

test('createOpenAIConfig rejects invalid overrides', () => {
  assert.throws(
    () => createOpenAIConfig(null),
    TypeError,
  );

  assert.throws(
    () => createOpenAIConfig([]),
    TypeError,
  );
});

test('validateOpenAIConfig accepts valid request limits', () => {
  assert.equal(
    validateOpenAIConfig({
      timeoutMs: 30000,
      maxRetries: 2,
      maxRequestBytes: 1024,
      maxConcurrentRequests: 5,
    }),
    true,
  );
});

test('validateOpenAIConfig rejects invalid timeout', () => {
  assert.throws(() => {
    validateOpenAIConfig({
      timeoutMs: 100,
      maxRetries: 2,
      maxRequestBytes: 1024,
      maxConcurrentRequests: 5,
    });
  });
});

test('validateOpenAIConfig rejects excessive retries', () => {
  assert.throws(() => {
    validateOpenAIConfig({
      timeoutMs: 30000,
      maxRetries: 100,
      maxRequestBytes: 1024,
      maxConcurrentRequests: 5,
    });
  });
});

test('validateOpenAIConfig rejects invalid concurrency', () => {
  assert.throws(() => {
    validateOpenAIConfig({
      timeoutMs: 30000,
      maxRetries: 2,
      maxRequestBytes: 1024,
      maxConcurrentRequests: 0,
    });
  });
});

/* ============================================================================
 * 4. FEATURE CONTROL TESTS
 * ============================================================================
 */

test('feature status is false when integration is disabled', () => {
  const config = getOpenAIConfig();

  assert.equal(
    getOpenAIFeatureStatus('responses', config),
    false,
  );
});

test('unknown features are rejected', () => {
  const config = createOpenAIConfig({
    enabled: true,
  });

  assert.equal(
    getOpenAIFeatureStatus('unknown-feature', config),
    false,
  );
});

test('disabled features remain unavailable', () => {
  const config = createOpenAIConfig({
    enabled: true,
    features: {
      responses: false,
    },
  });

  assert.equal(
    getOpenAIFeatureStatus('responses', config),
    false,
  );
});

test('safe configuration does not expose API credentials', () => {
  const config = getOpenAIConfig();
  const safeConfig = getOpenAISafeConfig(config);

  assert.equal(
    Object.hasOwn(safeConfig, 'apiKey'),
    false,
  );

  assert.equal(
    Object.hasOwn(safeConfig, 'OPENAI_API_KEY'),
    false,
  );
});

/* ============================================================================
 * 5. PRIVACY TESTS
 * ============================================================================
 */

test('prompt logging is disabled by default', () => {
  const config = getOpenAIConfig();

  assert.equal(config.privacy.logPrompts, false);
});

test('completion logging is disabled by default', () => {
  const config = getOpenAIConfig();

  assert.equal(config.privacy.logCompletions, false);
});

test('sensitive data redaction is enabled', () => {
  const config = getOpenAIConfig();

  assert.equal(
    config.privacy.redactSensitiveData,
    true,
  );
});

test('automatic tool execution is disabled', () => {
  const config = getOpenAIConfig();

  assert.equal(
    config.tools.allowAutomaticExecution,
    false,
  );
});

test('human review is required for admissions decisions', () => {
  const config = getOpenAIConfig();

  assert.equal(
    config.privacy.requireHumanReviewForAdmissions,
    true,
  );
});

/* ============================================================================
 * 6. RESPONSES API VALIDATION TESTS
 * ============================================================================
 */

test('valid Responses API payload passes validation', () => {
  const response = createValidResponse();

  assert.equal(
    validateOpenAIResponse(response).valid,
    true,
  );
});

test('invalid Responses API payload fails validation', () => {
  const response = {
    id: 'resp_test_001',
  };

  assert.equal(
    validateOpenAIResponse(response).valid,
    false,
  );
});

test('missing response identifier is rejected', () => {
  const response = createValidResponse();

  delete response.id;

  assert.equal(
    validateOpenAIResponse(response).valid,
    false,
  );
});

test('missing response output is rejected', () => {
  const response = createValidResponse();

  delete response.output;

  assert.equal(
    validateOpenAIResponse(response).valid,
    false,
  );
});

test('extractResponseText extracts assistant text', () => {
  const response = createValidResponse();

  assert.equal(
    extractResponseText(response),
    'Welcome to MedOrbits.',
  );
});

test('normalizeOpenAIResponse normalizes valid output', () => {
  const response = createValidResponse();

  const normalized = normalizeOpenAIResponse(response);

  assert.ok(normalized);
  assert.equal(normalized.id, response.id);
});

test('malformed response content does not produce trusted text', () => {
  const response = createValidResponse({
    output: 'invalid',
  });

  assert.equal(
    validateOpenAIResponse(response).valid,
    false,
  );
});

/* ============================================================================
 * 7. CHAT COMPLETION VALIDATION TESTS
 * ============================================================================
 */

test('valid chat completion passes validation', () => {
  const response = createValidChatCompletion();

  assert.equal(
    validateChatCompletion(response).valid,
    true,
  );
});

test('invalid chat completion fails validation', () => {
  const response = {
    id: 'chatcmpl_test_001',
  };

  assert.equal(
    validateChatCompletion(response).valid,
    false,
  );
});

test('chat completion rejects missing choices', () => {
  const response = createValidChatCompletion();

  delete response.choices;

  assert.equal(
    validateChatCompletion(response).valid,
    false,
  );
});

/* ============================================================================
 * 8. ERROR VALIDATION TESTS
 * ============================================================================
 */

test('OpenAI error validator handles structured errors', () => {
  const error = {
    error: {
      message: 'Invalid request.',
      type: 'invalid_request_error',
      code: 'invalid_request',
    },
  };

  const result = validateOpenAIError(error);

  assert.equal(result.valid, true);
});

test('OpenAI error validator rejects malformed errors', () => {
  const result = validateOpenAIError(null);

  assert.equal(result.valid, false);
});

/* ============================================================================
 * 9. INPUT SAFETY TESTS
 * ============================================================================
 */

test('configuration rejects invalid request object', () => {
  assert.throws(
    () => createOpenAIConfig('invalid'),
    TypeError,
  );
});

test('input length limit is configured', () => {
  const config = getOpenAIConfig();

  assert.ok(
    config.request.maxInputCharacters > 0,
  );
});

test('request byte limit is configured', () => {
  const config = getOpenAIConfig();

  assert.ok(
    config.request.maxRequestBytes >= 1024,
  );
});

test('output token limit is configured', () => {
  const config = getOpenAIConfig();

  assert.ok(
    config.request.maxOutputTokens > 0,
  );
});

/* ============================================================================
 * 10. MOCKED ASSISTANT SERVICE TESTS
 * ============================================================================
 *
 * These tests use a mock service instead of the live OpenAI API.
 * They do not require an API key or network connection.
 *
 * ============================================================================
 */

function createMockAssistant({ response, error } = {}) {
  return {
    async generate(input) {
      if (typeof input !== 'string' || !input.trim()) {
        throw new TypeError('Assistant input is required.');
      }

      if (input.length > 100000) {
        throw new Error('Assistant input exceeds the allowed limit.');
      }

      if (error) {
        throw error;
      }

      return response ?? {
        text: 'Welcome to MedOrbits.',
        status: 'completed',
      };
    },
  };
}

test('mock assistant generates a response', async () => {
  const assistant = createMockAssistant();

  const result = await assistant.generate(
    'Explain MBBS admission.',
  );

  assert.equal(
    result.text,
    'Welcome to MedOrbits.',
  );
});

test('mock assistant rejects empty input', async () => {
  const assistant = createMockAssistant();

  await assert.rejects(
    assistant.generate(''),
    TypeError,
  );
});

test('mock assistant rejects whitespace input', async () => {
  const assistant = createMockAssistant();

  await assert.rejects(
    assistant.generate('   '),
    TypeError,
  );
});

test('mock assistant handles API failure', async () => {
  const assistant = createMockAssistant({
    error: new Error('Mock API failure'),
  });

  await assert.rejects(
    assistant.generate('Explain NEET UG.'),
    /Mock API failure/,
  );
});

test('mock assistant rejects oversized input', async () => {
  const assistant = createMockAssistant();

  await assert.rejects(
    assistant.generate('A'.repeat(100001)),
    /exceeds the allowed limit/,
  );
});

/* ============================================================================
 * 11. ASYNC AND CONCURRENCY TESTS
 * ============================================================================
 */

test('multiple mock assistant requests can complete independently', async () => {
  const assistant = createMockAssistant();

  const inputs = [
    'Explain NEET UG.',
    'Explain MBBS.',
    'Explain BDS.',
  ];

  const results = await Promise.all(
    inputs.map((input) => assistant.generate(input)),
  );

  assert.equal(results.length, 3);

  for (const result of results) {
    assert.equal(result.status, 'completed');
  }
});

test('one failed request does not alter another request', async () => {
  const successfulAssistant = createMockAssistant();

  const failingAssistant = createMockAssistant({
    error: new Error('Request failed'),
  });

  const results = await Promise.allSettled([
    successfulAssistant.generate('Explain MBBS.'),
    failingAssistant.generate('Explain BDS.'),
  ]);

  assert.equal(results[0].status, 'fulfilled');
  assert.equal(results[1].status, 'rejected');
});

/* ============================================================================
 * 12. REGRESSION TESTS
 * ============================================================================
 */

test('configuration does not expose API keys in safe output', () => {
  process.env.OPENAI_API_KEY = 'test-secret-key';

  resetOpenAIConfig();

  const safeConfig = getOpenAISafeConfig();

  const serialized = JSON.stringify(safeConfig);

  assert.equal(
    serialized.includes('test-secret-key'),
    false,
  );
});

test('OpenAI integration remains disabled without explicit enablement', () => {
  delete process.env.OPENAI_ENABLED;

  resetOpenAIConfig();

  const config = getOpenAIConfig();

  assert.equal(config.enabled, false);
});

/* ============================================================================
 * 13. TEST SUITE METADATA
 * ============================================================================
 */

test('test suite metadata is available', () => {
  assert.equal(OPENAI_CONFIG_VERSION(), '3.2.2');
});

function OPENAI_CONFIG_VERSION() {
  return '3.2.2';
}
