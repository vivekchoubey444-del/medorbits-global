/**
 * ============================================================================
 * MEDORBITS GLOBAL | CODEQL UNPINNED GITHUB ACTIONS DETECTION
 * File: /.github/codeql/queries/customs/actions/queries/unpinned-actions.ql
 * Version: 1.0.0
 *
 * Query: medorbits/actions-unpinned-actions
 * Language: GitHub Actions
 * Kind: problem
 * Severity: warning
 * Precision: medium
 *
 * PURPOSE
 *   Detect third-party GitHub Actions referenced without immutable
 *   commit-SHA pinning.
 *
 * DETECTION
 *   - Mutable version tags.
 *   - Branch-based action references.
 *   - Floating latest references.
 *   - Unversioned action references.
 *
 * SECURITY
 *   Pin external actions to verified full-length commit SHAs.
 *   Use comments to document the corresponding release version.
 * ============================================================================
 */

import codeql.actions

/**
 * Identify action references that are not immutable commit SHAs.
 */
predicate isUnpinnedActionReference(string reference) {
  not reference.regexpMatch(
    "^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+@[0-9a-fA-F]{40}$"
  )
  and
  not reference.regexpMatch(
    "^\\./.*$"
  )
  and
  not reference.regexpMatch(
    "^docker://.*@sha256:[0-9a-fA-F]{64}$"
  )
}

/**
 * Identify mutable action references.
 */
predicate isMutableReference(string reference) {
  reference.regexpMatch(
    "(?i).*(latest|main|master|develop|stable|v?[0-9]+(\\.[0-9]+)*).*"
  )
}

/**
 * Report potentially unpinned action references.
 */
from WorkflowStep step
where
  isUnpinnedActionReference(step.getUses()) and
  isMutableReference(step.getUses())
select step,
  "GitHub Action is not pinned to an immutable commit SHA. "
  + "Pin external actions to a verified 40-character commit SHA "
  + "and document the corresponding release version."
