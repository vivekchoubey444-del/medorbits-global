import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');

  const apiTarget =
    env.VITE_API_PROXY_TARGET || 'http://localhost:3000';

  const base = env.VITE_BASE_PATH || '/';

  return {
    base,

    plugins: [
      react(),
    ],

    resolve: {
      alias: {
        '@': path.resolve(__dirname, 'src'),
        '@app': path.resolve(__dirname, 'src/app'),
        '@components': path.resolve(__dirname, 'src/components'),
        '@features': path.resolve(__dirname, 'src/features'),
        '@hooks': path.resolve(__dirname, 'src/hooks'),
        '@services': path.resolve(__dirname, 'src/services'),
        '@utils': path.resolve(__dirname, 'src/utils'),
        '@types': path.resolve(__dirname, 'src/types'),
        '@assets': path.resolve(__dirname, 'src/assets'),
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

    server: {
      host: '0.0.0.0',
      port: 5173,
      strictPort: true,

      proxy: {
        '/api': {
          target: apiTarget,
          changeOrigin: true,
          secure: !apiTarget.startsWith('http://'),
        },

        '/uploads': {
          target: apiTarget,
          changeOrigin: true,
          secure: !apiTarget.startsWith('http://'),
        },
      },
    },

    preview: {
      host: '0.0.0.0',
      port: 4173,
      strictPort: true,
    },

    build: {
      outDir: 'dist',
      emptyOutDir: true,
      sourcemap: mode !== 'production',
      minify: 'esbuild',
      target: 'es2022',

      assetsDir: 'assets',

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

      chunkSizeWarningLimit: 1000,
    },

    esbuild: {
      legalComments: 'none',
    },

    define: {
      __APP_VERSION__: JSON.stringify(
        process.env.npm_package_version || '1.0.0',
      ),
    },
  };
});
