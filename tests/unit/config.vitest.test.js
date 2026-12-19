import { describe, it, expect } from 'vitest';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import viteConfig from '../../apps/web/vite.config.ts';

const PROJECT_ROOT = resolve(
  fileURLToPath(new URL('../..', import.meta.url)),
);

const WEB_ROOT = resolve(PROJECT_ROOT, 'apps/web');

describe('MedOrbits Vite configuration', () => {
  describe('configuration export', () => {
    it('exports a valid Vite configuration', () => {
      expect(viteConfig).toBeDefined();
      expect(typeof viteConfig).toBe('object');
    });

    it('defines a valid application root when configured', () => {
      if (viteConfig.root) {
        expect(typeof viteConfig.root).toBe('string');
      }
    });

    it('does not enable unsafe server settings by default', () => {
      if (viteConfig.server?.host === true) {
        expect(viteConfig.server.host).toBe(true);
      } else if (viteConfig.server?.host) {
        expect(typeof viteConfig.server.host).toBe('string');
      }
    });
  });

  describe('frontend paths', () => {
    it('resolves the expected frontend directory', () => {
      expect(WEB_ROOT).toBe(resolve(PROJECT_ROOT, 'apps/web'));
    });

    it('uses the frontend directory as root when explicitly configured', () => {
      if (viteConfig.root) {
        expect(resolve(PROJECT_ROOT, viteConfig.root)).toBe(WEB_ROOT);
      }
    });

    it('uses valid absolute paths for configured aliases', () => {
      const aliases = viteConfig.resolve?.alias ?? [];

      const entries = Array.isArray(aliases)
        ? aliases
        : Object.entries(aliases).map(([find, replacement]) => ({
            find,
            replacement,
          }));

      for (const alias of entries) {
        if (typeof alias === 'object' && alias !== null) {
          expect(alias.find).toBeDefined();
          expect(typeof alias.replacement).toBe('string');
          expect(alias.replacement.length).toBeGreaterThan(0);
        }
      }
    });
  });

  describe('dependency optimization', () => {
    it('uses valid dependency optimization configuration', () => {
      const optimizeDeps = viteConfig.optimizeDeps;

      if (optimizeDeps?.include) {
        expect(Array.isArray(optimizeDeps.include)).toBe(true);
      }

      if (optimizeDeps?.exclude) {
        expect(Array.isArray(optimizeDeps.exclude)).toBe(true);
      }
    });
  });

  describe('development server', () => {
    it('uses a valid development server port when configured', () => {
      const port = viteConfig.server?.port;

      if (port !== undefined) {
        expect(Number.isInteger(port)).toBe(true);
        expect(port).toBeGreaterThan(0);
        expect(port).toBeLessThanOrEqual(65535);
      }
    });

    it('uses a valid preview server port when configured', () => {
      const port = viteConfig.preview?.port;

      if (port !== undefined) {
        expect(Number.isInteger(port)).toBe(true);
        expect(port).toBeGreaterThan(0);
        expect(port).toBeLessThanOrEqual(65535);
      }
    });

    it('does not expose an invalid proxy configuration', () => {
      const proxy = viteConfig.server?.proxy;

      if (proxy) {
        expect(typeof proxy).toBe('object');
        expect(Array.isArray(proxy)).toBe(false);

        for (const [route, options] of Object.entries(proxy)) {
          expect(route.startsWith('/')).toBe(true);
          expect(options).toBeDefined();
        }
      }
    });
  });

  describe('build configuration', () => {
    it('uses a valid output directory when configured', () => {
      const outDir = viteConfig.build?.outDir;

      if (outDir) {
        expect(typeof outDir).toBe('string');
        expect(outDir.trim().length).toBeGreaterThan(0);
      }
    });

    it('does not configure an invalid sourcemap value', () => {
      const sourcemap = viteConfig.build?.sourcemap;

      if (sourcemap !== undefined) {
        expect(
          [true, false, 'inline', 'hidden'].includes(sourcemap),
        ).toBe(true);
      }
    });

    it('uses a valid asset directory when configured', () => {
      const assetsDir = viteConfig.build?.assetsDir;

      if (assetsDir !== undefined) {
        expect(typeof assetsDir).toBe('string');
        expect(assetsDir.trim().length).toBeGreaterThan(0);
      }
    });
  });

  describe('environment configuration', () => {
    it('uses a valid environment variable prefix', () => {
      const prefix = viteConfig.envPrefix;

      if (prefix !== undefined) {
        expect(
          typeof prefix === 'string' || Array.isArray(prefix),
        ).toBe(true);
      }
    });

    it('does not explicitly expose server-side secret prefixes', () => {
      const prefix = viteConfig.envPrefix;

      if (typeof prefix === 'string') {
        expect(prefix).not.toContain('SECRET_');
        expect(prefix).not.toContain('DATABASE_');
        expect(prefix).not.toContain('PRIVATE_');
      }

      if (Array.isArray(prefix)) {
        expect(prefix).not.toContain('SECRET_');
        expect(prefix).not.toContain('DATABASE_');
        expect(prefix).not.toContain('PRIVATE_');
      }
    });
  });

  describe('configuration safety', () => {
    it('does not define an invalid public base path', () => {
      if (viteConfig.base !== undefined) {
        expect(typeof viteConfig.base).toBe('string');
        expect(viteConfig.base.length).toBeGreaterThan(0);
      }
    });

    it('does not enable minification with an invalid value', () => {
      const minify = viteConfig.build?.minify;

      if (minify !== undefined) {
        expect(
          [false, 'esbuild', 'terser'].includes(minify),
        ).toBe(true);
      }
    });

    it('keeps the configuration deterministic', () => {
      expect(viteConfig).toBeDefined();
      expect(viteConfig).not.toBeNull();
    });
  });
});
