/**
 * ============================================================================
 * MEDORBITS GLOBAL
 * ============================================================================
 *
 * OpenAI Client Configuration Test Suite
 *
 * File          : /openai/clients/tests/configuration.test.js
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
 * TEST SCOPE
 * ============================================================================
 *
 * 01. Configuration module exports
 * 02. Configuration version
 * 03. Configuration defaults
 * 04. API key validation
 * 05. Model configuration
 * 06. Organization and project identifiers
 * 07. Base URL validation
 * 08. Timeout configuration
 * 09. Retry configuration
 * 10. Request payload limits
 * 11. Environment configuration
 * 12. Unknown configuration properties
 * 13. Configuration immutability
 * 14. Safe configuration serialization
 * 15. Configuration status
 * 16. Resolved configuration detection
 * 17. Configuration error handling
 * 18. Secret protection
 * 19. Regression checks
 *
 * ============================================================================
 * EXECUTION
 * ============================================================================
 *
 * node --test openai/clients/tests/configuration.test.js
 *
 * ============================================================================
 */

import test, {
  beforeEach,
  afterEach,
} from 'node:test';

import assert from 'node:assert/strict';

import {
  resolveOpenAIConfig,
  getOpenAIConfig,
  validateOpenAIConfig,
  getSafeOpenAIConfig,
  getOpenAIConfigStatus,
  isResolvedOpenAIConfig,
  getOpenAIConfigVersion,
  OpenAIConfigError,
  CONFIG_DEFAULTS,
  OPENAI_CONFIG_VERSION,
} from '../client.config.js';

import {
  CLIENT_DEFAULTS,
  OPENAI_MODELS,
  OPENAI_ENVIRONMENT_KEYS,
} from '../client.constants.js';

/**
 * ============================================================================
 * 1. TEST CONSTANTS
 * ============================================================================
 */

const TEST_API_KEY = 'sk-test-med-orbits-not-a-real-key';

const TEST_ORGANIZATION = 'org_med_orbits_test';

const TEST_PROJECT = 'proj_med_orbits_test';

const TEST_MODEL = 'gpt-4.1';

const TEST_BASE_URL = 'https://api.openai.com/v1';

const TEST_TIMEOUT_MS = 30_000;

const TEST_MAX_JSON_BYTES = 1_048_576;

/**
 * ============================================================================
 * 2. TEST UTILITIES
 * ============================================================================
 */

function createValidConfig(overrides = {}) {
  return {
    apiKey: TEST_API_KEY,
    ...overrides,
  };
}

function createEnvironment(overrides = {}) {
  return {
    OPENAI_API_KEY: TEST_API_KEY,
    ...overrides,
  };
}

