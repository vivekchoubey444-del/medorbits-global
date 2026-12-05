
/**
 * =============================================================================
 * MedOrbits -- Commitlint Configuration
 * File: /commitlint.config.js
 * Project version: 3.0.4
 * Configuration revision: 3.0.0
 *
 * Purpose:
 *   Enforce Conventional Commit messages across the MedOrbits repository.
 *
 * Runtime:
 *   Node.js >= 22
 *   npm >= 10.8.0
 *   package.json: "type": "module"
 *
 * Required development dependencies:
 *   @commitlint/cli
 *   @commitlint/config-conventional
 *
 * Commit format:
 *   type(scope): subject
 *
 * Examples:
 *   feat(auth): add student registration
 *   fix(api): handle missing application records
 *   security(payments): validate payment signatures
 *   docs(readme): update installation instructions
 *
 * =============================================================================
 */

export default {
  extends: ['@commitlint/config-conventional'],

  /*
   * ---------------------------------------------------------------------------
   * Parser configuration
   * ---------------------------------------------------------------------------
   */

  parserPreset: {
    parserOpts: {
      headerPattern:
        /^(\w*)(?:\((.*)\))?(!)?: (.*)$/,

      headerCorrespondence: [
        'type',
        'scope',
        'breaking',
        'subject'
      ],

      noteKeywords: [
        'BREAKING CHANGE',
        'BREAKING-CHANGE'
      ]
    }
  },

  /*
   * ---------------------------------------------------------------------------
   * Validation rules
   * ---------------------------------------------------------------------------
   */

  rules: {
    // -------------------------------------------------------------------------
    // Commit type
    // -------------------------------------------------------------------------

    'type-empty': [2, 'never'],

    'type-case': [
      2,
      'always',
      'lower-case'
    ],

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

    // -------------------------------------------------------------------------
    // Scope
    // -------------------------------------------------------------------------

    'scope-empty': [0],

    'scope-case': [
      2,
      'always',
      'lower-case'
    ],

    'scope-min-length': [
      2,
      'always',
      2
    ],

    'scope-max-length': [
      2,
      'always',
      30
    ],

    // -------------------------------------------------------------------------
    // Subject
    // -------------------------------------------------------------------------

    'subject-empty': [
      2,
      'never'
    ],

    'subject-case': [
      0
    ],

    'subject-full-stop': [
      2,
      'never'
    ],

    'subject-min-length': [
      2,
      'always',
      8
    ],

    'subject-max-length': [
      2,
      'always',
      100
    ],

    // -------------------------------------------------------------------------
    // Header
    // -------------------------------------------------------------------------

    'header-max-length': [
      2,
      'always',
      120
    ],

    // -------------------------------------------------------------------------
    // Body
    // -------------------------------------------------------------------------

    'body-leading-blank': [
      2,
      'always'
    ],

    'body-max-line-length': [
      2,
      'always',
      120
    ],

    // -------------------------------------------------------------------------
    // Footer
    // -------------------------------------------------------------------------

    'footer-leading-blank': [
      2,
      'always'
    ],

    'footer-max-line-length': [
      2,
      'always',
      120
    ],

    // -------------------------------------------------------------------------
    // Breaking changes
    // -------------------------------------------------------------------------

    /*
     * Conventional Commits permits either:
     *
     *   feat(api)!: replace the legacy endpoint
     *
     * Or:
     *
     *   feat(api): replace the legacy endpoint
     *
     *   BREAKING CHANGE: the old endpoint is no longer supported.
     *
     * Do not require both notations.
     */

    'breaking-change-exclamation-mark': [
      0
    ]
  }
};
