'use strict';

import test, {
  describe,
  beforeEach,
} from 'node:test';

import assert from 'node:assert/strict';

import {
  createMobileBridge,
  getMobileBridge,
} from '../src/mobile-bridge.mjs';

function createMockCapacitor(options = {}) {
  const {
    platform = 'web',
    native = false,
    plugins = {},
  } = options;

  const listeners = new Map();

  return {
    Capacitor: {
      getPlatform: () => platform,
      isNativePlatform: () => native,
      isPluginAvailable: (name) =>
        Boolean(plugins[name]),
    },

    plugins,

    listeners,

    addListener(eventName, callback) {
      if (!listeners.has(eventName)) {
        listeners.set(eventName, new Set());
      }

      listeners.get(eventName).add(callback);

      return Promise.resolve({
        remove: async () => {
          listeners.get(eventName)?.delete(callback);
        },
      });
    },

    emit(eventName, payload) {
      const callbacks = listeners.get(eventName);

      if (!callbacks) return;

      for (const callback of callbacks) {
        callback(payload);
      }
    },
  };
}

function createMockPlugin(methods = {}) {
  return Object.freeze({
    ...methods,
  });
}

describe('MedOrbits Mobile Bridge', () => {
  let capacitor;

  beforeEach(() => {
    capacitor = createMockCapacitor();
  });

  describe('Initialization', () => {
    test('creates a mobile bridge instance', () => {
      const bridge = createMobileBridge({
        capacitor,
      });

      assert.ok(bridge);
      assert.equal(typeof bridge, 'object');
    });

    test('provides platform detection methods', () => {
      const bridge = createMobileBridge({
        capacitor,
      });

      assert.equal(
        typeof bridge.getPlatform,
        'function'
      );

      assert.equal(
        typeof bridge.isNative,
        'function'
      );
    });

    test('provides plugin availability checking', () => {
      const bridge = createMobileBridge({
        capacitor,
      });

      assert.equal(
        typeof bridge.isPluginAvailable,
        'function'
      );
    });

    test('rejects missing Capacitor integration', () => {
      assert.throws(
        () => createMobileBridge({
          capacitor: null,
        }),
        /capacitor|required/i
      );
    });
  });

  describe('Platform detection', () => {
    test('detects web platform', () => {
      const bridge = createMobileBridge({
        capacitor: createMockCapacitor({
          platform: 'web',
          native: false,
        }),
      });

      assert.equal(
        bridge.getPlatform(),
        'web'
      );

      assert.equal(
        bridge.isNative(),
        false
      );
    });

    test('detects Android platform', () => {
      const bridge = createMobileBridge({
        capacitor: createMockCapacitor({
          platform: 'android',
          native: true,
        }),
      });

      assert.equal(
        bridge.getPlatform(),
        'android'
      );

      assert.equal(
        bridge.isNative(),
        true
      );
    });

    test('detects iOS platform', () => {
      const bridge = createMobileBridge({
        capacitor: createMockCapacitor({
          platform: 'ios',
          native: true,
        }),
      });

      assert.equal(
        bridge.getPlatform(),
        'ios'
      );

      assert.equal(
        bridge.isNative(),
        true
      );
    });

    test('does not assume that every mobile browser is native', () => {
      const bridge = createMobileBridge({
        capacitor: createMockCapacitor({
          platform: 'web',
          native: false,
        }),
      });

      assert.equal(
        bridge.isNative(),
        false
      );
    });
  });

  describe('Plugin availability', () => {
    test('detects an available plugin', () => {
      const mockCamera = createMockPlugin({
        getPhoto: async () => ({
          webPath: 'blob:test-image',
        }),
      });

      const bridge = createMobileBridge({
        capacitor: createMockCapacitor({
          plugins: {
            Camera: mockCamera,
          },
        }),
      });

      assert.equal(
        bridge.isPluginAvailable('Camera'),
        true
      );
    });

    test('detects an unavailable plugin', () => {
      const bridge = createMobileBridge({
        capacitor,
      });

      assert.equal(
        bridge.isPluginAvailable('Camera'),
        false
      );
    });

    test('handles empty plugin names safely', () => {
      const bridge = createMobileBridge({
        capacitor,
      });

      assert.equal(
        bridge.isPluginAvailable(''),
        false
      );
    });
  });

  describe('Native plugin access', () => {
    test('exposes an available plugin', () => {
      const camera = createMockPlugin({
        getPhoto: async () => ({
          webPath: 'blob:test-image',
        }),
      });

      const bridge = createMobileBridge({
        capacitor: createMockCapacitor({
          platform: 'android',
          native: true,
          plugins: {
            Camera: camera,
          },
        }),
      });

      const plugin = bridge.getPlugin('Camera');

      assert.equal(
        plugin,
        camera
      );
    });

    test('does not expose unavailable plugins as valid plugins', () => {
      const bridge = createMobileBridge({
        capacitor,
      });

      assert.equal(
        bridge.getPlugin('UnavailablePlugin'),
        null
      );
    });

    test('invokes native plugin methods', async () => {
      const camera = createMockPlugin({
        getPhoto: async (options) => ({
          format: options.resultType,
          webPath: 'blob:test-image',
        }),
      });

      const bridge = createMobileBridge({
        capacitor: createMockCapacitor({
          platform: 'android',
          native: true,
          plugins: {
            Camera: camera,
          },
        }),
      });

      const result = await bridge.getPlugin('Camera').getPhoto({
        resultType: 'uri',
      });

      assert.equal(
        result.format,
        'uri'
      );
    });
  });

  describe('Event handling', () => {
    test('registers event listeners', async () => {
      const bridge = createMobileBridge({
        capacitor,
      });

      assert.equal(
        typeof bridge.addListener,
        'function'
      );

      let received = false;

      await bridge.addListener(
        'appStateChange',
        () => {
          received = true;
        }
      );

      capacitor.emit('appStateChange', {
        isActive: true,
      });

      assert.equal(received, true);
    });

    test('passes event payloads to callbacks', async () => {
      const bridge = createMobileBridge({
        capacitor,
      });

      const expected = {
        isActive: false,
      };

      let actual;

      await bridge.addListener(
        'appStateChange',
        (payload) => {
          actual = payload;
        }
      );

      capacitor.emit(
        'appStateChange',
        expected
      );

      assert.deepEqual(
        actual,
        expected
      );
    });

    test('supports multiple listeners for one event', async () => {
      const bridge = createMobileBridge({
        capacitor,
      });

      let firstCalled = false;
      let secondCalled = false;

      await bridge.addListener(
        'appStateChange',
        () => {
          firstCalled = true;
        }
      );

      await bridge.addListener(
        'appStateChange',
        () => {
          secondCalled = true;
        }
      );

      capacitor.emit('appStateChange', {
        isActive: true,
      });

      assert.equal(firstCalled, true);
      assert.equal(secondCalled, true);
    });

    test('supports listener removal', async () => {
      const bridge = createMobileBridge({
        capacitor,
      });

      let calls = 0;

      const listener = await bridge.addListener(
        'appStateChange',
        () => {
          calls += 1;
        }
      );

      await listener.remove();

      capacitor.emit('appStateChange', {
        isActive: true,
      });

      assert.equal(calls, 0);
    });
  });

  describe('Application lifecycle', () => {
    test('supports app state change events', async () => {
      const bridge = createMobileBridge({
        capacitor,
      });

      let state;

      await bridge.addListener(
        'appStateChange',
        (payload) => {
          state = payload.isActive;
        }
      );

      capacitor.emit('appStateChange', {
        isActive: false,
      });

      assert.equal(state, false);
    });

    test('supports foreground application state', async () => {
      const bridge = createMobileBridge({
        capacitor,
      });

      let active;

      await bridge.addListener(
        'appStateChange',
        (payload) => {
          active = payload.isActive;
        }
      );

      capacitor.emit('appStateChange', {
        isActive: true,
      });

      assert.equal(active, true);
    });
  });

  describe('Native and web fallback', () => {
    test('uses web platform when native runtime is unavailable', () => {
      const bridge = createMobileBridge({
        capacitor: createMockCapacitor({
          platform: 'web',
          native: false,
        }),
      });

      assert.equal(
        bridge.getPlatform(),
        'web'
      );
    });

    test('does not claim native availability in a browser', () => {
      const bridge = createMobileBridge({
        capacitor: createMockCapacitor({
          platform: 'web',
          native: false,
        }),
      });

      assert.equal(
        bridge.isNative(),
        false
      );
    });

    test('preserves native platform identity', () => {
      const bridge = createMobileBridge({
        capacitor: createMockCapacitor({
          platform: 'android',
          native: true,
        }),
      });

      assert.equal(
        bridge.getPlatform(),
        'android'
      );
    });
  });

  describe('Error handling', () => {
    test('handles plugin availability failures', () => {
      const brokenCapacitor = {
        Capacitor: {
          getPlatform: () => 'android',
          isNativePlatform: () => true,
          isPluginAvailable: () => {
            throw new Error('Plugin registry unavailable');
          },
        },
      };

      const bridge = createMobileBridge({
        capacitor: brokenCapacitor,
      });

      assert.equal(
        bridge.isPluginAvailable('Camera'),
        false
      );
    });

    test('preserves plugin operation errors', async () => {
      const camera = createMockPlugin({
        getPhoto: async () => {
          throw new Error('Camera permission denied');
        },
      });

      const bridge = createMobileBridge({
        capacitor: createMockCapacitor({
          platform: 'android',
          native: true,
          plugins: {
            Camera: camera,
          },
        }),
      });

      await assert.rejects(
        () => bridge.getPlugin('Camera').getPhoto(),
        /camera permission denied/i
      );
    });

    test('handles missing event callbacks', async () => {
      const bridge = createMobileBridge({
        capacitor,
      });

      await assert.rejects(
        () => bridge.addListener(
          'appStateChange',
          null
        ),
        /callback|listener|function/i
      );
    });
  });

  describe('Global bridge access', () => {
    test('provides a bridge accessor', () => {
      assert.equal(
        typeof getMobileBridge,
        'function'
      );
    });

    test('returns a bridge instance', () => {
      const bridge = getMobileBridge();

      assert.ok(bridge);
      assert.equal(typeof bridge.getPlatform, 'function');
    });
  });

  describe('Security and reliability', () => {
    test('does not expose arbitrary global objects through plugin access', () => {
      const bridge = createMobileBridge({
        capacitor,
      });

      assert.equal(
        bridge.getPlugin('__proto__'),
        null
      );

      assert.equal(
        bridge.getPlugin('constructor'),
        null
      );
    });

    test('does not mutate the supplied Capacitor object', () => {
      const mock = createMockCapacitor({
        platform: 'android',
        native: true,
      });

      const before = Object.keys(mock);

      createMobileBridge({
        capacitor: mock,
      });

      assert.deepEqual(
        Object.keys(mock),
        before
      );
    });
  });
});
