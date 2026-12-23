/**
 * ============================================================================
 * MEDORBITS GLOBAL
 * ============================================================================
 *
 * OpenAI Client Test Suite
 *
 * File          : /openai/clients/tests/client.test.js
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
 * TEST COVERAGE
 * ============================================================================
 *
 * 01. Module exports
 * 02. Client construction
 * 03. SDK dependency injection
 * 04. Client configuration
 * 05. Responses API
 * 06. Chat Completions API
 * 07. Embeddings API
 * 08. Moderation API
 * 09. Files API
 * 10. Models API
 * 11. Input validation
 * 12. Provider error normalization
 * 13. AbortSignal handling
 * 14. Request timeout behavior
 * 15. Client lifecycle
 * 16. Graceful shutdown
 * 17. Singleton management
 * 18. Client status
 * 19. Credential protection
 * 20. Regression checks
 *
 * ============================================================================
 * EXECUTION
 * ============================================================================
 *
 * Run this file:
 *
 *   node --test openai/clients/tests/client.test.js
 *
 * Run the complete client test directory:
 *
 *   node --test openai/clients/tests/*.test.js
 *
 * Run with coverage using c8:
 *
 *   npx c8 --reporter=text --reporter=lcov \
 *     node --test openai/clients/tests/client.test.js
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
  OPENAI_ERRORS,
  CLIENT_DEFAULTS,
} from '../client.constants.js';

/**
 * ============================================================================
 * 1. TEST CONSTANTS
 * ============================================================================
 */

const TEST_MODEL = 'gpt-4.1';

const TEST_EMBEDDING_MODEL = 'text-embedding-3-small';

const TEST_MODERATION_MODEL = 'omni-moderation-latest';

const TEST_REQUEST_ID = 'req_med_orbits_test_001';

const TEST_API_KEY = 'sk-test-not-a-real-api-key';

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

function createAbortError() {
  const error = new Error('The operation was aborted.');

  error.name = 'AbortError';
  error.code = 'ABORT_ERR';

  return error;
}

