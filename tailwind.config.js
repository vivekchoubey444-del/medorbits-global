/**
 * ============================================================================
 * MEDORBITS GLOBAL
 * File: /tailwind.config.js
 * Version: 3.2.2
 *
 * PURPOSE
 *   Tailwind CSS compatibility configuration.
 *
 * DESIGN TOKEN SOURCE
 *   /tailwind.json
 *
 * FRAMEWORK
 *   Tailwind CSS 4
 *   Vite 8
 *   React 19
 *
 * MODULE SYSTEM
 *   ES Modules
 *
 * IMPORTANT
 *   Tailwind CSS v4 uses CSS-first configuration.
 *   Load this legacy JavaScript configuration using @config in your CSS.
 * ============================================================================
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * ============================================================================
 * 01. LOAD DESIGN TOKENS
 * ============================================================================
 */

const TOKEN_FILE = fileURLToPath(
  new URL("./tailwind.json", import.meta.url)
);

let tokens;

try {
  tokens = JSON.parse(
    readFileSync(TOKEN_FILE, "utf8")
  );
} catch (error) {
  throw new Error(
    `MedOrbits Tailwind tokens could not be loaded: ${error.message}`
  );
}

/**
 * ============================================================================
 * 02. VALIDATE TOKEN STRUCTURE
 * ============================================================================
 */

const REQUIRED_TOKEN_GROUPS = [
  "colors",
  "typography",
  "spacing",
  "borderRadius",
  "boxShadow",
  "breakpoints"
];

for (const group of REQUIRED_TOKEN_GROUPS) {
  if (
    !tokens[group] ||
    typeof tokens[group] !== "object" ||
    Array.isArray(tokens[group])
  ) {
    throw new Error(
      `Invalid MedOrbits Tailwind token group: ${group}`
    );
  }
}

/**
 * ============================================================================
 * 03. COLOR TOKEN NORMALIZATION
 * ============================================================================
 */

function flattenColors(value, prefix = "") {
  const result = {};

  for (const [key, item] of Object.entries(value)) {
    const name = prefix
      ? `${prefix}-${key}`
      : key;

    if (
      typeof item === "string" &&
      (
        item.startsWith("#") ||
        item.startsWith("rgb") ||
        item.startsWith("hsl") ||
        item.startsWith("oklch") ||
        item.startsWith("var(")
      )
    ) {
      result[name] = item;
      continue;
    }

    if (
      item &&
      typeof item === "object" &&
      !Array.isArray(item)
    ) {
      Object.assign(
        result,
        flattenColors(item, name)
      );
    }
  }

  return result;
}

const colors = flattenColors(tokens.colors);

/**
 * ============================================================================
 * 04. TYPOGRAPHY NORMALIZATION
 * ============================================================================
 */

const typography = tokens.typography;

const fontFamily = typography.fontFamily;

const fontSize = typography.fontSize;

const fontWeight = typography.fontWeight;

const letterSpacing = typography.letterSpacing;

/**
 * ============================================================================
 * 05. THEME EXTENSIONS
 * ============================================================================
 */

const theme = {
  colors,

  fontFamily,

  fontSize,

  fontWeight,

  letterSpacing,

  spacing: tokens.spacing,

  borderRadius: tokens.borderRadius,

  boxShadow: tokens.boxShadow,

  screens: tokens.breakpoints,

  maxWidth: {
    container: tokens.layout?.container || "1280px",
    narrow: tokens.layout?.narrow || "768px",
    wide: tokens.layout?.wide || "1440px"
  },

  transitionDuration: {
    fast: tokens.transitions?.fast || "150ms",
    normal: tokens.transitions?.normal || "250ms",
    slow: tokens.transitions?.slow || "400ms"
  },

  transitionTimingFunction: {
    medorbits:
      tokens.transitions?.easing ||
      "cubic-bezier(0.4, 0, 0.2, 1)"
  },

  zIndex: tokens.zIndex || {},

  extend: {}
};

/**
 * ============================================================================
 * 06. TAILWIND CONFIGURATION
 * ============================================================================
 */

const config = {
  darkMode: "class",

  theme,

  corePlugins: {
    preflight: true
  }
};

/**
 * ============================================================================
 * 07. EXPORT
 * ============================================================================
 */

export default config;
