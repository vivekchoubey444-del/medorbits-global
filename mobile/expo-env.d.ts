/// <reference types="node" />

/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: /mobile/expo-env.d.ts
 * Version: 3.2.2
 *
 * Purpose:
 *   Optional Expo environment type declarations.
 *
 * Architecture:
 *   Primary mobile framework: Capacitor 7
 *   Expo runtime: Not enabled by default.
 *
 * IMPORTANT:
 *   This file does not install Expo or enable Expo functionality.
 * =============================================================================
 */

/**
 * Expo environment variables are available only if Expo is introduced.
 *
 * Public Expo variables must use the EXPO_PUBLIC_ prefix.
 * Never expose private API keys, passwords or server secrets.
 */
declare namespace NodeJS {
  interface ProcessEnv {
    readonly EXPO_PUBLIC_APP_NAME?: string;

    readonly EXPO_PUBLIC_APP_VERSION?: string;

    readonly EXPO_PUBLIC_API_BASE_URL?: string;

    readonly EXPO_PUBLIC_APP_ENV?: 
      | 'development'
      | 'staging'
      | 'production';

    readonly EXPO_PUBLIC_ENABLE_LOGGING?: 
      | 'true'
      | 'false';

    readonly EXPO_PUBLIC_ENABLE_ANALYTICS?: 
      | 'true'
      | 'false';
  }
}

/**
 * Expo environment variables are optional.
 * Capacitor remains the authoritative mobile runtime.
 */
export {};
