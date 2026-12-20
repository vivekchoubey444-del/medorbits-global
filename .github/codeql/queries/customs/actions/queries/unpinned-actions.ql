/**
 * ============================================================================
 * MEDORBITS GLOBAL | CODEQL UNPINNED GITHUB ACTIONS DETECTION
 * ============================================================================
 * File: /.github/codeql/queries/customs/actions/queries/unpinned-actions.ql
 * Version: 2.0.0
 *
 * Query: medorbits/actions-unpinned-actions
 * Language: GitHub Actions
 * Kind: problem
 * Severity: warning
 * Precision: medium
 *
 * PURPOSE
 *   Detect GitHub Actions and Docker-based workflow dependencies that
 *   are not referenced through immutable, verified identifiers.
 *
 * DETECTION COVERAGE
 *   - Mutable release tags.
 *   - Branch-based action references.
 *   - Floating latest references.
 *   - Unversioned action references.
 *   - Short commit SHA references.
 *   - Invalid commit SHA formats.
 *   - Docker references without immutable SHA-256 digests.
 *   - External action references without commit pinning.
 *
 * EXCLUSIONS
 *   - Local repository actions (./path).
 *   - Docker images pinned by SHA-256 digest.
 *
 * SECURITY POLICY
 *   Pin third-party GitHub Actions to verified full-length 40-character
 *   commit SHAs.
 *
 *   Document the corresponding upstream release version in a comment.
 * ============================================================================
 */

import codeql.actions

/**
 * Identify local action references.
 */
predicate isLocalActionReference(string reference) {
  reference.regexpMatch(
    "^\\./.*$"
  )
}

/**
 * Identify immutable full-length Git commit SHA references.
 */
predicate isFullCommitShaReference(string reference) {
  reference.regexpMatch(
    "^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+@[0-9a-fA-F]{40}$"
  )
}

/**
 * Identify immutable Docker image digest references.
 */
predicate isImmutableDockerReference(string reference) {
  reference.regexpMatch(
    "(?i)^docker://.+@sha256:[0-9a-f]{64}$"
  )
}

/**
 * Identify Docker image references.
 */
predicate isDockerReference(string reference) {
  reference.regexpMatch(
    "(?i)^docker://.*$"
  )
}

/**
 * Identify invalid or mutable external action references.
 */
predicate isUnpinnedActionReference(string reference) {
  not isLocalActionReference(reference)
  and
  not isFullCommitShaReference(reference)
  and
  not isImmutableDockerReference(reference)
}

/**
 * Identify references containing common mutable version indicators.
 */
predicate isMutableReference(string reference) {
  reference.regexpMatch(
    "(?i).*(latest|main|master|develop|development|"
    + "stable|nightly|canary|edge|"
    + "v?[0-9]+(\\.[0-9]+)*).*"
  )
}

/**
 * Identify short Git commit SHA references.
 */
predicate isShortCommitShaReference(string reference) {
  reference.regexpMatch(
    "^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+@[0-9a-fA-F]{7,39}$"
  )
}

/**
 * Identify action references that do not contain a recognizable
 * repository and version separator.
 */
predicate isMalformedActionReference(string reference) {
  not reference.regexpMatch(
    "^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+@.+$"
  )
  and
  not isLocalActionReference(reference)
  and
  not isDockerReference(reference)
}

/**
 * Identify potentially unsafe action references.
 */
predicate isPotentiallyUnsafeActionReference(string reference) {
  isUnpinnedActionReference(reference)
}

/**
 * Report external GitHub Actions that are not immutably pinned.
 */
from WorkflowStep step
where
  isPotentiallyUnsafeActionReference(step.getUses())
select step,
  "GitHub Action or Docker dependency is not pinned to an immutable "
  + "verified identifier. Use a verified full-length 40-character Git "
  + "commit SHA for external actions or a SHA-256 digest for Docker "
  + "images. Document the upstream release version in a comment."
