/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: apps/web/vite.config.ts
 * Version: 1.0.0
 *
 * Purpose:
 *   Frontend development and production build configuration.
 *
 * Technology:
 *   Vite 7
 *   React 19
 *   TypeScript 5.9+
 *   Node.js 22+
 *
 * Features:
 *   - React Fast Refresh
 *   - TypeScript path aliases
 *   - Backend API proxy
 *   - Production asset optimization
 *   - Environment-specific configuration
 *   - Build chunk separation
 *   - Source map controls
 * =============================================================================
 */

import { defineConfig, loadEnv } from 'vite';

import react from '@vitejs/plugin-react';

import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, __dirname, 'VITE_');

  const isProduction = mode === 'production';

  const apiTarget =
    env.VITE_API_BASE_URL || 'http://localhost:5000/api';

  return {
    // -------------------------------------------------------------------------
    // Application root
    // -------------------------------------------------------------------------

    root: __dirname,

    base: '/',

    // -------------------------------------------------------------------------
    // Plugins
    // -------------------------------------------------------------------------

    plugins: [
      react({
        jsxRuntime: 'automatic',
      }),
    ],

    // -------------------------------------------------------------------------
    // Environment variables
    // -------------------------------------------------------------------------

    envPrefix: 'VITE_',

    envDir: __dirname,

    // -------------------------------------------------------------------------
    // Module resolution
    // -------------------------------------------------------------------------

    resolve: {
      alias: {
        '@': resolve(__dirname, 'src'),

        '@app': resolve(__dirname, 'src/app'),
        '@assets': resolve(__dirname, 'src/assets'),
        '@components': resolve(__dirname, 'src/components'),
        '@config': resolve(__dirname, 'src/config'),
        '@features': resolve(__dirname, 'src/features'),
        '@hooks': resolve(__dirname, 'src/hooks'),
        '@layouts': resolve(__dirname, 'src/layouts'),
        '@pages': resolve(__dirname, 'src/pages'),
        '@routes': resolve(__dirname, 'src/routes'),
        '@services': resolve(__dirname, 'src/services'),
        '@styles': resolve(__dirname, 'src/styles'),
        '@types': resolve(__dirname, 'src/types'),
        '@utils': resolve(__dirname, 'src/utils'),
      },

      extensions: [
        '.mjs',
        '.js',
        '.mts',
        '.ts',
        '.jsx',
        '.tsx',
        '.json',
      ],
    },

    // -------------------------------------------------------------------------
    // Development server
    // -------------------------------------------------------------------------

    server: {
      host: '0.0.0.0',

      port: 5173,

      strictPort: true,

      open: false,

      cors: false,

      headers: {
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'strict-origin-when-cross-origin',
      },

      proxy: {
        '/api': {
          target: apiTarget.replace(/\/api\/?$/, ''),
          changeOrigin: true,
          secure: isProduction,
          rewrite: (path) => path,
        },
      },

      watch: {
        ignored: [
          '**/node_modules/**',
          '**/dist/**',
          '**/coverage/**',
        ],
      },
    },

    // -------------------------------------------------------------------------
    // Preview server
    // -------------------------------------------------------------------------

    preview: {
      host: '0.0.0.0',
      port: 4173,
      strictPort: true,
      open: false,
    },

    // -------------------------------------------------------------------------
    // CSS configuration
    // -------------------------------------------------------------------------

    css: {
      devSourcemap: !isProduction,

      modules: {
        localsConvention: 'camelCaseOnly',
      },
    },

    // -------------------------------------------------------------------------
    // Dependency optimization
    // -------------------------------------------------------------------------

    optimizeDeps: {
      include: [
        'react',
        'react-dom',
        'react-router-dom',
        'axios',
        'zod',
        'lucide-react',
      ],
    },

    // -------------------------------------------------------------------------
    // Production build
    // -------------------------------------------------------------------------

    build: {
      outDir: 'dist',

      emptyOutDir: true,

      sourcemap: !isProduction,

      minify: 'esbuild',

      target: 'es2022',

      cssCodeSplit: true,

      assetsDir: 'assets',

      chunkSizeWarningLimit: 700,

      reportCompressedSize: true,

      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) {
              return undefined;
            }

            if (
              id.includes('/react/') ||
              id.includes('/react-dom/') ||
              id.includes('/scheduler/')
            ) {
              return 'react-vendor';
            }

            if (id.includes('/react-router-dom/')) {
              return 'router-vendor';
            }

            if (id.includes('/lucide-react/')) {
              return 'icons-vendor';
            }

            if (id.includes('/axios/')) {
              return 'http-vendor';
            }

            return undefined;
          },
        },
      },
    },

    // -------------------------------------------------------------------------
    // JSON and asset handling
    // -------------------------------------------------------------------------

    json: {
      namedExports: true,
      stringify: 'auto',
    },

    assetsInclude: [
      '**/*.webp',
      '**/*.avif',
      '**/*.woff',
      '**/*.woff2',
      '**/*.pdf',
    ],

    // -------------------------------------------------------------------------
    // Public directory
    // -------------------------------------------------------------------------

    publicDir: 'public',

    // -------------------------------------------------------------------------
    // Logging
    // -------------------------------------------------------------------------

    logLevel: isProduction ? 'warn' : 'info',

    clearScreen: false,
  };
});
