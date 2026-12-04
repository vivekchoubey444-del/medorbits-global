
/**
 * MedOrbits -- Commitlint Configuration
 * File: commitlint.config.js
 * Configuration revision: 2.0.0
 * Release target: 3.0.0
 *
 * Purpose:
 * Enforce Conventional Commit messages for consistent changelogs,
 * release automation, and readable Git history.
 *
 * Requirements:
 * npm install --save-dev @commitlint/cli @commitlint/config-conventional
 *
 * Compatibility:
 * Node.js >= 22
 * package.json: "type": "module"
 */

export default {
  extends: ['@commitlint/config-conventional'],

  rules: {
    // Allowed commit types.
    'type-enum': [
      2,
      'always',
      [
        'feat',
        'fix',
        'docs',
        'style',
        'refactor',
        'perf',
        'test',
        'build',
        'ci',
        'chore',
        'revert',
        'security'
      ]
    ],

    // Type validation.
    'type-empty': [2, 'never'],
    'type-case': [2, 'always', 'lower-case'],

    // Subject validation.
    'subject-empty': [2, 'never'],
    'subject-case': [0],
    'subject-full-stop': [2, 'never'],
    'subject-min-length': [2, 'always', 8],
    'subject-max-length': [2, 'always', 100],

    // Header validation.
    'header-max-length': [2, 'always', 120],

    // Scope validation.
    'scope-empty': [0],
    'scope-case': [2, 'always', 'lower-case'],
    'scope-min-length': [2, 'always', 2],
    'scope-max-length': [2, 'always', 30],

    // Body validation.
    'body-leading-blank': [2, 'always'],
    'body-max-line-length': [2, 'always', 120],

    // Footer validation.
    'footer-leading-blank': [2, 'always'],
    'footer-max-line-length': [2, 'always', 120],

    // Breaking changes.
    // Conventional Commits permits either the ! marker or a
    // BREAKING CHANGE footer. Do not require both.
    'breaking-change-exclamation-mark': [0]
  }
};
