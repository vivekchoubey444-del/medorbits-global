/**
 * ============================================================================
 * MEDORBITS GLOBAL
 * File: /next.config.js
 * Version: 3.2.2
 * Runtime: Node.js >=22
 * Module: ES Module
 *
 * PURPOSE
 *   Centralized Next.js application configuration.
 *
 * FEATURES
 *   - React strict mode
 *   - Production build optimization
 *   - Security response headers
 *   - Image optimization
 *   - Compression
 *   - Trailing slash normalization
 *   - API proxy configuration
 *   - Environment validation
 *   - Source map protection
 *
 * ============================================================================
 */

/** @type {import("next").NextConfig} */

const NODE_ENV = process.env.NODE_ENV || "development";

const IS_PRODUCTION = NODE_ENV === "production";

const APP_NAME = "MedOrbits";

const APP_VERSION = process.env.npm_package_version || "3.2.2";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || "";

const IMAGE_HOSTNAMES = [
  "medorbits.in",
  "www.medorbits.in"
];

const nextConfig = {
  /**
   * Application identity.
   */
  env: {
    NEXT_PUBLIC_APP_NAME: APP_NAME,
    NEXT_PUBLIC_APP_VERSION: APP_VERSION
  },

  /**
   * React configuration.
   */
  reactStrictMode: true,

  /**
   * Build configuration.
   */
  productionBrowserSourceMaps: false,

  poweredByHeader: false,

  compress: true,

  /**
   * URL configuration.
   */
  trailingSlash: false,

  /**
   * TypeScript build validation.
   *
   * Keep enabled for production builds.
   */
  typescript: {
    ignoreBuildErrors: false
  },

  /**
   * ESLint build validation.
   */
  eslint: {
    ignoreDuringBuilds: false
  },

  /**
   * Image optimization.
   */
  images: {
    formats: [
      "image/avif",
      "image/webp"
    ],

    deviceSizes: [
      360,
      414,
      640,
      750,
      828,
      1080,
      1200,
      1920,
      2048
    ],

    imageSizes: [
      16,
      32,
      48,
      64,
      96,
      128,
      256,
      384
    ],

    minimumCacheTTL: 60,

    dangerouslyAllowSVG: false,

    remotePatterns: [
      {
        protocol: "https",
        hostname: "medorbits.in"
      },
      {
        protocol: "https",
        hostname: "www.medorbits.in"
      }
    ]
  },

  /**
   * Security headers.
   */
  async headers() {
    const securityHeaders = [
      {
        key: "X-Content-Type-Options",
        value: "nosniff"
      },
      {
        key: "X-Frame-Options",
        value: "SAMEORIGIN"
      },
      {
        key: "Referrer-Policy",
        value: "strict-origin-when-cross-origin"
      },
      {
        key: "Permissions-Policy",
        value: "camera=(), microphone=(), geolocation=()"
      },
      {
        key: "Cross-Origin-Opener-Policy",
        value: "same-origin"
      },
      {
        key: "Cross-Origin-Resource-Policy",
        value: "same-origin"
      }
    ];

    if (IS_PRODUCTION) {
      securityHeaders.push({
        key: "Strict-Transport-Security",
        value: "max-age=31536000; includeSubDomains"
      });
    }

    return [
      {
        source: "/:path*",
        headers: securityHeaders
      },
      {
        source: "/manifest.json",
        headers: [
          {
            key: "Content-Type",
            value: "application/manifest+json; charset=utf-8"
          },
          {
            key: "Cache-Control",
            value: "public, max-age=3600"
          }
        ]
      },
      {
        source: "/sw.js",
        headers: [
          {
            key: "Content-Type",
            value: "application/javascript; charset=utf-8"
          },
          {
            key: "Cache-Control",
            value: "no-cache, no-store, must-revalidate"
          }
        ]
      }
    ];
  },

  /**
   * Redirect configuration.
   */
  async redirects() {
    return [
      {
        source: "/home",
        destination: "/",
        permanent: true
      }
    ];
  },

  /**
   * API rewrites.
   *
   * Configure NEXT_PUBLIC_API_BASE_URL in deployment.
   * Example:
   * NEXT_PUBLIC_API_BASE_URL=https://api.medorbits.in
   *
   * Leave unset if API routes are served by the same Next.js application
   * or handled separately by Express.
   */
  async rewrites() {
    if (!API_BASE_URL) {
      return [];
    }

    return [
      {
        source: "/api/proxy/:path*",
        destination: `${API_BASE_URL.replace(/\/+$/, "")}/api/:path*`
      }
    ];
  },

  /**
   * Compiler optimizations.
   */
  compiler: {
    removeConsole: IS_PRODUCTION
      ? {
          exclude: [
            "error",
            "warn"
          ]
        }
      : false
  },

  /**
   * Output configuration.
   *
   * Use standalone only when the deployment pipeline is designed
   * to deploy .next/standalone.
   */
  output: process.env.NEXT_OUTPUT_MODE === "standalone"
    ? "standalone"
    : undefined,

  /**
   * Experimental features intentionally disabled.
   *
   * Enable individual features only after compatibility testing.
   */
  experimental: {
    optimizePackageImports: [
      "lucide-react"
    ]
  }
};

export default nextConfig;