function withEnvironment(environment, callback) {
  const previous = new Map();

  const keys = new Set([
    ...Object.keys(process.env),
    ...Object.keys(environment),
  ]);

  for (const key of keys) {
    previous.set(
      key,
      process.env[key],
    );
  }

  try {
    for (const key of keys) {
      delete process.env[key];
    }

    for (const [key, value] of Object.entries(environment)) {
      if (value !== undefined) {
        process.env[key] = String(value);
      }
    }

    return callback();
  } finally {
    for (const key of keys) {
      const value = previous.get(key);

      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  }
}

function assertConfigError(callback) {
  assert.throws(
    callback,
    error => {
      assert.ok(error instanceof Error);

      assert.equal(
        typeof error.message,
        'string',
      );

      assert.ok(
        error.message.length > 0,
      );

      return true;
    },
  );
}

/**
 * ============================================================================
 * 3. TEST ENVIRONMENT
 * ============================================================================
 */

beforeEach(() => {
  /*
   * Configuration tests use isolated environment values.
   * Individual tests restore the process environment.
   */
});

afterEach(() => {
  /*
   * No persistent environment mutations are permitted.
   */
});

/**
 * ============================================================================
 * 4. MODULE EXPORTS
 * ============================================================================
 */

test('exports the configuration resolver', () => {
  assert.equal(
    typeof resolveOpenAIConfig,
    'function',
  );
});

test('exports the configuration getter', () => {
  assert.equal(
    typeof getOpenAIConfig,
    'function',
  );
});

test('exports the configuration validator', () => {
  assert.equal(
    typeof validateOpenAIConfig,
    'function',
  );
});

test('exports the safe configuration serializer', () => {
  assert.equal(
    typeof getSafeOpenAIConfig,
    'function',
  );
});

test('exports configuration status inspection', () => {
  assert.equal(
    typeof getOpenAIConfigStatus,
    'function',
  );
});

test('exports resolved configuration detection', () => {
  assert.equal(
    typeof isResolvedOpenAIConfig,
    'function',
  );
});

test('exports configuration version inspection', () => {
  assert.equal(
    typeof getOpenAIConfigVersion,
    'function',
  );
});

test('exports the canonical configuration error class', () => {
  assert.equal(
    typeof OpenAIConfigError,
    'function',
  );
});

test('exports configuration defaults', () => {
  assert.ok(CONFIG_DEFAULTS);

  assert.equal(
    typeof CONFIG_DEFAULTS,
    'object',
  );
});

test('exports the configuration version constant', () => {
  assert.equal(
    typeof OPENAI_CONFIG_VERSION,
    'string',
  );
});

/**
 * ============================================================================
 * 5. VERSION VALIDATION
 * ============================================================================
 */

test('returns a valid semantic configuration version', () => {
  const version = getOpenAIConfigVersion();

  assert.equal(
    typeof version,
    'string',
  );

  assert.match(
    version,
    /^\d+\.\d+\.\d+$/,
  );
});

test('version getter matches the exported version', () => {
  assert.equal(
    getOpenAIConfigVersion(),
    OPENAI_CONFIG_VERSION,
  );
});

/**
 * ============================================================================
 * 6. DEFAULT CONFIGURATION
 * ============================================================================
 */

test('provides a default model configuration', () => {
  assert.ok(
    typeof CONFIG_DEFAULTS.MODEL === 'string',
  );

  assert.ok(
    CONFIG_DEFAULTS.MODEL.length > 0,
  );
});

test('provides a default embedding model', () => {
  assert.ok(
    typeof CONFIG_DEFAULTS.EMBEDDING_MODEL === 'string',
  );

  assert.ok(
    CONFIG_DEFAULTS.EMBEDDING_MODEL.length > 0,
  );
});

test('provides a default moderation model', () => {
  assert.ok(
    typeof CONFIG_DEFAULTS.MODERATION_MODEL === 'string',
  );

  assert.ok(
    CONFIG_DEFAULTS.MODERATION_MODEL.length > 0,
  );
});

test('provides shared client defaults', () => {
  assert.ok(CLIENT_DEFAULTS);

  assert.equal(
    typeof CLIENT_DEFAULTS,
    'object',
  );
});

test('does not mutate configuration defaults during resolution', () => {
  const before = JSON.stringify(CONFIG_DEFAULTS);

  try {
    resolveOpenAIConfig(
      createValidConfig({
        model: TEST_MODEL,
      }),
    );
  } catch {
    /*
     * The regression assertion concerns mutation,
     * not the outcome of a particular configuration.
     */
  }

  assert.equal(
    JSON.stringify(CONFIG_DEFAULTS),
    before,
  );
});

/**
 * ============================================================================
 * 7. API KEY VALIDATION
 * ============================================================================
 */

test('resolves configuration with a valid API key', () => {
  const config = resolveOpenAIConfig(
    createValidConfig(),
  );

  assert.ok(config);

  assert.equal(
    config.apiKey,
    TEST_API_KEY,
  );
});

test('rejects a missing API key when credentials are required', () => {
  assertConfigError(() => {
    resolveOpenAIConfig(
      {},
      {
        apiKeyRequired: true,
      },
    );
  });
});

test('rejects an empty API key', () => {
  assertConfigError(() => {
    resolveOpenAIConfig({
      apiKey: '',
    });
  });
});

test('rejects a whitespace-only API key', () => {
  assertConfigError(() => {
    resolveOpenAIConfig({
      apiKey: '   ',
    });
  });
});

test('rejects a non-string API key', () => {
  assertConfigError(() => {
    resolveOpenAIConfig({
      apiKey: 12345,
    });
  });
});

test('does not expose API keys in safe configuration output', () => {
  const config = resolveOpenAIConfig(
    createValidConfig(),
  );

  const safe = getSafeOpenAIConfig(config);

  const serialized = JSON.stringify(safe);

  assert.ok(
    !serialized.includes(TEST_API_KEY),
  );
});

test('does not expose API keys in configuration status', () => {
  const config = resolveOpenAIConfig(
    createValidConfig(),
  );

  const status = getOpenAIConfigStatus(config);

  const serialized = JSON.stringify(status);

  assert.ok(
    !serialized.includes(TEST_API_KEY),
  );
});

/**
 * ============================================================================
 * 8. MODEL CONFIGURATION
 * ============================================================================
 */

test('resolves a configured model', () => {
  const config = resolveOpenAIConfig(
    createValidConfig({
      model: TEST_MODEL,
    }),
  );

  assert.equal(
    config.model,
    TEST_MODEL,
  );
});

test('rejects an empty model identifier', () => {
  assertConfigError(() => {
    resolveOpenAIConfig(
      createValidConfig({
        model: '',
      }),
    );
  });
});

test('rejects a non-string model identifier', () => {
  assertConfigError(() => {
    resolveOpenAIConfig(
      createValidConfig({
        model: 123,
      }),
    );
  });
});

test('rejects malformed model identifiers', () => {
  assertConfigError(() => {
    resolveOpenAIConfig(
      createValidConfig({
        model: 'invalid model name',
      }),
    );
  });
});

test('provides shared model constants', () => {
  assert.ok(OPENAI_MODELS);

  assert.equal(
    typeof OPENAI_MODELS,
    'object',
  );
});

/**
 * ============================================================================
 * 9. ORGANIZATION AND PROJECT IDENTIFIERS
 * ============================================================================
 */

test('accepts a valid organization identifier', () => {
  const config = resolveOpenAIConfig(
    createValidConfig({
      organizationId: TEST_ORGANIZATION,
    }),
  );

  assert.ok(config);
});

test('accepts a valid project identifier', () => {
  const config = resolveOpenAIConfig(
    createValidConfig({
      projectId: TEST_PROJECT,
    }),
  );

  assert.ok(config);
});

test('rejects invalid organization identifier types', () => {
  assertConfigError(() => {
    resolveOpenAIConfig(
      createValidConfig({
        organizationId: 123,
      }),
    );
  });
});

test('rejects invalid project identifier types', () => {
  assertConfigError(() => {
    resolveOpenAIConfig(
      createValidConfig({
        projectId: {},
      }),
    );
  });
});

/**
 * ============================================================================
 * 10. BASE URL VALIDATION
 * ============================================================================
 */

test('accepts the official OpenAI API base URL', () => {
  const config = resolveOpenAIConfig(
    createValidConfig({
      baseURL: TEST_BASE_URL,
    }),
  );

  assert.ok(config);
});

test('rejects malformed base URLs', () => {
  assertConfigError(() => {
    resolveOpenAIConfig(
      createValidConfig({
        baseURL: 'not-a-url',
      }),
    );
  });
});

test('rejects unsupported URL protocols', () => {
  assertConfigError(() => {
    resolveOpenAIConfig(
      createValidConfig({
        baseURL: 'file:///etc/passwd',
      }),
    );
  });
});

test('rejects insecure external HTTP base URLs', () => {
  assertConfigError(() => {
    resolveOpenAIConfig(
      createValidConfig({
        baseURL: 'http://example.com/v1',
      }),
    );
  });
});

test('does not silently permit arbitrary local HTTP URLs', () => {
  assertConfigError(() => {
    resolveOpenAIConfig(
      createValidConfig({
        baseURL: 'http://127.0.0.1:8080/v1',
      }),
    );
  });
});

/**
 * ============================================================================
 * 11. TIMEOUT CONFIGURATION
 * ============================================================================
 */

test('accepts a valid timeout', () => {
  const config = resolveOpenAIConfig(
    createValidConfig({
      timeoutMs: TEST_TIMEOUT_MS,
    }),
  );

  assert.equal(
    config.timeoutMs,
    TEST_TIMEOUT_MS,
  );
});

test('rejects a negative timeout', () => {
  assertConfigError(() => {
    resolveOpenAIConfig(
      createValidConfig({
        timeoutMs: -1,
      }),
    );
  });
});

test('rejects a zero timeout', () => {
  assertConfigError(() => {
    resolveOpenAIConfig(
      createValidConfig({
        timeoutMs: 0,
      }),
    );
  });
});

test('rejects a non-integer timeout', () => {
  assertConfigError(() => {
    resolveOpenAIConfig(
      createValidConfig({
        timeoutMs: 1000.5,
      }),
    );
  });
});

test('rejects a timeout exceeding the supported limit', () => {
  assertConfigError(() => {
    resolveOpenAIConfig(
      createValidConfig({
        timeoutMs: 900_000,
      }),
    );
  });
});

/**
 * ============================================================================
 * 12. RETRY CONFIGURATION
 * ============================================================================
 */

test('accepts a valid retry configuration', () => {
  const config = resolveOpenAIConfig(
    createValidConfig({
      maxRetries: 2,
    }),
  );

  assert.equal(
    config.maxRetries,
    2,
  );
});

test('rejects negative retry counts', () => {
  assertConfigError(() => {
    resolveOpenAIConfig(
      createValidConfig({
        maxRetries: -1,
      }),
    );
  });
});

test('rejects fractional retry counts', () => {
  assertConfigError(() => {
    resolveOpenAIConfig(
      createValidConfig({
        maxRetries: 1.5,
      }),
    );
  });
});

test('rejects excessively large retry counts', () => {
  assertConfigError(() => {
    resolveOpenAIConfig(
      createValidConfig({
        maxRetries: 10_000,
      }),
    );
  });
});

/**
 * ============================================================================
 * 13. REQUEST PAYLOAD LIMITS
 * ============================================================================
 */

test('accepts the supported JSON payload limit property', () => {
  const config = resolveOpenAIConfig(
    createValidConfig({
      maxJSONPayloadBytes: TEST_MAX_JSON_BYTES,
    }),
  );

  assert.equal(
    config.maxJSONPayloadBytes,
    TEST_MAX_JSON_BYTES,
  );
});

test('rejects an invalid JSON payload limit', () => {
  assertConfigError(() => {
    resolveOpenAIConfig(
      createValidConfig({
        maxJSONPayloadBytes: -1,
      }),
    );
  });
});

test('rejects fractional JSON payload limits', () => {
  assertConfigError(() => {
    resolveOpenAIConfig(
      createValidConfig({
        maxJSONPayloadBytes: 1024.5,
      }),
    );
  });
});

/**
 * ============================================================================
 * 14. ENVIRONMENT CONFIGURATION
 * ============================================================================
 */

test('exports environment key definitions', () => {
  assert.ok(OPENAI_ENVIRONMENT_KEYS);

  assert.equal(
    typeof OPENAI_ENVIRONMENT_KEYS,
    'object',
  );
});

test('reads API credentials from the environment', () => {
  withEnvironment(
    {
      OPENAI_API_KEY: TEST_API_KEY,
    },
    () => {
      const config = resolveOpenAIConfig();

      assert.equal(
        config.apiKey,
        TEST_API_KEY,
      );
    },
  );
});

test('supports explicit configuration over environment defaults', () => {
  withEnvironment(
    {
      OPENAI_API_KEY: 'sk-environment-test-key',
    },
    () => {
      const config = resolveOpenAIConfig({
        apiKey: TEST_API_KEY,
      });

      assert.equal(
        config.apiKey,
        TEST_API_KEY,
      );
    },
  );
});

test('rejects missing environment credentials when required', () => {
  withEnvironment(
    {},
    () => {
      assertConfigError(() => {
        resolveOpenAIConfig(
          {},
          {
            apiKeyRequired: true,
          },
        );
      });
    },
  );
});

/**
 * ============================================================================
 * 15. UNKNOWN CONFIGURATION PROPERTIES
 * ============================================================================
 */

test('rejects unsupported configuration properties', () => {
  assertConfigError(() => {
    resolveOpenAIConfig(
      createValidConfig({
        unexpectedConfigurationProperty: true,
      }),
    );
  });
});

test('rejects configuration arrays', () => {
  assertConfigError(() => {
    resolveOpenAIConfig([]);
  });
});

test('rejects null configuration', () => {
  assertConfigError(() => {
    resolveOpenAIConfig(null);
  });
});

test('rejects non-object configuration values', () => {
  assertConfigError(() => {
    resolveOpenAIConfig('invalid');
  });
});

/**
 * ============================================================================
 * 16. CONFIGURATION VALIDATION
 * ============================================================================
 */

test('validates a valid configuration', () => {
  const config = createValidConfig();

  const result = validateOpenAIConfig(config);

  assert.ok(result);
});

test('rejects invalid configuration through the validator', () => {
  assertConfigError(() => {
    validateOpenAIConfig({
      apiKey: '',
    });
  });
});

test('returns a resolved configuration from the getter', () => {
  const config = getOpenAIConfig(
    createValidConfig(),
  );

  assert.ok(config);

  assert.equal(
    config.apiKey,
    TEST_API_KEY,
  );
});

/**
 * ============================================================================
 * 17. RESOLVED CONFIGURATION DETECTION
 * ============================================================================
 */

test('identifies a resolved configuration', () => {
  const config = resolveOpenAIConfig(
    createValidConfig(),
  );

  assert.equal(
    isResolvedOpenAIConfig(config),
    true,
  );
});

test('does not identify null as a resolved configuration', () => {
  assert.equal(
    isResolvedOpenAIConfig(null),
    false,
  );
});

test('does not identify a string as a resolved configuration', () => {
  assert.equal(
    isResolvedOpenAIConfig('invalid'),
    false,
  );
});

test('does not identify an empty object as resolved', () => {
  assert.equal(
    isResolvedOpenAIConfig({}),
    false,
  );
});

/**
 * ============================================================================
 * 18. SAFE CONFIGURATION SERIALIZATION
 * ============================================================================
 */

test('returns a safe configuration representation', () => {
  const config = resolveOpenAIConfig(
    createValidConfig(),
  );

  const safe = getSafeOpenAIConfig(config);

  assert.ok(safe);

  assert.equal(
    typeof safe,
    'object',
  );
});

test('does not serialize API credentials', () => {
  const config = resolveOpenAIConfig(
    createValidConfig(),
  );

  const safe = getSafeOpenAIConfig(config);

  assert.ok(
    !JSON.stringify(safe).includes(TEST_API_KEY),
  );
});

test('does not expose authorization secrets through status', () => {
  const config = resolveOpenAIConfig(
    createValidConfig(),
  );

  const status = getOpenAIConfigStatus(config);

  assert.ok(
    !JSON.stringify(status).includes(TEST_API_KEY),
  );
});

test('safe configuration does not mutate the original configuration', () => {
  const config = resolveOpenAIConfig(
    createValidConfig(),
  );

  const originalKey = config.apiKey;

  getSafeOpenAIConfig(config);

  assert.equal(
    config.apiKey,
    originalKey,
  );
});

/**
 * ============================================================================
 * 19. CONFIGURATION STATUS
 * ============================================================================
 */

test('returns configuration status', () => {
  const config = resolveOpenAIConfig(
    createValidConfig(),
  );

  const status = getOpenAIConfigStatus(config);

  assert.ok(status);

  assert.equal(
    typeof status,
    'object',
  );
});

test('configuration status contains no API key value', () => {
  const config = resolveOpenAIConfig(
    createValidConfig(),
  );

  const status = getOpenAIConfigStatus(config);

  assert.ok(
    !JSON.stringify(status).includes(TEST_API_KEY),
  );
});

test('configuration status does not expose credential-bearing fields', () => {
  const config = resolveOpenAIConfig(
    createValidConfig(),
  );

  const status = getOpenAIConfigStatus(config);

  const serialized = JSON.stringify(status);

  assert.ok(
    !serialized.includes('"apiKey":"'),
  );

  assert.ok(
    !serialized.includes('"authorization":"'),
  );
});

/**
 * ============================================================================
 * 20. CONFIGURATION IMMUTABILITY
 * ============================================================================
 */

test('does not mutate caller-owned configuration objects', () => {
  const input = createValidConfig({
    model: TEST_MODEL,
  });

  const original = structuredClone(input);

  resolveOpenAIConfig(input);

  assert.deepEqual(
    input,
    original,
  );
});

test('resolved configuration is not mutable when frozen by implementation', () => {
  const config = resolveOpenAIConfig(
    createValidConfig(),
  );

  if (Object.isFrozen(config)) {
    assert.throws(() => {
      config.model = 'changed-model';
    });
  } else {
    assert.equal(
      typeof config,
      'object',
    );
  }
});

/**
 * ============================================================================
 * 21. ERROR CLASS
 * ============================================================================
 */

test('constructs a configuration error', () => {
  const error = new OpenAIConfigError(
    'INVALID_CONFIGURATION',
    'Configuration validation failed.',
  );

  assert.ok(error instanceof Error);

  assert.equal(
    error.name,
    'OpenAIConfigError',
  );

  assert.equal(
    error.code,
    'INVALID_CONFIGURATION',
  );
});

test('configuration errors do not serialize credentials by default', () => {
  const error = new OpenAIConfigError(
    'INVALID_CONFIGURATION',
    'Invalid configuration.',
    {
      field: 'apiKey',
    },
  );

  const serialized = JSON.stringify(error);

  assert.ok(
    !serialized.includes(TEST_API_KEY),
  );
});

/**
 * ============================================================================
 * 22. SECURITY REGRESSION TESTS
 * ============================================================================
 */

test('rejects credential injection through unsupported fields', () => {
  assertConfigError(() => {
    resolveOpenAIConfig(
      createValidConfig({
        headers: {
          Authorization: `Bearer ${TEST_API_KEY}`,
        },
      }),
    );
  });
});

test('does not expose secrets through safe configuration output', () => {
  const config = resolveOpenAIConfig(
    createValidConfig({
      organizationId: TEST_ORGANIZATION,
      projectId: TEST_PROJECT,
    }),
  );

  const safe = getSafeOpenAIConfig(config);

  const serialized = JSON.stringify(safe);

  assert.ok(
    !serialized.includes(TEST_API_KEY),
  );
});

test('rejects unsupported credential transport options', () => {
  assertConfigError(() => {
    resolveOpenAIConfig(
      createValidConfig({
        fetch: async () => {},
      }),
    );
  });
});

test('rejects unsupported network dispatcher configuration', () => {
  assertConfigError(() => {
    resolveOpenAIConfig(
      createValidConfig({
        dispatcher: {},
      }),
    );
  });
});

/**
 * ============================================================================
 * 23. FINAL REGRESSION CHECKS
 * ============================================================================
 */

test('configuration exports remain stable', () => {
  const requiredExports = [
    resolveOpenAIConfig,
    getOpenAIConfig,
    validateOpenAIConfig,
    getSafeOpenAIConfig,
    getOpenAIConfigStatus,
    isResolvedOpenAIConfig,
    getOpenAIConfigVersion,
  ];

  for (const exportedFunction of requiredExports) {
    assert.equal(
      typeof exportedFunction,
      'function',
    );
  }
});

test('configuration defaults remain available', () => {
  assert.ok(CONFIG_DEFAULTS.MODEL);
  assert.ok(CONFIG_DEFAULTS.EMBEDDING_MODEL);
  assert.ok(CONFIG_DEFAULTS.MODERATION_MODEL);
});

test('configuration version follows semantic versioning', () => {
  assert.match(
    OPENAI_CONFIG_VERSION,
    /^\d+\.\d+\.\d+$/,
  );
});

/**
 * ============================================================================
 * END OF TEST FILE
 * ============================================================================
 */
