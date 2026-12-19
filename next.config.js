/**
 * ============================================================================
 * MEDORBITS GLOBAL
 * File: /next.config.js
 * Version: 5.0.0
 * Project Version: 3.2.3
 * Policy: MO-NEXT-CONFIG-001
 *
 * Runtime:
 *   Node.js ^22.19.0 || ^24.0.0 || >=26.0.0
 *   npm >=10.9.0
 *
 * Module: ES Module
 *
 * PURPOSE
 *   Centralized Next.js application configuration.
 *
 * FEATURES
 *   - React strict mode
 *   - Production build optimization
 *   - Security response headers
 *   - Restricted remote image optimization
 *   - Compression
 *   - Trailing slash normalization
 *   - Optional API proxy configuration
 *   - API URL validation
 *   - Source map protection
 *   - Optional standalone deployment
 *
 * SECURITY
 *   - No embedded credentials.
 *   - No unrestricted remote image domains.
 *   - Production API URLs require HTTPS.
 *   - Production source maps disabled.
 *   - Security headers applied globally.
 *
 * ============================================================================
 */

/** @type {import("next").NextConfig} */

const NODE_ENV = process.env.NODE_ENV || 'development';

const IS_PRODUCTION = NODE_ENV === 'production';

const APP_NAME = 'MedOrbits';

const APP_VERSION =
  process.env.npm_package_version ||
  process.env.APP_VERSION ||
  '3.2.3';

const API_BASE_URL =
  process.env.API_INTERNAL_BASE_URL ||
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  '';

const NEXT_OUTPUT_MODE = process.env.NEXT_OUTPUT_MODE || 'default';

const HSTS_INCLUDE_SUBDOMAINS =
  process.env.HSTS_INCLUDE_SUBDOMAINS === 'true';

const IMAGE_HOSTNAMES = Object.freeze([
  'medorbits.in',
  'www.medorbits.in',
]);

/**
 * Validate application configuration.
 */
function validateConfiguration() {
  if (!['default', 'standalone'].includes(NEXT_OUTPUT_MODE)) {
    throw new Error(
      'Invalid NEXT_OUTPUT_MODE. Supported values: default, standalone.',
    );
  }

  if (!/^\d+\.\d+\.\d+(?:[-+][\w.-]+)?$/.test(APP_VERSION)) {
    throw new Error('Invalid MedOrbits application version.');
  }

  if (!API_BASE_URL) {
    return;
  }

  let parsed;

  try {
    parsed = new URL(API_BASE_URL);
  } catch {
    throw new Error('API base URL must be a valid absolute URL.');
  }

  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error('API base URL must use HTTP or HTTPS.');
  }

  if (parsed.username || parsed.password) {
    throw new Error('API base URL must not contain credentials.');
  }

  if (parsed.search || parsed.hash) {
    throw new Error('API base URL must not contain query parameters or fragments.');
  }

  if (IS_PRODUCTION && parsed.protocol !== 'https:') {
    throw new Error('Production API base URL must use HTTPS.');
  }
}

validateConfiguration();

/**
 * Global security headers.
 */
const securityHeaders = [
  {
    key: 'X-Content-Type-Options',
    value: 'nosniff',
  },
  {
    key: 'X-Frame-Options',
    value: 'SAMEORIGIN',
  },
  {
    key: 'Referrer-Policy',
    value: 'strict-origin-when-cross-origin',
  },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=(self)',
  },
  {
    key: 'Cross-Origin-Opener-Policy',
    value: 'same-origin',
  },
];

/**
 * Production-only security headers.
 */
if (IS_PRODUCTION) {
  securityHeaders.push({
    key: 'Strict-Transport-Security',
    value: [
      'max-age=31536000',
      ...(HSTS_INCLUDE_SUBDOMAINS ? ['includeSubDomains'] : []),
    ].join('; '),
  });
}

/**
 * Next.js configuration.
 */
const nextConfig = {
  /**
   * Application identity.
   *
   * Only public, non-sensitive values belong here.
   */
  env: {
    NEXT_PUBLIC_APP_NAME: APP_NAME,
    NEXT_PUBLIC_APP_VERSION: APP_VERSION,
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
   */
  typescript: {
    ignoreBuildErrors: false,
  },

  /**
   * ESLint build validation.
   */
  eslint: {
    ignoreDuringBuilds: false,
  },

  /**
   * Image optimization.
   */
  images: {
    formats: ['image/avif', 'image/webp'],

    deviceSizes: [
      360,
      414,
      640,
      750,
      828,
      1080,
      1200,
      1920,
      2048,
    ],

    imageSizes: [
      16,
      32,
      48,
      64,
      96,
      128,
      256,
      384,
    ],

    minimumCacheTTL: 60,

    dangerouslyAllowSVG: false,

    remotePatterns: IMAGE_HOSTNAMES.map((hostname) => ({
      protocol: 'https',
      hostname,
      pathname: '/**',
    })),
  },

  /**
   * Security response headers.
   */
  async headers() {
    return [
      {
        source: '/:path*',
        headers: securityHeaders,
      },
      {
        source: '/manifest.json',
        headers: [
          {
            key: 'Content-Type',
            value: 'application/manifest+json; charset=utf-8',
          },
          {
            key: 'Cache-Control',
            value: 'public, max-age=3600',
          },
        ],
      },
      {
        source: '/sw.js',
        headers: [
          {
            key: 'Content-Type',
            value: 'application/javascript; charset=utf-8',
          },
          {
            key: 'Cache-Control',
            value: 'no-cache, no-store, must-revalidate',
          },
        ],
      },
    ];
  },

  /**
   * Redirect configuration.
   */
  async redirects() {
    return [
      {
        source: '/home',
        destination: '/',
        permanent: true,
      },
    ];
  },

  /**
   * API proxy configuration.
   *
   * Preferred server-side variable:
   * API_INTERNAL_BASE_URL=https://api.medorbits.in
   *
   * Backward-compatible variable:
   * NEXT_PUBLIC_API_BASE_URL=https://api.medorbits.in
   *
   * The configured URL must identify the API origin, not include /api.
   */
  async rewrites() {
    if (!API_BASE_URL) {
      return [];
    }

    const apiOrigin = API_BASE_URL.replace(/\/+$/, '');

    return [
      {
        source: '/api/proxy/:path*',
        destination: `${apiOrigin}/api/:path*`,
      },
    ];
  },

  /**
   * Compiler optimizations.
   */
  compiler: {
    removeConsole: IS_PRODUCTION
      ? {
          exclude: ['error', 'warn'],
        }
      : false,
  },

  /**
   * Deployment output.
   */
  ...(NEXT_OUTPUT_MODE === 'standalone'
    ? {
        output: 'standalone',
      }
    : {}),

  /**
   * Experimental optimizations.
   *
   * Verify compatibility with the installed Next.js version.
   */
  experimental: {
    optimizePackageImports: ['lucide-react'],
  },
};

export default nextConfig;