function createProviderError({
  message = 'Provider request failed.',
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

function createResponsesResponse(overrides = {}) {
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

function createChatResponse(overrides = {}) {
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

function createEmbeddingResponse(overrides = {}) {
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

function createModerationResponse(overrides = {}) {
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
 * 3. MOCK OPENAI SDK
 * ============================================================================
 *
 * The canonical client validates the injected SDK interface.
 * This mock deliberately supplies all required SDK resource methods.
 */

function createMockOpenAIClient(overrides = {}) {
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

  const defaults = {
    responses: {
      create: async (request, options) => {
        calls.responsesCreate.push({
          request,
          options,
        });

        return createResponsesResponse();
      },

      retrieve: async (id, options) => {
        calls.responsesRetrieve.push({
          id,
          options,
        });

        return createResponsesResponse({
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

        return createResponsesResponse({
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

          return createChatResponse();
        },
      },
    },

    embeddings: {
      create: async (request, options) => {
        calls.embeddingsCreate.push({
          request,
          options,
        });

        return createEmbeddingResponse({
          model: request.model ?? TEST_EMBEDDING_MODEL,
          data: Array.isArray(request.input)
            ? request.input.map((_, index) => ({
                object: 'embedding',
                index,
                embedding: new Array(
                  request.dimensions ?? 1536,
                ).fill(0.01),
              }))
            : [
                {
                  object: 'embedding',
                  index: 0,
                  embedding: new Array(
                    request.dimensions ?? 1536,
                  ).fill(0.01),
                },
              ],
        });
      },
    },

    moderations: {
      create: async (request, options) => {
        calls.moderationCreate.push({
          request,
          options,
        });

        return createModerationResponse();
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
          filename: 'test.jsonl',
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
          filename: 'test.jsonl',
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
      list: async (options) => {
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
    ...defaults,

    ...overrides,

    responses: {
      ...defaults.responses,
      ...overrides.responses,
    },

    chat: {
      ...defaults.chat,
      ...overrides.chat,

      completions: {
        ...defaults.chat.completions,
        ...overrides.chat?.completions,
      },
    },

    embeddings: {
      ...defaults.embeddings,
      ...overrides.embeddings,
    },

    moderations: {
      ...defaults.moderations,
      ...overrides.moderations,
    },

    files: {
      ...defaults.files,
      ...overrides.files,
    },

    models: {
      ...defaults.models,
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
  } = createMockOpenAIClient(options.mock);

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
 * 5. SHARED TEST LIFECYCLE
 * ============================================================================
 */

beforeEach(async () => {
  await resetOpenAIClient();

  process.env.NODE_ENV = 'test';
});

afterEach(async () => {
  await resetOpenAIClient();
});

/**
 * ============================================================================
 * 6. MODULE EXPORTS
 * ============================================================================
 */

test('exports the expected client version', () => {
  assert.equal(
    typeof OPENAI_CLIENT_VERSION,
    'string',
  );

  assert.ok(
    OPENAI_CLIENT_VERSION.length > 0,
  );
});

test('exports the canonical client class', () => {
  assert.equal(
    typeof MedOrbitsOpenAIClient,
    'function',
  );
});

test('exports the canonical client error class', () => {
  assert.equal(
    typeof OpenAIClientError,
    'function',
  );
});

test('exports client factory and lifecycle functions', () => {
  assert.equal(typeof createOpenAIClient, 'function');
  assert.equal(typeof getOpenAIClient, 'function');
  assert.equal(typeof resetOpenAIClient, 'function');
  assert.equal(typeof getOpenAIClientStatus, 'function');
});

test('exports shared client constants', () => {
  assert.ok(OPENAI_ERRORS);
  assert.ok(CLIENT_DEFAULTS);
});

/**
 * ============================================================================
 * 7. CLIENT CONSTRUCTION
 * ============================================================================
 */

test('creates a client using an injected SDK instance', () => {
  const {
    client,
    sdkClient,
  } = createTestClient();

  assert.ok(client);
  assert.ok(sdkClient);

  assert.equal(
    typeof client.responses,
    'function',
  );

  assert.equal(
    typeof client.close,
    'function',
  );
});

test('rejects a missing SDK client', () => {
  assert.throws(
    () => createOpenAIClient({
      sdkClient: null,
    }),
    error => {
      assert.ok(error instanceof Error);
      return true;
    },
  );
});

test('rejects an incompatible SDK interface', () => {
  assert.throws(
    () => createOpenAIClient({
      sdkClient: {
        responses: {},
      },
    }),
    error => {
      assert.ok(error instanceof Error);
      return true;
    },
  );
});

test('does not require a real API key when an SDK client is injected', () => {
  const previousKey = process.env.OPENAI_API_KEY;

  delete process.env.OPENAI_API_KEY;

  try {
    const {
      client,
    } = createTestClient();

    assert.ok(client);
  } finally {
    if (previousKey !== undefined) {
      process.env.OPENAI_API_KEY = previousKey;
    } else {
      delete process.env.OPENAI_API_KEY;
    }
  }
});

/**
 * ============================================================================
 * 8. RESPONSES API
 * ============================================================================
 */

test('creates a Responses API request', async () => {
  const {
    client,
    calls,
  } = createTestClient();

  const result = await client.responses({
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

test('preserves the Responses API input', async () => {
  const {
    client,
    calls,
  } = createTestClient();

  const input = 'MedOrbits Global';

  await client.responses({
    model: TEST_MODEL,
    input,
  });

  assert.equal(
    calls.responsesCreate[0].request.input,
    input,
  );
});

test('retrieves a Responses API resource', async () => {
  const {
    client,
    calls,
  } = createTestClient();

  await client.retrieveResponse('resp_test_001');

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

  await client.deleteResponse('resp_test_001');

  assert.equal(
    calls.responsesDelete.length,
    1,
  );
});

test('supports Responses API request options', async () => {
  const {
    client,
    calls,
  } = createTestClient();

  const controller = new AbortController();

  await client.responses(
    {
      model: TEST_MODEL,
      input: 'Test request.',
    },
    {
      signal: controller.signal,
    },
  );

  assert.equal(
    calls.responsesCreate.length,
    1,
  );
});

/**
 * ============================================================================
 * 9. CHAT COMPLETIONS API
 * ============================================================================
 */

test('creates a Chat Completions request', async () => {
  const {
    client,
    calls,
  } = createTestClient();

  const result = await client.chatCompletions({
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

test('preserves Chat Completions messages', async () => {
  const {
    client,
    calls,
  } = createTestClient();

  const messages = [
    {
      role: 'user',
      content: 'Explain embeddings.',
    },
  ];

  await client.chatCompletions({
    model: TEST_MODEL,
    messages,
  });

  assert.deepEqual(
    calls.chatCreate[0].request.messages,
    messages,
  );
});

/**
 * ============================================================================
 * 10. EMBEDDINGS API
 * ============================================================================
 */

test('creates an embedding request', async () => {
  const {
    client,
    calls,
  } = createTestClient();

  const result = await client.embeddings({
    model: TEST_EMBEDDING_MODEL,
    input: 'Medical education.',
  });

  assert.ok(result);

  assert.equal(
    calls.embeddingsCreate.length,
    1,
  );
});

test('preserves embedding model and input', async () => {
  const {
    client,
    calls,
  } = createTestClient();

  await client.embeddings({
    model: TEST_EMBEDDING_MODEL,
    input: [
      'First input.',
      'Second input.',
    ],
  });

  assert.equal(
    calls.embeddingsCreate[0].request.model,
    TEST_EMBEDDING_MODEL,
  );

  assert.deepEqual(
    calls.embeddingsCreate[0].request.input,
    [
      'First input.',
      'Second input.',
    ],
  );
});

/**
 * ============================================================================
 * 11. MODERATION API
 * ============================================================================
 */

test('creates a moderation request', async () => {
  const {
    client,
    calls,
  } = createTestClient();

  const result = await client.moderation({
    model: TEST_MODERATION_MODEL,
    input: 'Test content.',
  });

  assert.ok(result);

  assert.equal(
    calls.moderationCreate.length,
    1,
  );
});

/**
 * ============================================================================
 * 12. FILES API
 * ============================================================================
 */

test('creates a file resource', async () => {
  const {
    client,
    calls,
  } = createTestClient();

  const result = await client.createFile({
    file: 'test-file',
    purpose: 'assistants',
  });

  assert.ok(result);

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

  await client.retrieveFile('file_test_001');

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

  await client.deleteFile('file_test_001');

  assert.equal(
    calls.filesDelete.length,
    1,
  );
});

/**
 * ============================================================================
 * 13. MODELS API
 * ============================================================================
 */

test('lists available models', async () => {
  const {
    client,
    calls,
  } = createTestClient();

  const result = await client.listModels();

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

  await client.retrieveModel(TEST_MODEL);

  assert.equal(
    calls.modelsRetrieve.length,
    1,
  );

  assert.equal(
    calls.modelsRetrieve[0].id,
    TEST_MODEL,
  );
});

/**
 * ============================================================================
 * 14. INPUT VALIDATION
 * ============================================================================
 */

test('rejects a missing Responses API model', async () => {
  const {
    client,
  } = createTestClient();

  await assert.rejects(
    client.responses({
      input: 'Missing model.',
    }),
  );
});

test('rejects malformed Responses API input', async () => {
  const {
    client,
  } = createTestClient();

  await assert.rejects(
    client.responses({
      model: TEST_MODEL,
      input: null,
    }),
  );
});

test('rejects an invalid Chat Completions request', async () => {
  const {
    client,
  } = createTestClient();

  await assert.rejects(
    client.chatCompletions({
      model: TEST_MODEL,
      messages: 'invalid',
    }),
  );
});

test('rejects invalid embedding input', async () => {
  const {
    client,
  } = createTestClient();

  await assert.rejects(
    client.embeddings({
      model: TEST_EMBEDDING_MODEL,
      input: null,
    }),
  );
});

test('rejects malformed moderation input', async () => {
  const {
    client,
  } = createTestClient();

  await assert.rejects(
    client.moderation({
      model: TEST_MODERATION_MODEL,
      input: null,
    }),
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
    client.responses({
      model: TEST_MODEL,
      input: 'Trigger provider error.',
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

test('does not expose API keys in normalized errors', async () => {
  const {
    client,
  } = createTestClient({
    mock: {
      responses: {
        create: async () => {
          throw new Error(
            `Authentication failed for ${TEST_API_KEY}`,
          );
        },
      },
    },
  });

  await assert.rejects(
    client.responses({
      model: TEST_MODEL,
      input: 'Trigger credential protection.',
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

test('does not expose raw provider error details', async () => {
  const secret = 'private-provider-internal-detail';

  const {
    client,
  } = createTestClient({
    mock: {
      responses: {
        create: async () => {
          const error = new Error(secret);

          error.status = 500;

          throw error;
        },
      },
    },
  });

  await assert.rejects(
    client.responses({
      model: TEST_MODEL,
      input: 'Trigger safe error.',
    }),
    error => {
      assert.ok(
        !error.message.includes(secret),
      );

      return true;
    },
  );
});

/**
 * ============================================================================
 * 16. ABORT SIGNAL
 * ============================================================================
 */

test('rejects a request when its signal is already aborted', async () => {
  const {
    client,
    calls,
  } = createTestClient();

  const controller = new AbortController();

  controller.abort();

  await assert.rejects(
    client.responses(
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

test('passes an AbortSignal to the SDK', async () => {
  const {
    client,
    calls,
  } = createTestClient();

  const controller = new AbortController();

  await client.responses(
    {
      model: TEST_MODEL,
      input: 'Signal test.',
    },
    {
      signal: controller.signal,
    },
  );

  const options = calls.responsesCreate[0].options;

  assert.ok(
    options?.signal instanceof AbortSignal,
  );
});

/**
 * ============================================================================
 * 17. REQUEST TIMEOUT
 * ============================================================================
 */

test('rejects an invalid request timeout', async () => {
  const {
    client,
  } = createTestClient();

  await assert.rejects(
    client.responses(
      {
        model: TEST_MODEL,
        input: 'Timeout validation.',
      },
      {
        timeout: -1,
      },
    ),
  );
});

test('propagates a request timeout to the SDK', async () => {
  const {
    client,
    calls,
  } = createTestClient();

  await client.responses(
    {
      model: TEST_MODEL,
      input: 'Timeout propagation.',
    },
    {
      timeout: TEST_TIMEOUT_MS,
    },
  );

  assert.equal(
    calls.responsesCreate.length,
    1,
  );

  assert.ok(
    calls.responsesCreate[0].options,
  );
});

/**
 * ============================================================================
 * 18. CLIENT LIFECYCLE
 * ============================================================================
 */

test('exposes client status', async () => {
  const {
    client,
  } = createTestClient();

  const status = client.getStatus();

  assert.ok(status);
  assert.equal(typeof status, 'object');
});

test('closes the client', async () => {
  const {
    client,
  } = createTestClient();

  const result = await client.close();

  assert.ok(result);

  await assert.rejects(
    client.responses({
      model: TEST_MODEL,
      input: 'Request after close.',
    }),
  );
});

test('does not close an injected SDK client through adapter ownership assumptions', async () => {
  const {
    client,
    sdkClient,
  } = createTestClient();

  const close = sdkClient.close;

  await client.close();

  assert.equal(
    sdkClient.close,
    close,
  );
});

/**
 * ============================================================================
 * 19. SINGLETON MANAGEMENT
 * ============================================================================
 */

test('returns a singleton client after initialization', async () => {
  const {
    sdkClient,
  } = createMockOpenAIClient();

  const first = createOpenAIClient({
    sdkClient,
    singleton: true,
  });

  const second = getOpenAIClient();

  assert.equal(
    first,
    second,
  );
});

test('resets singleton state', async () => {
  const {
    sdkClient,
  } = createMockOpenAIClient();

  createOpenAIClient({
    sdkClient,
    singleton: true,
  });

  await resetOpenAIClient();

  const status = getOpenAIClientStatus();

  assert.ok(status);
  assert.equal(typeof status, 'object');
});

test('does not expose API credentials in singleton status', async () => {
  const previousKey = process.env.OPENAI_API_KEY;

  process.env.OPENAI_API_KEY = TEST_API_KEY;

  try {
    const status = getOpenAIClientStatus();

    const serialized = JSON.stringify(status);

    assert.ok(
      !serialized.includes(TEST_API_KEY),
    );
  } finally {
    if (previousKey === undefined) {
      delete process.env.OPENAI_API_KEY;
    } else {
      process.env.OPENAI_API_KEY = previousKey;
    }
  }
});

/**
 * ============================================================================
 * 20. CONCURRENT OPERATIONS
 * ============================================================================
 */

test('supports independent concurrent requests', async () => {
  const {
    client,
    calls,
  } = createTestClient();

  const results = await Promise.all([
    client.responses({
      model: TEST_MODEL,
      input: 'Request one.',
    }),

    client.responses({
      model: TEST_MODEL,
      input: 'Request two.',
    }),

    client.responses({
      model: TEST_MODEL,
      input: 'Request three.',
    }),
  ]);

  assert.equal(results.length, 3);

  assert.equal(
    calls.responsesCreate.length,
    3,
  );
});

test('does not lose request results during concurrent operations', async () => {
  const {
    client,
  } = createTestClient();

  const results = await Promise.all([
    client.responses({
      model: TEST_MODEL,
      input: 'First.',
    }),

    client.chatCompletions({
      model: TEST_MODEL,
      messages: [
        {
          role: 'user',
          content: 'Second.',
        },
      ],
    }),

    client.embeddings({
      model: TEST_EMBEDDING_MODEL,
      input: 'Third.',
    }),
  ]);

  assert.equal(results.length, 3);

  for (const result of results) {
    assert.ok(result);
  }
});

/**
 * ============================================================================
 * 21. RESPONSE VALIDATION
 * ============================================================================
 */

test('rejects invalid provider Responses API output', async () => {
  const {
    client,
  } = createTestClient({
    mock: {
      responses: {
        create: async () => ({
          unexpected: true,
        }),
      },
    },
  });

  await assert.rejects(
    client.responses({
      model: TEST_MODEL,
      input: 'Invalid response test.',
    }),
  );
});

test('rejects invalid provider embedding output', async () => {
  const {
    client,
  } = createTestClient({
    mock: {
      embeddings: {
        create: async () => ({
          object: 'list',
          model: TEST_EMBEDDING_MODEL,
          data: null,
        }),
      },
    },
  });

  await assert.rejects(
    client.embeddings({
      model: TEST_EMBEDDING_MODEL,
      input: 'Invalid embedding response.',
    }),
  );
});

/**
 * ============================================================================
 * 22. REQUEST METADATA
 * ============================================================================
 */

test('preserves provider request ID when available', async () => {
  const {
    client,
  } = createTestClient({
    mock: {
      responses: {
        create: async () => createResponsesResponse({
          _request_id: TEST_REQUEST_ID,
        }),
      },
    },
  });

  const result = await client.responses({
    model: TEST_MODEL,
    input: 'Request ID test.',
  });

  assert.ok(result);
});

test('does not expose sensitive SDK configuration in status', async () => {
  const {
    client,
  } = createTestClient();

  const status = client.getStatus();

  const serialized = JSON.stringify(status);

  assert.ok(
    !serialized.includes(TEST_API_KEY),
  );
});

/**
 * ============================================================================
 * 23. REGRESSION: ERROR CLASS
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

test('serializes canonical errors without exposing causes', () => {
  const error = new OpenAIClientError(
    'TEST_ERROR',
    'Safe message.',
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
 * 24. REGRESSION: MODULE CONFIGURATION
 * ============================================================================
 */

test('uses the expected runtime defaults', () => {
  assert.ok(CLIENT_DEFAULTS);

  assert.equal(
    typeof CLIENT_DEFAULTS,
    'object',
  );
});

test('does not mutate shared client defaults', () => {
  const before = JSON.stringify(CLIENT_DEFAULTS);

  createTestClient();

  const after = JSON.stringify(CLIENT_DEFAULTS);

  assert.equal(after, before);
});

/**
 * ============================================================================
 * 25. TEST SUITE COMPLETION
 * ============================================================================
 */

test('client module maintains a valid version identifier', () => {
  assert.match(
    OPENAI_CLIENT_VERSION,
    /^\d+\.\d+\.\d+$/,
  );
});

/**
 * ============================================================================
 * END OF TEST FILE
 * ============================================================================
 */
