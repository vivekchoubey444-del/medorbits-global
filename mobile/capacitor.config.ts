import type { CapacitorConfig } from '@capacitor/cli';

/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: /mobile/capacitor.config.ts
 * Version: 3.2.2
 *
 * Framework: Capacitor 7
 * Platforms: Android / iOS
 * Bundle ID: com.medorbits.global
 * Web Directory: www
 * =============================================================================
 */

const config: CapacitorConfig = {
  appId: 'com.medorbits.global',

  appName: 'MedOrbits',

  webDir: 'www',

  bundledWebRuntime: false,

  loggingBehavior: 'none',

  backgroundColor: '#F5EBD8',

  server: {
    androidScheme: 'https',
    iosScheme: 'capacitor',
    cleartext: false
  },

  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false
  },

  ios: {
    contentInset: 'automatic',
    preferredContentMode: 'mobile',
    allowsLinkPreview: false,
    scrollEnabled: true,
    initialFocus: false
  },

  plugins: {
    SplashScreen: {
      launchShowDuration: 2000,
      launchAutoHide: true,
      backgroundColor: '#162D25',
      showSpinner: false,
      androidSpinnerStyle: 'small',
      iosSpinnerStyle: 'small',
      splashFullScreen: true,
      splashImmersive: false
    },

    StatusBar: {
      style: 'DARK',
      backgroundColor: '#F5EBD8',
      overlaysWebView: false
    },

    Keyboard: {
      resize: 'native',
      style: 'LIGHT',
      resizeOnFullScreen: true
    }
  }
};

export default config;
