/**
 * ============================================================================
 * MEDORBITS GLOBAL
 * File: /vite.config.ts
 * Version: 3.2.2
 * Configuration Revision: 2.0.0
 *
 * PURPOSE
 *   Centralized Vite frontend and Cloudflare integration configuration.
 *
 * RUNTIME
 *   Node.js >=22.19.0
 *   npm >=10.9.0
 *
 * TECHNOLOGY
 *   - Vite 8
 *   - React 19
 *   - React SWC
 *   - Tailwind CSS 4
 *   - Cloudflare Workers
 *   - ES Modules
 *
 * CONFIGURATION AUTHORITY
 *   package.json
 *   vite.config.ts
 *   wrangler.jsonc
 *
 * ============================================================================
 */

import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

import { defineConfig, loadEnv } from "vite";

import react from "@vitejs/plugin-react-swc";
import tailwindcss from "@tailwindcss/vite";
import { cloudflare } from "@cloudflare/vite-plugin";

/**
 * ============================================================================
 * 01. PROJECT ROOT
 * ============================================================================
 */

const ROOT_DIR = fileURLToPath(
  new URL(".", import.meta.url)
);

const SOURCE_DIR = resolve(ROOT_DIR, "src");

/**
 * ============================================================================
 * 02. ENVIRONMENT HELPERS
 * ============================================================================
 */

function readBoolean(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value.trim() === "") {
    return fallback;
  }

  return value.toLowerCase() === "true";
}

function validatePort(value: string | undefined, fallback: number): number {
  if (value === undefined || value.trim() === "") {
    return fallback;
  }

  const port = Number(value);

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("VITE_PORT must be an integer between 1 and 65535.");
  }

  return port;
}

/**
 * ============================================================================
 * 03. VITE CONFIGURATION
 * ============================================================================
 */

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ROOT_DIR, "");

  const isProduction = mode === "production";

  const port = validatePort(
    env.VITE_PORT,
    5173
  );

  const host = env.VITE_HOST || "127.0.0.1";

  const openBrowser = readBoolean(
    env.VITE_OPEN,
    false
  );

  const enableSourceMaps = readBoolean(
    env.VITE_SOURCEMAP,
    !isProduction
  );

  /**
   * Validate the public API URL without exposing private credentials.
   */
  const apiBaseUrl = env.VITE_API_BASE_URL;

  if (apiBaseUrl) {
    let parsedApiUrl: URL;

    try {
      parsedApiUrl = new URL(apiBaseUrl);
    } catch {
      throw new Error(
        "VITE_API_BASE_URL must be a valid absolute URL."
      );
    }

    if (
      !["http:", "https:"].includes(parsedApiUrl.protocol)
    ) {
      throw new Error(
        "VITE_API_BASE_URL must use HTTP or HTTPS."
      );
    }
  }

  return {
    /**
     * ========================================================================
     * 04. APPLICATION IDENTITY
     * ========================================================================
     */

    root: ROOT_DIR,

    base: "/",

    publicDir: resolve(ROOT_DIR, "public"),

    /**
     * ========================================================================
     * 05. PLUGINS
     * ========================================================================
     *
     * Framework plugins are registered before Cloudflare integration.
     */

    plugins: [
      react(),

      tailwindcss(),

      cloudflare()
    ],

    /**
     * ========================================================================
     * 06. MODULE RESOLUTION
     * ========================================================================
     */

    resolve: {
      alias: {
        "@": SOURCE_DIR,
        "@components": resolve(SOURCE_DIR, "components"),
        "@pages": resolve(SOURCE_DIR, "pages"),
        "@assets": resolve(SOURCE_DIR, "assets"),
        "@styles": resolve(SOURCE_DIR, "styles"),
        "@services": resolve(SOURCE_DIR, "services"),
        "@utils": resolve(SOURCE_DIR, "utils"),
        "@hooks": resolve(SOURCE_DIR, "hooks"),
        "@config": resolve(ROOT_DIR, "config")
      },

      extensions: [
        ".mjs",
        ".js",
        ".mts",
        ".ts",
        ".jsx",
        ".tsx",
        ".json"
      ]
    },

    /**
     * ========================================================================
     * 07. ENVIRONMENT VARIABLES
     * ========================================================================
     *
     * Only VITE_-prefixed values are exposed to frontend code.
     * Never place credentials or private keys in VITE_ variables.
     */

    envPrefix: "VITE_",

    define: {
      __MEDORBITS_APP_NAME__: JSON.stringify("MedOrbits"),
      __MEDORBITS_VERSION__: JSON.stringify(
        env.VITE_APP_VERSION || "3.2.2"
      ),
      __MEDORBITS_BUILD_MODE__: JSON.stringify(mode)
    },

    /**
     * ========================================================================
     * 08. DEVELOPMENT SERVER
     * ========================================================================
     */

    server: {
      host,

      port,

      strictPort: true,

      open: openBrowser,

      cors: false,

      headers: {
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "strict-origin-when-cross-origin"
      },

      watch: {
        ignored: [
          "**/node_modules/**",
          "**/.git/**",
          "**/.wrangler/**",
          "**/dist/**",
          "**/build/**",
          "**/coverage/**",
          "**/reports/**",
          "**/logs/**"
        ]
      }
    },

    /**
     * ========================================================================
     * 09. PREVIEW SERVER
     * ========================================================================
     */

    preview: {
      host: "127.0.0.1",

      port: 4173,

      strictPort: true,

      open: false,

      cors: false
    },

    /**
     * ========================================================================
     * 10. BUILD CONFIGURATION
     * ========================================================================
     */

    build: {
      target: "es2022",

      sourcemap: enableSourceMaps,

      manifest: true,

      cssCodeSplit: true,

      assetsInlineLimit: 4096,

      reportCompressedSize: true,

      chunkSizeWarningLimit: 1000,

      emptyOutDir: true
    },

    /**
     * ========================================================================
     * 11. CSS CONFIGURATION
     * ========================================================================
     */

    css: {
      devSourcemap: !isProduction,

      transformer: "postcss"
    },

    /**
     * ========================================================================
     * 12. DEPENDENCY OPTIMIZATION
     * ========================================================================
     */

    optimizeDeps: {
      include: [
        "react",
        "react-dom",
        "react/jsx-runtime"
      ],

      exclude: [
        "@cloudflare/vite-plugin"
      ]
    },

    /**
     * ========================================================================
     * 13. WORKER AND APPLICATION ENVIRONMENT
     * ========================================================================
     */

    appType: "spa",

    clearScreen: !env.VITE_VERBOSE,

    logLevel: env.VITE_VERBOSE === "true"
      ? "info"
      : "warn",

    /**
     * ========================================================================
     * 14. BUILD SAFETY
     * ========================================================================
     */

    esbuild: {
      legalComments: "none"
    }
  };
});
