import test, { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  getConfig,
  validateConfig,
  ConfigError,
} from '../src/config.js';

const VALID_CONFIG = Object.freeze({
  environment: 'development',
  appName: 'MedOrbits Global',
  appVersion: '3.2.2',
  apiBaseUrl: 'https://dev-api.example.test',
  requestTimeout: 30_000,
  uploadTimeout: 120_000,
  enablesLogging: true,
  enablesAnalytics: false,
  enablesCrashReporting: false,
});

describe('MedOrbits Configuration', () => {
  describe('Module exports', () => {
    it('exports getConfig', () => {
      assert.equal(typeof getConfig, 'function');
    });

    it('exports validateConfig', () => {
      assert.equal(typeof validateConfig, 'function');
    });

    it('exports ConfigError', () => {
      assert.equal(typeof ConfigError, 'function');
    });
  });

  describe('Configuration initialization', () => {
    it('returns a configuration object', () => {
      const config = getConfig({
        ...VALID_CONFIG,
      });

      assert.ok(config);
      assert.equal(typeof config, 'object');
    });

    it('uses the configured application name', () => {
      const config = getConfig({
        ...VALID_CONFIG,
        appName: 'MedOrbits Global',
      });

      assert.equal(config.appName, 'MedOrbits Global');
    });

    it('uses the configured application version', () => {
      const config = getConfig({
        ...VALID_CONFIG,
        appVersion: '3.2.2',
      });

      assert.equal(config.appVersion, '3.2.2');
    });

    it('uses the configured API base URL', () => {
      const config = getConfig({
        ...VALID_CONFIG,
      });

      assert.equal(
        config.apiBaseUrl,
        VALID_CONFIG.apiBaseUrl,
      );
    });
  });

  describe('Environment validation', () => {
    const environments = [
      'development',
      'staging',
      'production',
    ];

    for (const environment of environments) {
      it(`accepts ${environment} environment`, () => {
        const config = getConfig({
          ...VALID_CONFIG,
          environment,
        });

        assert.equal(config.environment, environment);
      });
    }

    it('rejects unsupported environments', () => {
      assert.throws(
        () => getConfig({
          ...VALID_CONFIG,
          environment: 'testing',
        }),
        ConfigError,
      );
    });

    it('rejects missing environment', () => {
      const config = {
        ...VALID_CONFIG,
      };

      delete config.environment;

      assert.throws(
        () => getConfig(config),
        ConfigError,
      );
    });
  });

  describe('API URL validation', () => {
    it('accepts HTTPS API URLs', () => {
      const config = getConfig({
        ...VALID_CONFIG,
        apiBaseUrl: 'https://api.example.test',
      });

      assert.equal(
        config.apiBaseUrl,
        'https://api.example.test',
      );
    });

    it('rejects malformed API URLs', () => {
      assert.throws(
        () => getConfig({
          ...VALID_CONFIG,
          apiBaseUrl: 'not-a-valid-url',
        }),
        ConfigError,
      );
    });

    it('rejects missing API URLs', () => {
      const config = {
        ...VALID_CONFIG,
      };

      delete config.apiBaseUrl;

      assert.throws(
        () => getConfig(config),
        ConfigError,
      );
    });

    it('rejects insecure production HTTP URLs', () => {
      assert.throws(
        () => getConfig({
          ...VALID_CONFIG,
          environment: 'production',
          apiBaseUrl: 'http://api.example.test',
        }),
        ConfigError,
      );
    });

    it('rejects insecure staging HTTP URLs', () => {
      assert.throws(
        () => getConfig({
          ...VALID_CONFIG,
          environment: 'staging',
          apiBaseUrl: 'http://staging-api.example.test',
        }),
        ConfigError,
      );
    });
  });

  describe('Timeout configuration', () => {
    it('accepts a positive request timeout', () => {
      const config = getConfig({
        ...VALID_CONFIG,
        requestTimeout: 15_000,
      });

      assert.equal(config.requestTimeout, 15_000);
    });

    it('accepts a positive upload timeout', () => {
      const config = getConfig({
        ...VALID_CONFIG,
        uploadTimeout: 90_000,
      });

      assert.equal(config.uploadTimeout, 90_000);
    });

    it('rejects a zero request timeout', () => {
      assert.throws(
        () => getConfig({
          ...VALID_CONFIG,
          requestTimeout: 0,
        }),
        ConfigError,
      );
    });

    it('rejects a negative upload timeout', () => {
      assert.throws(
        () => getConfig({
          ...VALID_CONFIG,
          uploadTimeout: -1,
        }),
        ConfigError,
      );
    });

    it('rejects non-numeric timeout values', () => {
      assert.throws(
        () => getConfig({
          ...VALID_CONFIG,
          requestTimeout: '30000',
        }),
        ConfigError,
      );
    });
  });

  describe('Feature flags', () => {
    it('supports development logging', () => {
      const config = getConfig({
        ...VALID_CONFIG,
        enablesLogging: true,
      });

      assert.equal(config.enablesLogging, true);
    });

    it('supports disabling analytics', () => {
      const config = getConfig({
        ...VALID_CONFIG,
        enablesAnalytics: false,
      });

      assert.equal(config.enablesAnalytics, false);
    });

    it('supports disabling crash reporting', () => {
      const config = getConfig({
        ...VALID_CONFIG,
        enablesCrashReporting: false,
      });

      assert.equal(config.enablesCrashReporting, false);
    });

    it('rejects non-boolean feature flags', () => {
      assert.throws(
        () => getConfig({
          ...VALID_CONFIG,
          enablesAnalytics: 'true',
        }),
        ConfigError,
      );
    });
  });

  describe('Production configuration', () => {
    it('supports production configuration', () => {
      const config = getConfig({
        ...VALID_CONFIG,
        environment: 'production',
        apiBaseUrl: 'https://api.example.test',
        enablesLogging: false,
        enablesAnalytics: false,
        enablesCrashReporting: false,
      });

      assert.equal(config.environment, 'production');
      assert.equal(config.enablesLogging, false);
    });

    it('rejects production logging when forbidden by policy', () => {
      assert.throws(
        () => getConfig({
          ...VALID_CONFIG,
          environment: 'production',
          enablesLogging: true,
        }),
        ConfigError,
      );
    });
  });

  describe('Configuration validation', () => {
    it('validates a valid configuration', () => {
      const config = getConfig({
        ...VALID_CONFIG,
      });

      assert.equal(validateConfig(config), true);
    });

    it('rejects null configuration', () => {
      assert.throws(
        () => validateConfig(null),
        ConfigError,
      );
    });

    it('rejects non-object configuration', () => {
      assert.throws(
        () => validateConfig('invalid'),
        ConfigError,
      );
    });

    it('rejects incomplete configuration', () => {
      assert.throws(
        () => validateConfig({
          environment: 'development',
        }),
        ConfigError,
      );
    });
  });

  describe('Configuration immutability', () => {
    it('does not expose mutable configuration state', () => {
      const config = getConfig({
        ...VALID_CONFIG,
      });

      assert.equal(Object.isFrozen(config), true);
    });
  });
});
