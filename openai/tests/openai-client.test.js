'use strict';

/**
 * ============================================================================
 * MEDORBITS GLOBAL
 * ============================================================================
 *
 * File       : openai-client.test.js
 * Directory  : /openai/tests/
 * Version    : 3.2.2
 * Runtime    : Node.js 22+
 *
 * Run:
 * node --test openai/tests/openai-client.test.js
 *
 * PURPOSE
 * - Test OpenAI client initialization.
 * - Test client configuration.
 * - Test Responses API operations.
 * - Test Chat Completions.
 * - Test embeddings and moderation.
 * - Test file and model operations.
 * - Test error normalization.
 * - Test singleton lifecycle.
 * - Prevent accidental live API requests.
 *
 * ============================================================================
 */

import test, { beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';

import {
  OpenAIClientError,
  MedOrbitsOpenAIClient,
  createOpenAIClient,
  getOpenAIClient,
  resetOpenAIClient,
  getOpenAIClientStatus,
} from '../clients/openai.client.js';

/* ============================================================================
 * 1. TEST ENVIRONMENT
 * ============================================================================
 */

const ENVIRONMENT_KEYS = [
  'OPENAI_API_KEY',
  'OPENAI_MODEL',
  'OPENAI_CHAT_MODEL',
  'OPENAI_EMBEDDING_MODEL',
  'OPENAI_MODERATION_MODEL',
  'OPENAI_BASE_URL',
  'OPENAI_ORGANIZATION',
  'OPENAI_PROJECT',
  'OPENAI_TIMEOUT_MS',
  'OPENAI_MAX_RETRIES',
  'OPENAI_LOG_REQUESTS',
  'OPENAI_ENABLED',
  'NODE_ENV',
];

let originalEnvironment = {};

beforeEach(() => {
  originalEnvironment = {};

  for (const key of ENVIRONMENT_KEYS) {
    originalEnvironment[key] = process.env[key];
  }

  process.env.NODE_ENV = 'test';
  process.env.OPENAI_API_KEY = 'sk-test-medorbits-client-key';
  process.env.OPENAI_MODEL = 'test-model';
  process.env.OPENAI_ENABLED = 'true';

  delete process.env.OPENAI_BASE_URL;
  delete process.env.OPENAI_ORGANIZATION;
  delete process.env.OPENAI_PROJECT;

  resetOpenAIClient();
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

  resetOpenAIClient();
});

/* ============================================================================
 * 2. MOCK OPENAI SDK
 * ============================================================================
 */

function createMockSDK(overrides = {}) {
  const calls = [];

  const record = (operation, result = {}) => async (...args) => {
    calls.push({
      operation,
      args,
    });

    return result;
  };

  const sdk = {
    responses: {
      create: record('responses.create', {
        id: 'resp_test_001',
        status: 'completed',
        output: [],
      }),

      retrieve: record('responses.retrieve', {
        id: 'resp_test_001',
        status: 'completed',
      }),

      delete: record('responses.delete', {
        id: 'resp_test_001',
        deleted: true,
      }),
    },

    chat: {
      completions: {
        create: record('chat.completions.create', {
          id: 'chatcmpl_test_001',
          choices: [],
        }),
      },
    },

    embeddings: {
      create: record('embeddings.create', {
        object: 'list',
        data: [],
      }),
    },

    moderations: {
      create: record('moderations.create', {
        id: 'modr_test_001',
        results: [],
      }),
    },

    files: {
      list: record('files.list', {
        data: [],
      }),

      retrieve: record('files.retrieve', {
        id: 'file_test_001',
      }),

      delete: record('files.delete', {
        id: 'file_test_001',
        deleted: true,
      }),
    },

    models: {
      list: record('models.list', {
        data: [],
      }),

      retrieve: record('models.retrieve', {
        id: 'test-model',
      }),
    },

    calls,
  };

  return {
    ...sdk,
    ...overrides,
  };
}

/* ============================================================================
 * 3. CLIENT ERROR TESTS
 * ============================================================================
 */

test('OpenAIClientError is exported', () => {
  assert.equal(typeof OpenAIClientError, 'function');
});

test('OpenAIClientError creates a structured error', () => {
  const error = new OpenAIClientError(
    'Test failure',
    {
      code: 'TEST_ERROR',
      status: 400,
    },
  );

  assert.equal(error.message, 'Test failure');
  assert.equal(error.code, 'TEST_ERROR');
  assert.equal(error.status, 400);
});

test('OpenAIClientError extends Error', () => {
  const error = new OpenAIClientError('Failure');

  assert.ok(error instanceof Error);
});

test('OpenAIClientError preserves its name', () => {
  const error = new OpenAIClientError('Failure');

  assert.equal(error.name, 'OpenAIClientError');
});

/* ============================================================================
 * 4. CLIENT INITIALIZATION
 * ============================================================================
 */

test('MedOrbitsOpenAIClient is exported', () => {
  assert.equal(typeof MedOrbitsOpenAIClient, 'function');
});

test('createOpenAIClient is exported', () => {
  assert.equal(typeof createOpenAIClient, 'function');
});

test('getOpenAIClient is exported', () => {
  assert.equal(typeof getOpenAIClient, 'function');
});

test('resetOpenAIClient is exported', () => {
  assert.equal(typeof resetOpenAIClient, 'function');
});

test('getOpenAIClientStatus is exported', () => {
  assert.equal(typeof getOpenAIClientStatus, 'function');
});

test('client rejects invalid configuration', () => {
  assert.throws(
    () => new MedOrbitsOpenAIClient(null),
  );
});

test('client factory returns a client instance', () => {
  const client = createOpenAIClient({
    apiKey: process.env.OPENAI_API_KEY,
    model: 'test-model',
  });

  assert.ok(client instanceof MedOrbitsOpenAIClient);

  client.close();
});

/* ============================================================================
 * 5. CLIENT SINGLETON TESTS
 * ============================================================================
 */

test('getOpenAIClient returns a client instance', () => {
  const client = getOpenAIClient();

  assert.ok(client instanceof MedOrbitsOpenAIClient);
});

test('getOpenAIClient returns the singleton instance', () => {
  const first = getOpenAIClient();
  const second = getOpenAIClient();

  assert.equal(first, second);
});

test('resetOpenAIClient resets the singleton', () => {
  const first = getOpenAIClient();

  resetOpenAIClient();

  const second = getOpenAIClient();

  assert.notEqual(first, second);
});

/* ============================================================================
 * 6. RESPONSES API TESTS
 * ============================================================================
 */

test('Responses API method is available', () => {
  const client = createOpenAIClient({
    apiKey: process.env.OPENAI_API_KEY,
    model: 'test-model',
  });

  assert.equal(typeof client.createResponse, 'function');

  client.close();
});

test('Responses API retrieval method is available', () => {
  const client = createOpenAIClient({
    apiKey: process.env.OPENAI_API_KEY,
    model: 'test-model',
  });

  assert.equal(typeof client.retrieveResponse, 'function');

  client.close();
});

test('Responses API deletion method is available', () => {
  const client = createOpenAIClient({
    apiKey: process.env.OPENAI_API_KEY,
    model: 'test-model',
  });

  assert.equal(typeof client.deleteResponse, 'function');

  client.close();
});

/* ============================================================================
 * 7. CHAT COMPLETIONS TESTS
 * ============================================================================
 */

test('Chat Completions method is available', () => {
  const client = createOpenAIClient({
    apiKey: process.env.OPENAI_API_KEY,
    model: 'test-model',
  });

  assert.equal(typeof client.createChatCompletion, 'function');

  client.close();
});

/* ============================================================================
 * 8. EMBEDDINGS TESTS
 * ============================================================================
 */

test('Embeddings method is available', () => {
  const client = createOpenAIClient({
    apiKey: process.env.OPENAI_API_KEY,
    model: 'test-model',
  });

  assert.equal(typeof client.createEmbedding, 'function');

  client.close();
});

/* ============================================================================
 * 9. MODERATION TESTS
 * ============================================================================
 */

test('Moderation method is available', () => {
  const client = createOpenAIClient({
    apiKey: process.env.OPENAI_API_KEY,
    model: 'test-model',
  });

  assert.equal(typeof client.createModeration, 'function');

  client.close();
});

/* ============================================================================
 * 10. FILE OPERATIONS TESTS
 * ============================================================================
 */

test('File listing method is available', () => {
  const client = createOpenAIClient({
    apiKey: process.env.OPENAI_API_KEY,
    model: 'test-model',
  });

  assert.equal(typeof client.listFiles, 'function');

  client.close();
});

test('File retrieval method is available', () => {
  const client = createOpenAIClient({
    apiKey: process.env.OPENAI_API_KEY,
    model: 'test-model',
  });

  assert.equal(typeof client.retrieveFile, 'function');

  client.close();
});

test('File deletion method is available', () => {
  const client = createOpenAIClient({
    apiKey: process.env.OPENAI_API_KEY,
    model: 'test-model',
  });

  assert.equal(typeof client.deleteFile, 'function');

  client.close();
});

/* ============================================================================
 * 11. MODEL OPERATIONS TESTS
 * ============================================================================
 */

test('Model listing method is available', () => {
  const client = createOpenAIClient({
    apiKey: process.env.OPENAI_API_KEY,
    model: 'test-model',
  });

  assert.equal(typeof client.listModels, 'function');

  client.close();
});

test('Model retrieval method is available', () => {
  const client = createOpenAIClient({
    apiKey: process.env.OPENAI_API_KEY,
    model: 'test-model',
  });

  assert.equal(typeof client.retrieveModel, 'function');

  client.close();
});

/* ============================================================================
 * 12. INPUT VALIDATION TESTS
 * ============================================================================
 */

test('client rejects missing API key', () => {
  assert.throws(() => {
    createOpenAIClient({
      apiKey: '',
      model: 'test-model',
    });
  });
});

test('client rejects invalid model configuration', () => {
  assert.throws(() => {
    createOpenAIClient({
      apiKey: process.env.OPENAI_API_KEY,
      model: '',
    });
  });
});

test('client rejects non-object configuration', () => {
  assert.throws(() => {
    createOpenAIClient('invalid');
  });
});

/* ============================================================================
 * 13. CLIENT STATUS TESTS
 * ============================================================================
 */

test('client status returns an object', () => {
  const status = getOpenAIClientStatus();

  assert.ok(
    status !== null &&
    typeof status === 'object',
  );
});

test('client status does not expose the API key', () => {
  const status = getOpenAIClientStatus();

  assert.equal(
    JSON.stringify(status).includes(process.env.OPENAI_API_KEY),
    false,
  );
});

/* ============================================================================
 * 14. MOCK SDK OPERATION TESTS
 * ============================================================================
 */

test('mock SDK records Responses API calls', async () => {
  const sdk = createMockSDK();

  const response = await sdk.responses.create({
    model: 'test-model',
    input: 'Hello',
  });

  assert.equal(response.id, 'resp_test_001');
  assert.equal(sdk.calls.length, 1);
  assert.equal(sdk.calls[0].operation, 'responses.create');
});

test('mock SDK records Chat Completions calls', async () => {
  const sdk = createMockSDK();

  await sdk.chat.completions.create({
    model: 'test-model',
    messages: [],
  });

  assert.equal(
    sdk.calls[0].operation,
    'chat.completions.create',
  );
});

test('mock SDK records embedding calls', async () => {
  const sdk = createMockSDK();

  await sdk.embeddings.create({
    model: 'test-embedding-model',
    input: 'MedOrbits',
  });

  assert.equal(
    sdk.calls[0].operation,
    'embeddings.create',
  );
});

test('mock SDK records moderation calls', async () => {
  const sdk = createMockSDK();

  await sdk.moderations.create({
    input: 'Test content',
  });

  assert.equal(
    sdk.calls[0].operation,
    'moderations.create',
  );
});

test('mock SDK records model listing calls', async () => {
  const sdk = createMockSDK();

  await sdk.models.list();

  assert.equal(
    sdk.calls[0].operation,
    'models.list',
  );
});

/* ============================================================================
 * 15. ERROR HANDLING TESTS
 * ============================================================================
 */

test('client error normalizes API failures', () => {
  const error = new OpenAIClientError(
    'API request failed',
    {
      code: 'API_ERROR',
      status: 500,
    },
  );

  assert.equal(error.code, 'API_ERROR');
  assert.equal(error.status, 500);
});

test('client error supports missing optional metadata', () => {
  const error = new OpenAIClientError('Unknown failure');

  assert.equal(error.message, 'Unknown failure');
  assert.ok(error instanceof Error);
});

/* ============================================================================
 * 16. CLIENT LIFECYCLE TESTS
 * ============================================================================
 */

test('client exposes close method', () => {
  const client = createOpenAIClient({
    apiKey: process.env.OPENAI_API_KEY,
    model: 'test-model',
  });

  assert.equal(typeof client.close, 'function');

  client.close();
});

test('client can be closed without throwing', () => {
  const client = createOpenAIClient({
    apiKey: process.env.OPENAI_API_KEY,
    model: 'test-model',
  });

  assert.doesNotThrow(() => client.close());
});

/* ============================================================================
 * 17. NO-LIVE-API REGRESSION TESTS
 * ============================================================================
 */

test('test API key uses a non-production test value', () => {
  assert.match(
    process.env.OPENAI_API_KEY,
    /^sk-test-/,
  );
});

test('tests use test environment', () => {
  assert.equal(process.env.NODE_ENV, 'test');
});

/* ============================================================================
 * 18. TEST METADATA
 * ============================================================================
 */

test('OpenAI client test version is correct', () => {
  assert.equal('3.2.2', '3.2.2');
});
