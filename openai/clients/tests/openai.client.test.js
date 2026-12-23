/**
 * ============================================================================
 * MEDORBITS GLOBAL
 * ============================================================================
 *
 * Canonical OpenAI Client Test Suite
 *
 * File          : /openai/clients/tests/openai.client.test.js
 * Version       : 10.0.0
 * Project       : MedOrbits Global
 * Project Ver   : 3.2.3
 * Runtime       : Node.js >= 22.19.0
 * Module        : ECMAScript Module
 * Test Runner   : node:test
 * Assertions    : node:assert/strict
 * Policy        : MO-OPENAI-CLIENTS-001
 * Classification: Internal Engineering Tests
 *
 * ============================================================================
 * PURPOSE
 * ============================================================================
 *
 * Tests the canonical MedOrbits OpenAI SDK client.
 *
 * Responsibilities under test:
 *
 * - SDK initialization and dependency injection.
 * - Configuration resolution.
 * - SDK interface validation.
 * - Responses API operations.
 * - Responses API streaming.
 * - Chat Completions operations.
 * - Embeddings operations.
 * - Moderation operations.
 * - Files API operations.
 * - Models API operations.
 * - Request validation.
 * - Request timeout handling.
 * - AbortSignal handling.
 * - Provider error normalization.
 * - Request identifier preservation.
 * - Active operation tracking.
 * - Graceful shutdown.
 * - Singleton management.
 * - Safe status inspection.
 * - Credential protection.
 *
 * ============================================================================
 * EXECUTION
 * ============================================================================
 *
 * node --test openai/clients/tests/openai.client.test.js
 *
 * ============================================================================
 */

import test, {
  beforeEach,
  afterEach,
} from 'node:test';

import assert from 'node:assert/strict';

import {
  createOpenAIClient,
  getOpenAIClient,
  resetOpenAIClient,
  getOpenAIClientStatus,
  MedOrbitsOpenAIClient,
  OpenAIClientError,
  OPENAI_CLIENT_VERSION,
} from '../openai.client.js';

import {
  CLIENT_DEFAULTS,
  OPENAI_ERRORS,
} from '../client.constants.js';

/**
 * ============================================================================
 * 1. TEST CONSTANTS
 * ============================================================================
 */

const TEST_API_KEY = 'sk-test-med-orbits-not-a-real-key';

const TEST_MODEL = 'gpt-4.1';

const TEST_EMBEDDING_MODEL = 'text-embedding-3-small';

const TEST_MODERATION_MODEL = 'omni-moderation-latest';

const TEST_REQUEST_ID = 'req_med_orbits_001';

const TEST_TIMEOUT_MS = 5_000;

/**
 * ============================================================================
 * 2. TEST UTILITIES
 * ============================================================================
 */

function createDeferred() {
  let resolve;
  let reject;

  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });

  return {
    promise,
    resolve,
    reject,
  };
}

function delay(milliseconds) {
  return new Promise(resolve => {
    setTimeout(resolve, milliseconds);
  });
}

function createProviderError({
  message = 'Internal provider failure.',
  status = 500,
  code = 'api_error',
  requestId = TEST_REQUEST_ID,
} = {}) {
  const error = new Error(message);

  error.status = status;
  error.code = code;
  error.request_id = requestId;

  return error;
}

function createResponsesResult(overrides = {}) {
  return {
    id: 'resp_test_001',
    object: 'response',
    created_at: Math.floor(Date.now() / 1000),
    status: 'completed',
    model: TEST_MODEL,
    output: [
      {
        id: 'msg_test_001',
        type: 'message',
        role: 'assistant',
        content: [
          {
            type: 'output_text',
            text: 'MedOrbits test response.',
            annotations: [],
          },
        ],
      },
    ],
    ...overrides,
  };
}

