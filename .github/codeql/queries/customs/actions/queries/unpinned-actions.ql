/**
 * @name Dynamic GitHub Actions reference construction
 * @description Identifies JavaScript string literals that construct
 *              GitHub Actions references dynamically. Review whether
 *              dynamically generated action references bypass repository
 *              pinning and dependency-integrity controls.
 * @kind problem
 * @problem.severity warning
 * @security-severity 5.0
 * @precision low
 * @id medorbits/actions/unpinned-actions
 * @tags security
 *       external/cwe/cwe-829
 *       external/cwe/cwe-494
 */

import javascript

/**
 * Identifies strings that appear to reference GitHub Actions.
 */
private predicate isActionReference(StringLiteral literal) {
  literal.getValue().regexpMatch(
    "(?i).*(actions|github)/[a-z0-9_.-]+(/[a-z0-9_.-]+)?@.*"
  )
}

/**
 * Finds potentially dynamic or non-immutable action references.
 *
 * This query examines JavaScript string literals only. It does not
 * establish whether the reference is used by a workflow or whether
 * its version is cryptographically pinned.
 */
from StringLiteral literal
where
  isActionReference(literal)
  and
  not literal.getValue().regexpMatch(
    ".*@[0-9a-fA-F]{40}([ ]*|$)"
  )
select literal,
  "Potentially mutable GitHub Actions reference. Verify that external actions are pinned to a full commit SHA."
