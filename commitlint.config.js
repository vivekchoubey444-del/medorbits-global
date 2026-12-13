/**
 * =============================================================================
 * MEDORBITS -- COMMITLINT CONFIGURATION
 * File: /commitlint.config.js
 * Project version: 3.0.4
 * Configuration revision: 3.1.0
 *
 * PURPOSE:
 *   Enforce Conventional Commit messages across the MedOrbits repository.
 *
 * RUNTIME:
 *   Node.js >= 22
 *   npm >= 10.8.0
 *   package.json: "type": "module"
 *
 * REQUIRED DEVELOPMENT DEPENDENCIES:
 *   @commitlint/cli
 *   @commitlint/config-conventional
 *
 * COMMIT FORMAT:
 *   type(scope): subject
 *
 * EXAMPLES:
 *   feat(auth): add student registration
 *   fix(api): handle missing application records
 *   security(payments): validate payment signatures
 *   docs(readme): update installation instructions
 *   feat(api)!: replace the legacy endpoint
 *
 * =============================================================================
 */

const commitTypes = [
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
  'security',
];

export default {
  extends: ['@commitlint/config-conventional'],

  /*
   * ---------------------------------------------------------------------------
   * Parser configuration
   * ---------------------------------------------------------------------------
   */

  parserPreset: {
    name: 'conventional-changelog-conventionalcommits',
    parserOpts: {
      headerPattern: /^(\w*)(?:\((.*)\))?(!)?: (.*)$/,
      headerCorrespondence: ['type', 'scope', 'breaking', 'subject'],
      noteKeywords: ['BREAKING CHANGE', 'BREAKING-CHANGE'],
    },
  },

  /*
   * ---------------------------------------------------------------------------
   * Validation rules
   * ---------------------------------------------------------------------------
   */

  rules: {
    // Commit type.
    'type-empty': [2, 'never'],

    'type-case': [2, 'always', 'lower-case'],

    'type-enum': [2, 'always', commitTypes],

    // Scope.
    'scope-empty': [0],

    'scope-case': [2, 'always', 'lower-case'],

    'scope-min-length': [2, 'always', 2],

    'scope-max-length': [2, 'always', 30],

    // Subject.
    'subject-empty': [2, 'never'],

    'subject-case': [0],

    'subject-full-stop': [2, 'never', '.'],

    'subject-min-length': [2, 'always', 8],

    'subject-max-length': [2, 'always', 100],

    // Header.
    'header-max-length': [2, 'always', 120],

    // Body.
    'body-leading-blank': [2, 'always'],

    'body-max-line-length': [2, 'always', 120],

    // Footer.
    'footer-leading-blank': [2, 'always'],

    'footer-max-line-length': [2, 'always', 120],

    // Breaking changes.
    //
    // Both forms are accepted:
    //
    // feat(api)!: replace the legacy endpoint
    //
    // feat(api): replace the legacy endpoint
    //
    // BREAKING CHANGE: the old endpoint is no longer supported.

    'breaking-change-exclamation-mark': [0],
  },
};
