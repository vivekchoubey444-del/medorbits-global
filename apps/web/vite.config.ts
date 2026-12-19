/// <reference types="node" />

import { defineConfig, loadEnv, type UserConfig } from 'vite';
import react from '@vitejs/plugin-react';

import path from 'node:path';
import { fileURLToPath } from 'node:url';

// =============================================================================
// MEDORBITS GLOBAL
// File: apps/web/vite.config.ts
// Version: 1.0.0
//
// Frontend: React + TypeScript + Vite
// Runtime: Node.js >=20
// =============================================================================

const CONFIG_DIR = path.dirname(
  fileURLToPath(import.meta.url),
);

const DEFAULT_API_TARGET = 'http://localhost:3000';
const DEFAULT_BASE_PATH = '/';

const DEFAULT_DEV_PORT = 5173;
const DEFAULT_PREVIEW_PORT = 4173;

const CHUNK_SIZE_WARNING_LIMIT = 1000;

function normalizeBasePath(value: string): string {
  const trimmed = value.trim();

  if (!trimmed) {
    return DEFAULT_BASE_PATH;
  }

  if (
    trimmed.includes('\\') ||
    trimmed.includes('?') ||
    trimmed.includes('#')
  ) {
    throw new Error(
      'VITE_BASE_PATH must be a valid URL pathname.',
    );
  }

  const normalized = trimmed.startsWith('/')
    ? trimmed
    : `/${trimmed}`;

  return normalized.endsWith('/')
    ? normalized
    : `${normalized}/`;
}

function validateApiTarget(value: string): string {
  let target: URL;

  try {
    target = new URL(value);
  } catch {
    throw new Error(
      `Invalid VITE_API_PROXY_TARGET: ${value}`,
    );
  }

  if (!['http:', 'https:'].includes(target.protocol)) {
    throw new Error(
      'VITE_API_PROXY_TARGET must use HTTP or HTTPS.',
    );
  }

  if (target.username || target.password) {
    throw new Error(
      'Do not include credentials in VITE_API_PROXY_TARGET.',
    );
  }

  if (target.search || target.hash) {
    throw new Error(
      'VITE_API_PROXY_TARGET must not contain query parameters or fragments.',
    );
  }

  return target.origin;
}

function createAliases(): Record<string, string> {
  const sourceDirectory = path.resolve(
    CONFIG_DIR,
    'src',
  );

  return {
    '@': sourceDirectory,
    '@app': path.resolve(sourceDirectory, 'app'),
    '@components': path.resolve(sourceDirectory, 'components'),
    '@features': path.resolve(sourceDirectory, 'features'),
    '@hooks': path.resolve(sourceDirectory, 'hooks'),
    '@services': path.resolve(sourceDirectory, 'services'),
    '@utils': path.resolve(sourceDirectory, 'utils'),
    '@types': path.resolve(sourceDirectory, 'types'),
    '@assets': path.resolve(sourceDirectory, 'assets'),
  };
}

export default defineConfig(({ mode }): UserConfig => {
  const env = loadEnv(
    mode,
    CONFIG_DIR,
    'VITE_',
  );

  const apiTarget = validateApiTarget(
    env.VITE_API_PROXY_TARGET || DEFAULT_API_TARGET,
  );

  const base = normalizeBasePath(
    env.VITE_BASE_PATH || DEFAULT_BASE_PATH,
  );

  const isProduction = mode === 'production';

  const appVersion =
    process.env.npm_package_version || '1.0.0';

  return {
    root: CONFIG_DIR,

    base,

    plugins: [
      react(),
    ],

    resolve: {
      alias: createAliases(),

      extensions: [
        '.mjs',
        '.js',
        '.mts',
        '.ts',
        '.jsx',
        '.tsx',
        '.json',
      ],

      dedupe: [
        'react',
        'react-dom',
      ],
    },

    server: {
      host: '0.0.0.0',
      port: DEFAULT_DEV_PORT,
      strictPort: true,

      proxy: {
        '/api': {
          target: apiTarget,
          changeOrigin: true,
          secure: apiTarget.startsWith('https://'),
        },

        '/uploads': {
          target: apiTarget,
          changeOrigin: true,
          secure: apiTarget.startsWith('https://'),
        },
      },
    },

    preview: {
      host: '0.0.0.0',
      port: DEFAULT_PREVIEW_PORT,
      strictPort: true,
    },

    build: {
      outDir: path.resolve(CONFIG_DIR, 'dist'),

      emptyOutDir: true,

      sourcemap: !isProduction,

      minify: 'esbuild',

      target: 'es2022',

      assetsDir: 'assets',

      cssCodeSplit: true,

      rollupOptions: {
        output: {
          manualChunks: {
            'react-vendor': [
              'react',
              'react-dom',
              'react-router-dom',
            ],
          },
        },
      },

      chunkSizeWarningLimit: CHUNK_SIZE_WARNING_LIMIT,
    },

    esbuild: {
      legalComments: 'none',
    },

    define: {
      __APP_VERSION__: JSON.stringify(appVersion),
    },
  };
});