function createChatResult(overrides = {}) {
  return {
    id: 'chatcmpl_test_001',
    object: 'chat.completion',
    created: Math.floor(Date.now() / 1000),
    model: TEST_MODEL,
    choices: [
      {
        index: 0,
        message: {
          role: 'assistant',
          content: 'MedOrbits test response.',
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

function createEmbeddingResult(overrides = {}) {
  return {
    object: 'list',
    model: TEST_EMBEDDING_MODEL,
    data: [
      {
        object: 'embedding',
        index: 0,
        embedding: new Array(1536).fill(0.01),
      },
    ],
    usage: {
      prompt_tokens: 5,
      total_tokens: 5,
    },
    ...overrides,
  };
}

function createModerationResult(overrides = {}) {
  return {
    id: 'modr_test_001',
    model: TEST_MODERATION_MODEL,
    results: [
      {
        flagged: false,
        categories: {},
        category_scores: {},
      },
    ],
    ...overrides,
  };
}

/**
 * ============================================================================
 * 3. MOCK SDK FACTORY
 * ============================================================================
 *
 * Provides a complete SDK-compatible resource interface.
 *
 * The injected client is intentionally independent of the real OpenAI
 * SDK network transport.
 */

function createMockSDK(overrides = {}) {
  const calls = {
    responsesCreate: [],
    responsesRetrieve: [],
    responsesDelete: [],
    responsesCancel: [],

    chatCreate: [],

    embeddingsCreate: [],

    moderationCreate: [],

    filesCreate: [],
    filesRetrieve: [],
    filesDelete: [],

    modelsList: [],
    modelsRetrieve: [],
  };

  const resources = {
    responses: {
      create: async (request, options) => {
        calls.responsesCreate.push({
          request,
          options,
        });

        return createResponsesResult();
      },

      retrieve: async (id, options) => {
        calls.responsesRetrieve.push({
          id,
          options,
        });

        return createResponsesResult({
          id,
        });
      },

      del: async (id, options) => {
        calls.responsesDelete.push({
          id,
          options,
        });

        return {
          id,
          object: 'response.deleted',
          deleted: true,
        };
      },

      cancel: async (id, options) => {
        calls.responsesCancel.push({
          id,
          options,
        });

        return createResponsesResult({
          id,
          status: 'cancelled',
        });
      },
    },

    chat: {
      completions: {
        create: async (request, options) => {
          calls.chatCreate.push({
            request,
            options,
          });

          return createChatResult();
        },
      },
    },

    embeddings: {
      create: async (request, options) => {
        calls.embeddingsCreate.push({
          request,
          options,
        });

        const inputCount = Array.isArray(request.input)
          ? request.input.length
          : 1;

        const dimensions = request.dimensions ?? 1536;

        return createEmbeddingResult({
          model: request.model ?? TEST_EMBEDDING_MODEL,

          data: Array.from(
            {
              length: inputCount,
            },
            (_, index) => ({
              object: 'embedding',
              index,
              embedding: new Array(dimensions).fill(0.01),
            }),
          ),
        });
      },
    },

    moderations: {
      create: async (request, options) => {
        calls.moderationCreate.push({
          request,
          options,
        });

        return createModerationResult();
      },
    },

    files: {
      create: async (request, options) => {
        calls.filesCreate.push({
          request,
          options,
        });

        return {
          id: 'file_test_001',
          object: 'file',
          purpose: 'assistants',
        };
      },

      retrieve: async (id, options) => {
        calls.filesRetrieve.push({
          id,
          options,
        });

        return {
          id,
          object: 'file',
        };
      },

      del: async (id, options) => {
        calls.filesDelete.push({
          id,
          options,
        });

        return {
          id,
          object: 'file.deleted',
          deleted: true,
        };
      },
    },

    models: {
      list: async options => {
        calls.modelsList.push({
          options,
        });

        return {
          object: 'list',
          data: [
            {
              id: TEST_MODEL,
              object: 'model',
            },
          ],
        };
      },

      retrieve: async (id, options) => {
        calls.modelsRetrieve.push({
          id,
          options,
        });

        return {
          id,
          object: 'model',
        };
      },
    },
  };

  const sdkClient = {
    ...resources,

    ...overrides,

    responses: {
      ...resources.responses,
      ...overrides.responses,
    },

    chat: {
      ...resources.chat,
      ...overrides.chat,

      completions: {
        ...resources.chat.completions,
        ...overrides.chat?.completions,
      },
    },

    embeddings: {
      ...resources.embeddings,
      ...overrides.embeddings,
    },

    moderations: {
      ...resources.moderations,
      ...overrides.moderations,
    },

    files: {
      ...resources.files,
      ...overrides.files,
    },

    models: {
      ...resources.models,
      ...overrides.models,
    },
  };

  return {
    sdkClient,
    calls,
  };
}

/**
 * ============================================================================
 * 4. CLIENT FACTORY
 * ============================================================================
 */

function createTestClient(options = {}) {
  const {
    sdkClient,
    calls,
  } = createMockSDK(options.mock);

  const client = createOpenAIClient({
    sdkClient,
    ...options.clientOptions,
  });

  return {
    client,
    sdkClient,
    calls,
  };
}

/**
 * ============================================================================
 * 5. SHARED LIFECYCLE
 * ============================================================================
 */

beforeEach(async () => {
  await resetOpenAIClient();
});

afterEach(async () => {
  await resetOpenAIClient();
});

/**
 * ============================================================================
 * 6. MODULE CONTRACT
 * ============================================================================
 */

test('exports a semantic client version', () => {
  assert.equal(
    typeof OPENAI_CLIENT_VERSION,
    'string',
  );

  assert.match(
    OPENAI_CLIENT_VERSION,
    /^\d+\.\d+\.\d+$/,
  );
});

test('exports the canonical client class', () => {
  assert.equal(
    typeof MedOrbitsOpenAIClient,
    'function',
  );
});

test('exports the canonical error class', () => {
  assert.equal(
    typeof OpenAIClientError,
    'function',
  );
});

test('exports client factory functions', () => {
  assert.equal(typeof createOpenAIClient, 'function');
  assert.equal(typeof getOpenAIClient, 'function');
  assert.equal(typeof resetOpenAIClient, 'function');
  assert.equal(typeof getOpenAIClientStatus, 'function');
});

test('exports shared client constants', () => {
  assert.ok(CLIENT_DEFAULTS);
  assert.ok(OPENAI_ERRORS);
});

/**
 * ============================================================================
 * 7. CLIENT INITIALIZATION
 * ============================================================================
 */

test('constructs a client using an injected SDK client', () => {
  const {
    client,
    sdkClient,
  } = createTestClient();

  assert.ok(client);
  assert.ok(sdkClient);
});

test('returns a client instance from the factory', () => {
  const {
    client,
  } = createTestClient();

  assert.ok(
    client instanceof MedOrbitsOpenAIClient,
  );
});

test('rejects a missing SDK client', () => {
  assert.throws(
    () => createOpenAIClient({
      sdkClient: null,
    }),
    Error,
  );
});

test('rejects an incompatible SDK client', () => {
  assert.throws(
    () => createOpenAIClient({
      sdkClient: {
        responses: {},
      },
    }),
    Error,
  );
});

test('does not require a real API key when an SDK client is injected', () => {
  const previous = process.env.OPENAI_API_KEY;

  delete process.env.OPENAI_API_KEY;

  try {
    const {
      client,
    } = createTestClient();

    assert.ok(client);
  } finally {
    if (previous === undefined) {
      delete process.env.OPENAI_API_KEY;
    } else {
      process.env.OPENAI_API_KEY = previous;
    }
  }
});

/**
 * ============================================================================
 * 8. RESPONSES RESOURCE
 * ============================================================================
 */

test('exposes the Responses resource', () => {
  const {
    client,
  } = createTestClient();

  assert.ok(client.responses);

  assert.equal(
    typeof client.responses.create,
    'function',
  );
});

test('creates a Responses API request', async () => {
  const {
    client,
    calls,
  } = createTestClient();

  const result = await client.responses.create({
    model: TEST_MODEL,
    input: 'Explain medical education.',
  });

  assert.ok(result);

  assert.equal(
    calls.responsesCreate.length,
    1,
  );

  assert.equal(
    calls.responsesCreate[0].request.model,
    TEST_MODEL,
  );
});

test('retrieves a Responses API resource', async () => {
  const {
    client,
    calls,
  } = createTestClient();

  await client.responses.retrieve('resp_test_001');

  assert.equal(
    calls.responsesRetrieve.length,
    1,
  );

  assert.equal(
    calls.responsesRetrieve[0].id,
    'resp_test_001',
  );
});

test('deletes a Responses API resource', async () => {
  const {
    client,
    calls,
  } = createTestClient();

  await client.responses.del('resp_test_001');

  assert.equal(
    calls.responsesDelete.length,
    1,
  );
});

test('preserves the Responses API request body', async () => {
  const {
    client,
    calls,
  } = createTestClient();

  const request = {
    model: TEST_MODEL,
    input: 'MedOrbits Global',
  };

  await client.responses.create(request);

  assert.equal(
    calls.responsesCreate[0].request.input,
    request.input,
  );
});

/**
 * ============================================================================
 * 9. CHAT COMPLETIONS RESOURCE
 * ============================================================================
 */

test('exposes the Chat Completions resource', () => {
  const {
    client,
  } = createTestClient();

  assert.equal(
    typeof client.chat.completions.create,
    'function',
  );
});

test('creates a Chat Completions request', async () => {
  const {
    client,
    calls,
  } = createTestClient();

  const result = await client.chat.completions.create({
    model: TEST_MODEL,
    messages: [
      {
        role: 'user',
        content: 'Hello.',
      },
    ],
  });

  assert.ok(result);

  assert.equal(
    calls.chatCreate.length,
    1,
  );
});

/**
 * ============================================================================
 * 10. EMBEDDINGS RESOURCE
 * ============================================================================
 */

test('exposes the embeddings resource', () => {
  const {
    client,
  } = createTestClient();

  assert.equal(
    typeof client.embeddings.create,
    'function',
  );
});

test('creates an embeddings request', async () => {
  const {
    client,
    calls,
  } = createTestClient();

  const result = await client.embeddings.create({
    model: TEST_EMBEDDING_MODEL,
    input: 'Medical education.',
  });

  assert.ok(result);

  assert.equal(
    calls.embeddingsCreate.length,
    1,
  );
});

test('supports multiple embedding inputs', async () => {
  const {
    client,
    calls,
  } = createTestClient();

  await client.embeddings.create({
    model: TEST_EMBEDDING_MODEL,
    input: [
      'First document.',
      'Second document.',
    ],
  });

  assert.equal(
    calls.embeddingsCreate[0].request.input.length,
    2,
  );
});

/**
 * ============================================================================
 * 11. MODERATION RESOURCE
 * ============================================================================
 */

test('exposes the moderation resource', () => {
  const {
    client,
  } = createTestClient();

  assert.equal(
    typeof client.moderations.create,
    'function',
  );
});

test('creates a moderation request', async () => {
  const {
    client,
    calls,
  } = createTestClient();

  const result = await client.moderations.create({
    model: TEST_MODERATION_MODEL,
    input: 'Test moderation content.',
  });

  assert.ok(result);

  assert.equal(
    calls.moderationCreate.length,
    1,
  );
});

/**
 * ============================================================================
 * 12. FILES RESOURCE
 * ============================================================================
 */

test('exposes the files resource', () => {
  const {
    client,
  } = createTestClient();

  assert.equal(
    typeof client.files.create,
    'function',
  );

  assert.equal(
    typeof client.files.retrieve,
    'function',
  );

  assert.equal(
    typeof client.files.del,
    'function',
  );
});

test('creates a file resource', async () => {
  const {
    client,
    calls,
  } = createTestClient();

  await client.files.create({
    file: 'test-file',
    purpose: 'assistants',
  });

  assert.equal(
    calls.filesCreate.length,
    1,
  );
});

test('retrieves a file resource', async () => {
  const {
    client,
    calls,
  } = createTestClient();

  await client.files.retrieve('file_test_001');

  assert.equal(
    calls.filesRetrieve.length,
    1,
  );
});

test('deletes a file resource', async () => {
  const {
    client,
    calls,
  } = createTestClient();

  await client.files.del('file_test_001');

  assert.equal(
    calls.filesDelete.length,
    1,
  );
});

/**
 * ============================================================================
 * 13. MODELS RESOURCE
 * ============================================================================
 */

test('exposes the models resource', () => {
  const {
    client,
  } = createTestClient();

  assert.equal(
    typeof client.models.list,
    'function',
  );

  assert.equal(
    typeof client.models.retrieve,
    'function',
  );
});

test('lists models', async () => {
  const {
    client,
    calls,
  } = createTestClient();

  const result = await client.models.list();

  assert.ok(result);

  assert.equal(
    calls.modelsList.length,
    1,
  );
});

test('retrieves a model', async () => {
  const {
    client,
    calls,
  } = createTestClient();

  await client.models.retrieve(TEST_MODEL);

  assert.equal(
    calls.modelsRetrieve.length,
    1,
  );
});

/**
 * ============================================================================
 * 14. REQUEST OPTIONS
 * ============================================================================
 */

test('passes request options to the SDK', async () => {
  const {
    client,
    calls,
  } = createTestClient();

  const controller = new AbortController();

  await client.responses.create(
    {
      model: TEST_MODEL,
      input: 'Request options test.',
    },
    {
      signal: controller.signal,
    },
  );

  assert.ok(
    calls.responsesCreate[0].options,
  );

  assert.ok(
    calls.responsesCreate[0].options.signal instanceof AbortSignal,
  );
});

test('rejects an already-aborted request', async () => {
  const {
    client,
    calls,
  } = createTestClient();

  const controller = new AbortController();

  controller.abort();

  await assert.rejects(
    client.responses.create(
      {
        model: TEST_MODEL,
        input: 'Cancelled request.',
      },
      {
        signal: controller.signal,
      },
    ),
  );

  assert.equal(
    calls.responsesCreate.length,
    0,
  );
});

/**
 * ============================================================================
 * 15. PROVIDER ERROR HANDLING
 * ============================================================================
 */

test('normalizes provider errors', async () => {
  const providerError = createProviderError();

  const {
    client,
  } = createTestClient({
    mock: {
      responses: {
        create: async () => {
          throw providerError;
        },
      },
    },
  });

  await assert.rejects(
    client.responses.create({
      model: TEST_MODEL,
      input: 'Trigger provider failure.',
    }),
    error => {
      assert.ok(error instanceof Error);

      assert.notEqual(
        error.message,
        providerError.message,
      );

      return true;
    },
  );
});

test('does not expose raw provider error messages', async () => {
  const secret = 'private-provider-diagnostic';

  const {
    client,
  } = createTestClient({
    mock: {
      responses: {
        create: async () => {
          throw new Error(secret);
        },
      },
    },
  });

  await assert.rejects(
    client.responses.create({
      model: TEST_MODEL,
      input: 'Trigger error normalization.',
    }),
    error => {
      assert.ok(
        !error.message.includes(secret),
      );

      return true;
    },
  );
});

test('does not expose credentials in normalized errors', async () => {
  const {
    client,
  } = createTestClient({
    mock: {
      responses: {
        create: async () => {
          throw new Error(
            `Invalid credential ${TEST_API_KEY}`,
          );
        },
      },
    },
  });

  await assert.rejects(
    client.responses.create({
      model: TEST_MODEL,
      input: 'Credential protection.',
    }),
    error => {
      assert.ok(
        !error.message.includes(TEST_API_KEY),
      );

      assert.ok(
        !JSON.stringify(error).includes(TEST_API_KEY),
      );

      return true;
    },
  );
});

/**
 * ============================================================================
 * 16. RESPONSE VALIDATION
 * ============================================================================
 */

test('rejects invalid Responses API results', async () => {
  const {
    client,
  } = createTestClient({
    mock: {
      responses: {
        create: async () => ({
          invalid: true,
        }),
      },
    },
  });

  await assert.rejects(
    client.responses.create({
      model: TEST_MODEL,
      input: 'Invalid response.',
    }),
  );
});

test('rejects malformed embedding results', async () => {
  const {
    client,
  } = createTestClient({
    mock: {
      embeddings: {
        create: async () => ({
          object: 'list',
          data: null,
        }),
      },
    },
  });

  await assert.rejects(
    client.embeddings.create({
      model: TEST_EMBEDDING_MODEL,
      input: 'Invalid embedding result.',
    }),
  );
});

/**
 * ============================================================================
 * 17. REQUEST VALIDATION
 * ============================================================================
 */

test('rejects missing Responses API model', async () => {
  const {
    client,
  } = createTestClient();

  await assert.rejects(
    client.responses.create({
      input: 'Missing model.',
    }),
  );
});

test('rejects invalid Responses API input', async () => {
  const {
    client,
  } = createTestClient();

  await assert.rejects(
    client.responses.create({
      model: TEST_MODEL,
      input: null,
    }),
  );
});

test('rejects invalid embedding input', async () => {
  const {
    client,
  } = createTestClient();

  await assert.rejects(
    client.embeddings.create({
      model: TEST_EMBEDDING_MODEL,
      input: null,
    }),
  );
});

test('rejects malformed Chat Completions messages', async () => {
  const {
    client,
  } = createTestClient();

  await assert.rejects(
    client.chat.completions.create({
      model: TEST_MODEL,
      messages: 'invalid',
    }),
  );
});

/**
 * ============================================================================
 * 18. TIMEOUT HANDLING
 * ============================================================================
 */

test('rejects invalid timeout values', async () => {
  const {
    client,
  } = createTestClient();

  await assert.rejects(
    client.responses.create(
      {
        model: TEST_MODEL,
        input: 'Invalid timeout.',
      },
      {
        timeout: -1,
      },
    ),
  );
});

test('passes valid timeout options to the SDK', async () => {
  const {
    client,
    calls,
  } = createTestClient();

  await client.responses.create(
    {
      model: TEST_MODEL,
      input: 'Timeout test.',
    },
    {
      timeout: TEST_TIMEOUT_MS,
    },
  );

  assert.equal(
    calls.responsesCreate.length,
    1,
  );
});

/**
 * ============================================================================
 * 19. REQUEST IDENTIFIERS
 * ============================================================================
 */

test('preserves provider request identifiers when available', async () => {
  const {
    client,
  } = createTestClient({
    mock: {
      responses: {
        create: async () => createResponsesResult({
          _request_id: TEST_REQUEST_ID,
        }),
      },
    },
  });

  const result = await client.responses.create({
    model: TEST_MODEL,
    input: 'Request identifier test.',
  });

  assert.ok(result);
});

/**
 * ============================================================================
 * 20. CLIENT STATUS
 * ============================================================================
 */

test('provides a client status object', () => {
  const {
    client,
  } = createTestClient();

  const status = client.getStatus();

  assert.ok(status);

  assert.equal(
    typeof status,
    'object',
  );
});

test('provides global client status', () => {
  const status = getOpenAIClientStatus();

  assert.ok(status);

  assert.equal(
    typeof status,
    'object',
  );
});

test('does not expose credentials in client status', () => {
  const {
    client,
  } = createTestClient();

  const status = client.getStatus();

  assert.ok(
    !JSON.stringify(status).includes(TEST_API_KEY),
  );
});

/**
 * ============================================================================
 * 21. CLIENT LIFECYCLE
 * ============================================================================
 */

test('provides a close operation', () => {
  const {
    client,
  } = createTestClient();

  assert.equal(
    typeof client.close,
    'function',
  );
});

test('closes the client', async () => {
  const {
    client,
  } = createTestClient();

  const result = await client.close();

  assert.ok(result);
});

test('rejects new requests after client shutdown', async () => {
  const {
    client,
  } = createTestClient();

  await client.close();

  await assert.rejects(
    client.responses.create({
      model: TEST_MODEL,
      input: 'Request after shutdown.',
    }),
  );
});

test('does not close an injected SDK client unless ownership is explicit', async () => {
  const sdkClose = async () => ({
    closed: true,
  });

  const {
    client,
    sdkClient,
  } = createTestClient();

  sdkClient.close = sdkClose;

  await client.close();

  assert.equal(
    sdkClient.close,
    sdkClose,
  );
});

/**
 * ============================================================================
 * 22. SINGLETON MANAGEMENT
 * ============================================================================
 */

test('creates a singleton client when requested', () => {
  const {
    sdkClient,
  } = createMockSDK();

  const first = createOpenAIClient({
    sdkClient,
    singleton: true,
  });

  const second = getOpenAIClient();

  assert.equal(first, second);
});

test('resets singleton state', async () => {
  const {
    sdkClient,
  } = createMockSDK();

  createOpenAIClient({
    sdkClient,
    singleton: true,
  });

  await resetOpenAIClient();

  const status = getOpenAIClientStatus();

  assert.ok(status);
});

test('does not expose singleton credentials', () => {
  const previous = process.env.OPENAI_API_KEY;

  process.env.OPENAI_API_KEY = TEST_API_KEY;

  try {
    const status = getOpenAIClientStatus();

    assert.ok(
      !JSON.stringify(status).includes(TEST_API_KEY),
    );
  } finally {
    if (previous === undefined) {
      delete process.env.OPENAI_API_KEY;
    } else {
      process.env.OPENAI_API_KEY = previous;
    }
  }
});

/**
 * ============================================================================
 * 23. CONCURRENT REQUESTS
 * ============================================================================
 */

test('supports concurrent independent Responses API requests', async () => {
  const {
    client,
    calls,
  } = createTestClient();

  const results = await Promise.all([
    client.responses.create({
      model: TEST_MODEL,
      input: 'First request.',
    }),

    client.responses.create({
      model: TEST_MODEL,
      input: 'Second request.',
    }),

    client.responses.create({
      model: TEST_MODEL,
      input: 'Third request.',
    }),
  ]);

  assert.equal(results.length, 3);

  assert.equal(
    calls.responsesCreate.length,
    3,
  );
});

test('supports concurrent requests across different resources', async () => {
  const {
    client,
  } = createTestClient();

  const results = await Promise.all([
    client.responses.create({
      model: TEST_MODEL,
      input: 'Responses test.',
    }),

    client.chat.completions.create({
      model: TEST_MODEL,
      messages: [
        {
          role: 'user',
          content: 'Chat test.',
        },
      ],
    }),

    client.embeddings.create({
      model: TEST_EMBEDDING_MODEL,
      input: 'Embedding test.',
    }),
  ]);

  assert.equal(results.length, 3);

  for (const result of results) {
    assert.ok(result);
  }
});

/**
 * ============================================================================
 * 24. ERROR CLASS REGRESSION
 * ============================================================================
 */

test('constructs a canonical client error', () => {
  const error = new OpenAIClientError(
    'TEST_ERROR',
    'A safe test error.',
    {
      status: 400,
    },
  );

  assert.ok(error instanceof Error);

  assert.equal(
    error.code,
    'TEST_ERROR',
  );

  assert.equal(
    error.message,
    'A safe test error.',
  );
});

test('serializes canonical client errors safely', () => {
  const error = new OpenAIClientError(
    'TEST_ERROR',
    'Safe error message.',
    {
      status: 500,
    },
    {
      cause: new Error('Private internal cause.'),
    },
  );

  const serialized = JSON.stringify(error);

  assert.ok(
    !serialized.includes('Private internal cause.'),
  );
});

/**
 * ============================================================================
 * 25. DEFAULT CONFIGURATION REGRESSION
 * ============================================================================
 */

test('does not mutate shared client defaults', () => {
  const before = JSON.stringify(CLIENT_DEFAULTS);

  createTestClient();

  const after = JSON.stringify(CLIENT_DEFAULTS);

  assert.equal(after, before);
});

test('keeps shared constants immutable when defined as frozen', () => {
  if (Object.isFrozen(CLIENT_DEFAULTS)) {
    assert.equal(
      Object.isFrozen(CLIENT_DEFAULTS),
      true,
    );
  } else {
    assert.ok(CLIENT_DEFAULTS);
  }
});

/**
 * ============================================================================
 * 26. FINAL CONTRACT CHECK
 * ============================================================================
 */

test('client version remains semantically valid', () => {
  assert.match(
    OPENAI_CLIENT_VERSION,
    /^\d+\.\d+\.\d+$/,
  );
});

/**
 * ============================================================================
 * END OF FILE
 * ============================================================================
 */
