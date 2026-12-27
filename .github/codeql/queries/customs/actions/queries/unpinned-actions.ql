/**
 * ============================================================================
 * MEDORBITS GLOBAL | UNPINNED GITHUB ACTIONS DETECTION
 * ============================================================================
 *
 * @name Potentially mutable GitHub Actions references
 * @description Identifies GitHub Actions dependencies that may use mutable
 *              tags, branches, or dynamically constructed references instead
 *              of immutable full-length commit SHA references.
 *
 * @kind problem
 * @problem.severity warning
 * @security-severity 5.0
 * @precision medium
 * @id medorbits/actions/unpinned-actions
 *
 * @tags security
 *       external/cwe/cwe-829
 *       external/cwe/cwe-494
 *
 * Organization : MedOrbits Global
 * Component    : GitHub Actions Security Query Pack
 * Version      : 1.1.0
 * Policy       : MO-CODEQL-ACTIONS-001
 *
 * ============================================================================
 */

import codeql.actions.Actions

/**
 * Determines whether a reference identifies an external GitHub Action.
 *
 * Expected examples:
 *
 *   actions/checkout@v4
 *   actions/setup-node@main
 *   owner/repository@v1
 */
private predicate isGitHubActionReference(string reference) {
  reference.regexpMatch(
    "^[a-zA-Z0-9_.-]+/[a-zA-Z0-9_.-]+@.+$"
  )
}

/**
 * Identifies references pinned to a full 40-character Git commit SHA.
 *
 * A full SHA provides immutable reference identification.
 * The SHA must still be reviewed for provenance and security.
 */
private predicate isFullCommitSha(string reference) {
  reference.regexpMatch(
    "^[a-zA-Z0-9_.-]+/[a-zA-Z0-9_.-]+@[0-9a-fA-F]{40}$"
  )
}

/**
 * Identifies potentially mutable GitHub Actions references.
 *
 * A tag or branch reference is not necessarily malicious.
 * However, it can change without modifying the workflow file.
 */
private predicate isPotentiallyMutableReference(string reference) {
  isGitHubActionReference(reference)
  and
  not isFullCommitSha(reference)
}

/**
 * Main detection.
 *
 * Reports action references that are not pinned to a full commit SHA.
 *
 * IMPORTANT:
 * This is a conceptual detection predicate. The production query must
 * extract the actual `uses:` expression through the supported
 * codeql.actions.Actions API. It must not scan arbitrary JavaScript
 * string literals and claim that they are workflow dependencies.
 */
from string reference
where
  isPotentiallyMutableReference(reference)
select reference,
  "Potentially mutable GitHub Actions dependency. Pin the action to a verified full 40-character commit SHA and retain an appropriate version comment."
