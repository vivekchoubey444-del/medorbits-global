import test, { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';

import {
  createMobileBridge,
  MobileBridgeError,
} from '../src/mobile-bridge.js';

function createMockCapacitor({
  native = false,
  platform = 'web',
  plugins = {},
} = {}) {
  const listeners = new Map();

  return {
    isNativePlatform: () => native,
    getPlatform: () => platform,

    isPluginAvailable: (name) =>
      Object.prototype.hasOwnProperty.call(plugins, name),

    Plugins: plugins,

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
      for (const callback of listeners.get(eventName) ?? []) {
        callback(payload);
      }
    },

    listenerCount(eventName) {
      return listeners.get(eventName)?.size ?? 0;
    },
  };
}

function setupBridge(options = {}) {
  const capacitor = createMockCapacitor(options);

  const bridge = createMobileBridge({
    capacitor,
    windowObject: {
      location: {
        href: 'https://medorbits.in/',
        origin: 'https://medorbits.in',
      },
      open: () => null,
    },
  });

  return {
    bridge,
    capacitor,
  };
}

describe('MedOrbits Mobile Bridge', () => {
  describe('Module exports', () => {
    it('exports createMobileBridge', () => {
      assert.equal(typeof createMobileBridge, 'function');
    });

    it('exports MobileBridgeError', () => {
      assert.equal(typeof MobileBridgeError, 'function');
    });
  });

  describe('Bridge initialization', () => {
    it('creates a bridge instance', () => {
      const { bridge } = setupBridge();

      assert.ok(bridge);
    });

    it('provides platform information', () => {
      const { bridge } = setupBridge({
        native: false,
        platform: 'web',
      });

      assert.equal(bridge.getPlatform(), 'web');
    });

    it('identifies browser environments', () => {
      const { bridge } = setupBridge({
        native: false,
        platform: 'web',
      });

      assert.equal(bridge.isNativePlatform(), false);
      assert.equal(bridge.isWebPlatform(), true);
    });

    it('identifies native iOS environments', () => {
      const { bridge } = setupBridge({
        native: true,
        platform: 'ios',
      });

      assert.equal(bridge.isNativePlatform(), true);
      assert.equal(bridge.isIOS(), true);
      assert.equal(bridge.isAndroid(), false);
    });

    it('identifies native Android environments', () => {
      const { bridge } = setupBridge({
        native: true,
        platform: 'android',
      });

      assert.equal(bridge.isNativePlatform(), true);
      assert.equal(bridge.isAndroid(), true);
      assert.equal(bridge.isIOS(), false);
    });
  });

  describe('Plugin availability', () => {
    it('detects an available plugin', () => {
      const { bridge } = setupBridge({
        plugins: {
          Camera: {},
        },
      });

      assert.equal(
        bridge.isPluginAvailable('Camera'),
        true,
      );
    });

    it('detects an unavailable plugin', () => {
      const { bridge } = setupBridge();

      assert.equal(
        bridge.isPluginAvailable('Camera'),
        false,
      );
    });

    it('does not treat inherited properties as plugins', () => {
      const plugins = Object.create({
        Camera: {},
      });

      const capacitor = createMockCapacitor({
        native: true,
        platform: 'ios',
        plugins,
      });

      const bridge = createMobileBridge({
        capacitor,
        windowObject: {},
      });

      assert.equal(
        bridge.isPluginAvailable('Camera'),
        false,
      );
    });
  });

  describe('Native plugin access', () => {
    it('returns an available plugin', () => {
      const cameraPlugin = {
        getPhoto: async () => ({
          webPath: 'photo-preview',
        }),
      };

      const { bridge } = setupBridge({
        native: true,
        platform: 'ios',
        plugins: {
          Camera: cameraPlugin,
        },
      });

      assert.equal(
        bridge.getPlugin('Camera'),
        cameraPlugin,
      );
    });

    it('rejects access to an unavailable plugin', () => {
      const { bridge } = setupBridge();

      assert.throws(
        () => bridge.getPlugin('Camera'),
        MobileBridgeError,
      );
    });

    it('rejects empty plugin names', () => {
      const { bridge } = setupBridge();

      assert.throws(
        () => bridge.getPlugin(''),
        MobileBridgeError,
      );
    });
  });

  describe('Native capability checks', () => {
    it('reports native capability availability', () => {
      const { bridge } = setupBridge({
        native: true,
        platform: 'ios',
      });

      assert.equal(
        bridge.supportsNativeFeatures(),
        true,
      );
    });

    it('reports browser fallback capability', () => {
      const { bridge } = setupBridge({
        native: false,
        platform: 'web',
      });

      assert.equal(
        bridge.supportsNativeFeatures(),
        false,
      );
    });
  });

  describe('Event subscriptions', () => {
    let bridge;
    let capacitor;

    beforeEach(() => {
      ({ bridge, capacitor } = setupBridge({
        native: true,
        platform: 'ios',
      }));
    });

    it('subscribes to a native event', async () => {
      let received;

      await bridge.addListener(
        'appStateChange',
        (payload) => {
          received = payload;
        },
      );

      capacitor.emit('appStateChange', {
        isActive: true,
      });

      assert.deepEqual(received, {
        isActive: true,
      });
    });

    it('supports removing event listeners', async () => {
      let callCount = 0;

      const listener = await bridge.addListener(
        'appStateChange',
        () => {
          callCount += 1;
        },
      );

      capacitor.emit('appStateChange', {});
      await listener.remove();
      capacitor.emit('appStateChange', {});

      assert.equal(callCount, 1);
    });

    it('supports multiple listeners for one event', async () => {
      let firstCount = 0;
      let secondCount = 0;

      await bridge.addListener('customEvent', () => {
        firstCount += 1;
      });

      await bridge.addListener('customEvent', () => {
        secondCount += 1;
      });

      capacitor.emit('customEvent', {});

      assert.equal(firstCount, 1);
      assert.equal(secondCount, 1);
    });

    it('rejects invalid event callbacks', async () => {
      await assert.rejects(
        bridge.addListener('customEvent', null),
        MobileBridgeError,
      );
    });
  });

  describe('External URL handling', () => {
    it('opens a valid HTTPS URL', async () => {
      let openedURL;

      const { bridge } = setupBridge();

      const result = await bridge.openURL(
        'https://example.com',
        {
          open: (url) => {
            openedURL = url;
            return { closed: false };
          },
        },
      );

      assert.equal(openedURL, 'https://example.com');
      assert.ok(result);
    });

    it('rejects invalid URLs', async () => {
      const { bridge } = setupBridge();

      await assert.rejects(
        bridge.openURL('not-a-url'),
        MobileBridgeError,
      );
    });

    it('rejects JavaScript URLs', async () => {
      const { bridge } = setupBridge();

      await assert.rejects(
        bridge.openURL('javascript:alert(1)'),
        MobileBridgeError,
      );
    });

    it('rejects data URLs', async () => {
      const { bridge } = setupBridge();

      await assert.rejects(
        bridge.openURL('data:text/html,test'),
        MobileBridgeError,
      );
    });

    it('rejects unsupported protocols', async () => {
      const { bridge } = setupBridge();

      await assert.rejects(
        bridge.openURL('ftp://example.com/file'),
        MobileBridgeError,
      );
    });
  });

  describe('Browser fallback', () => {
    it('uses browser fallback when running on web', async () => {
      let openedURL;

      const capacitor = createMockCapacitor({
        native: false,
        platform: 'web',
      });

      const bridge = createMobileBridge({
        capacitor,
        windowObject: {
          open: (url) => {
            openedURL = url;
            return {};
          },
        },
      });

      await bridge.openURL('https://example.com');

      assert.equal(openedURL, 'https://example.com');
    });

    it('does not require native plugins in browser mode', () => {
      const { bridge } = setupBridge({
        native: false,
        platform: 'web',
      });

      assert.equal(bridge.isNativePlatform(), false);
    });
  });

  describe('Platform-specific helpers', () => {
    it('identifies iOS correctly', () => {
      const { bridge } = setupBridge({
        native: true,
        platform: 'ios',
      });

      assert.equal(bridge.isIOS(), true);
    });

    it('identifies Android correctly', () => {
      const { bridge } = setupBridge({
        native: true,
        platform: 'android',
      });

      assert.equal(bridge.isAndroid(), true);
    });

    it('does not identify web as iOS or Android', () => {
      const { bridge } = setupBridge({
        native: false,
        platform: 'web',
      });

      assert.equal(bridge.isIOS(), false);
      assert.equal(bridge.isAndroid(), false);
    });
  });
});
