/**
 * =============================================================================
 * MEDORBITS -- COMMIT MESSAGE GOVERNANCE
 * File: commitlint.config.js
 * Version: 1.0.0
 *
 * Purpose:
 *   Enforce consistent, traceable, and machine-readable Git commit messages.
 *
 * Standard:
 *   Conventional Commits 1.0.0
 *
 * Integration:
 *   - Commitlint
 *   - Husky
 *   - pre-commit
 *   - GitHub Actions
 *
 * Example:
 *   feat(admissions): add MBBS application workflow
 *   fix(auth): prevent invalid session renewal
 *   security(api): validate payment webhook signatures
 * =============================================================================
 */

module.exports = {
  extends: ['@commitlint/config-conventional'],

  /*
   * Commit message rules.
   */
  rules: {
    'header-max-length': [2, 'always', 100],

    'header-min-length': [2, 'always', 10],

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
        'security',
        'deps',
        'hotfix',
        'release',
        'config',
        'infra',
        'data',
        'accessibility',
        'compliance'
      ]
    ],

    'type-case': [2, 'always', 'lower-case'],

    'type-empty': [2, 'never'],

    'scope-case': [2, 'always', 'lower-case'],

    'scope-empty': [2, 'never'],

    'scope-max-length': [2, 'always', 30],

    'subject-empty': [2, 'never'],

    'subject-case': [
      2,
      'never',
      ['sentence-case', 'start-case', 'pascal-case', 'upper-case']
    ],

    'subject-full-stop': [2, 'never', '.'],

    'subject-min-length': [2, 'always', 5],

    'subject-max-length': [2, 'always', 72],

    'body-leading-blank': [2, 'always'],

    'body-max-line-length': [1, 'always', 100],

    'footer-leading-blank': [2, 'always'],

    'footer-max-line-length': [1, 'always', 100],

    'breaking-change-exclamation-mark': [2, 'always']
  },

  /*
   * MedOrbits approved commit scopes.
   *
   * New scopes may be introduced when a new application module
   * or repository subsystem is established.
   */
  plugins: [],

  /*
   * Ignore automated merge and release messages.
   */
  ignores: [
    (message) => /^Merge /.test(message),
    (message) => /^Revert "/.test(message),
    (message) => /^Release v?\d+\.\d+\.\d+/.test(message),
    (message) => /^Version v?\d+\.\d+\.\d+/.test(message)
  ],

  defaultIgnores: true,

  /*
   * Do not silently ignore malformed custom commit messages.
   */
  helpUrl:
    'https://www.conventionalcommits.org/en/v1.0.0/'
};

/**
 * =============================================================================
 * APPROVED COMMIT EXAMPLES
 * =============================================================================
 *
 * feat(admissions): introduce MBBS counselling workflow
 * fix(authentication): resolve session validation failure
 * security(payments): verify Razorpay webhook signatures
 * refactor(database): centralize connection management
 * perf(search): optimize college search queries
 * docs(api): document admission endpoints
 * test(admissions): add eligibility validation tests
 * ci(github-actions): improve workflow validation
 * deps(npm): update production dependencies
 * config(environment): validate production environment variables
 * infra(deployment): improve deployment health checks
 *
 * Breaking change:
 *
 * feat(api)!: replace legacy admission endpoint
 *
 * =============================================================================
 */
