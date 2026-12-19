'use strict';

import test, { describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  getConfig,
  validateConfig,
  DEFAULT_CONFIG,
} from '../src/config.mjs';

const VALID_CONFIG = Object.freeze({
  appName: 'MedOrbits Global',
  appVersion: '3.2.2',
  environment: 'test',
  apiBaseUrl: 'https://api.medorbits.in/api',
  requestTimeout: 15000,
  enableLogging: false,
  enableNotifications: true,
});

describe('MedOrbits Mobile Configuration', () => {
  describe('Default configuration', () => {
    test('exports default configuration', () => {
      assert.ok(DEFAULT_CONFIG);
      assert.equal(typeof DEFAULT_CONFIG, 'object');
    });

    test('uses the correct application name', () => {
      assert.equal(
        DEFAULT_CONFIG.appName,
        'MedOrbits Global'
      );
    });

    test('uses the expected application version', () => {
      assert.equal(
        DEFAULT_CONFIG.appVersion,
        '3.2.2'
      );
    });

    test('defines an API base URL', () => {
      assert.equal(
        typeof DEFAULT_CONFIG.apiBaseUrl,
        'string'
      );

      assert.ok(DEFAULT_CONFIG.apiBaseUrl.length > 0);
    });

    test('defines a positive request timeout', () => {
      assert.ok(
        Number.isFinite(DEFAULT_CONFIG.requestTimeout)
      );

      assert.ok(DEFAULT_CONFIG.requestTimeout > 0);
    });

    test('does not expose private credentials in defaults', () => {
      const serialized = JSON.stringify(DEFAULT_CONFIG);

      assert.doesNotMatch(
        serialized,
        /password|private.?key|secret.?key|database.?url/i
      );
    });
  });

  describe('Configuration loading', () => {
    test('returns a configuration object', () => {
      const config = getConfig();

      assert.ok(config);
      assert.equal(typeof config, 'object');
    });

    test('contains required application properties', () => {
      const config = getConfig();

      assert.ok(config.appName);
      assert.ok(config.appVersion);
      assert.ok(config.apiBaseUrl);
    });

    test('returns a valid API URL', () => {
      const config = getConfig();

      assert.doesNotThrow(() => {
        new URL(config.apiBaseUrl);
      });
    });

    test('uses the MedOrbits application identity', () => {
      const config = getConfig();

      assert.equal(
        config.appName,
        'MedOrbits Global'
      );
    });

    test('does not expose undefined configuration values', () => {
      const config = getConfig();

      for (const [key, value] of Object.entries(config)) {
        assert.notEqual(
          value,
          undefined,
          `Configuration property "${key}" must not be undefined`
        );
      }
    });
  });

  describe('Configuration validation', () => {
    test('accepts a valid configuration', () => {
      const result = validateConfig(VALID_CONFIG);

      assert.ok(
        result === true ||
        (result && result.valid === true)
      );
    });

    test('rejects a missing configuration', () => {
      assert.throws(
        () => validateConfig(null),
        /config|required|object/i
      );
    });

    test('rejects an empty configuration', () => {
      const result = validateConfig({});

      assert.ok(
        result === false ||
        result?.valid === false
      );
    });

    test('rejects a missing application name', () => {
      const config = {
        ...VALID_CONFIG,
        appName: '',
      };

      const result = validateConfig(config);

      assert.ok(
        result === false ||
        result?.valid === false
      );
    });

    test('rejects an invalid API URL', () => {
      const config = {
        ...VALID_CONFIG,
        apiBaseUrl: 'not-a-valid-url',
      };

      const result = validateConfig(config);

      assert.ok(
        result === false ||
        result?.valid === false
      );
    });

    test('rejects unsupported URL protocols', () => {
      const config = {
        ...VALID_CONFIG,
        apiBaseUrl: 'javascript:alert(1)',
      };

      const result = validateConfig(config);

      assert.ok(
        result === false ||
        result?.valid === false
      );
    });

    test('rejects negative request timeouts', () => {
      const config = {
        ...VALID_CONFIG,
        requestTimeout: -1000,
      };

      const result = validateConfig(config);

      assert.ok(
        result === false ||
        result?.valid === false
      );
    });

    test('rejects zero request timeouts', () => {
      const config = {
        ...VALID_CONFIG,
        requestTimeout: 0,
      };

      const result = validateConfig(config);

      assert.ok(
        result === false ||
        result?.valid === false
      );
    });

    test('rejects non-numeric request timeouts', () => {
      const config = {
        ...VALID_CONFIG,
        requestTimeout: 'fast',
      };

      const result = validateConfig(config);

      assert.ok(
        result === false ||
        result?.valid === false
      );
    });

    test('rejects invalid feature flags', () => {
      const config = {
        ...VALID_CONFIG,
        enableLogging: 'yes',
      };

      const result = validateConfig(config);

      assert.ok(
        result === false ||
        result?.valid === false
      );
    });
  });

  describe('Environment configuration', () => {
    test('supports development environment', () => {
      const config = {
        ...VALID_CONFIG,
        environment: 'development',
      };

      const result = validateConfig(config);

      assert.ok(
        result === true ||
        result?.valid === true
      );
    });

    test('supports test environment', () => {
      const config = {
        ...VALID_CONFIG,
        environment: 'test',
      };

      const result = validateConfig(config);

      assert.ok(
        result === true ||
        result?.valid === true
      );
    });

    test('supports production environment', () => {
      const config = {
        ...VALID_CONFIG,
        environment: 'production',
      };

      const result = validateConfig(config);

      assert.ok(
        result === true ||
        result?.valid === true
      );
    });

    test('rejects unsupported environments', () => {
      const config = {
        ...VALID_CONFIG,
        environment: 'unknown',
      };

      const result = validateConfig(config);

      assert.ok(
        result === false ||
        result?.valid === false
      );
    });
  });

  describe('API URL security', () => {
    test('allows HTTPS API endpoints', () => {
      const config = {
        ...VALID_CONFIG,
        apiBaseUrl: 'https://api.medorbits.in/api',
      };

      const result = validateConfig(config);

      assert.ok(
        result === true ||
        result?.valid === true
      );
    });

    test('rejects API URLs containing embedded credentials', () => {
      const config = {
        ...VALID_CONFIG,
        apiBaseUrl:
          'https://admin:password@example.com/api',
      };

      const result = validateConfig(config);

      assert.ok(
        result === false ||
        result?.valid === false
      );
    });

    test('rejects insecure HTTP URLs in production', () => {
      const config = {
        ...VALID_CONFIG,
        environment: 'production',
        apiBaseUrl: 'http://api.medorbits.in/api',
      };

      const result = validateConfig(config);

      assert.ok(
        result === false ||
        result?.valid === false
      );
    });

    test('does not allow data URLs as API endpoints', () => {
      const config = {
        ...VALID_CONFIG,
        apiBaseUrl: 'data:text/plain,test',
      };

      const result = validateConfig(config);

      assert.ok(
        result === false ||
        result?.valid === false
      );
    });

    test('does not allow file URLs as API endpoints', () => {
      const config = {
        ...VALID_CONFIG,
        apiBaseUrl: 'file:///etc/passwd',
      };

      const result = validateConfig(config);

      assert.ok(
        result === false ||
        result?.valid === false
      );
    });
  });

  describe('Configuration immutability', () => {
    test('does not modify default configuration during validation', () => {
      const before = JSON.stringify(DEFAULT_CONFIG);

      validateConfig(VALID_CONFIG);

      const after = JSON.stringify(DEFAULT_CONFIG);

      assert.equal(after, before);
    });

    test('does not mutate caller configuration during validation', () => {
      const config = {
        ...VALID_CONFIG,
      };

      const before = JSON.stringify(config);

      validateConfig(config);

      const after = JSON.stringify(config);

      assert.equal(after, before);
    });

    test('returns independent configuration objects when applicable', () => {
      const first = getConfig();
      const second = getConfig();

      assert.ok(first);
      assert.ok(second);

      if (first !== second) {
        first.appName = 'Temporary Test Value';

        assert.equal(
          second.appName,
          'MedOrbits Global'
        );
      }
    });
  });

  describe('Configuration feature flags', () => {
    test('supports boolean logging configuration', () => {
      const config = {
        ...VALID_CONFIG,
        enableLogging: true,
      };

      const result = validateConfig(config);

      assert.ok(
        result === true ||
        result?.valid === true
      );
    });

    test('supports disabled notifications', () => {
      const config = {
        ...VALID_CONFIG,
        enableNotifications: false,
      };

      const result = validateConfig(config);

      assert.ok(
        result === true ||
        result?.valid === true
      );
    });
  });

  describe('Configuration integrity', () => {
    test('uses the expected MedOrbits API domain in defaults', () => {
      const config = getConfig();

      const apiUrl = new URL(config.apiBaseUrl);

      assert.equal(
        apiUrl.hostname,
        'api.medorbits.in'
      );
    });

    test('uses a supported application version format', () => {
      const config = getConfig();

      assert.match(
        config.appVersion,
        /^\d+\.\d+\.\d+$/
      );
    });

    test('does not contain empty string values', () => {
      const config = getConfig();

      for (const [key, value] of Object.entries(config)) {
        if (typeof value === 'string') {
          assert.ok(
            value.trim().length > 0,
            `Configuration property "${key}" must not be empty`
          );
        }
      }
    });
  });
});
