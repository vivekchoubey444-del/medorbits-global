/**
 * @name Hardcoded credentials in GitHub Actions implementations
 * @description Detects potentially hardcoded credentials, API keys,
 *              access tokens, and private-key material in JavaScript
 *              and TypeScript-based GitHub Actions implementations.
 *              Review each result to determine whether the value is
 *              a real credential or a harmless placeholder.
 * @kind problem
 * @problem.severity error
 * @security-severity 8.0
 * @precision medium
 * @id medorbits/actions/hardcoded-credentials
 * @tags security
 *       external/cwe/cwe-798
 *       external/cwe/cwe-259
 */

import javascript

/**
 * Credential-related identifier patterns.
 */
private predicate isCredentialIdentifier(string name) {
  name.regexpMatch(
    "(?i).*(password|passwd|secret|token|api[_-]?key|access[_-]?key|private[_-]?key|client[_-]?secret|auth[_-]?key|authorization).*"
  )
}

/**
 * Identifies string literals that appear to contain credential material.
 *
 * This is a heuristic, not a complete secret-detection engine.
 */
private predicate looksLikeCredentialValue(string value) {
  (
    value.regexpMatch(
      "(?i)(gh[pousr]_[a-z0-9_]{20,}|github_pat_[a-z0-9_]{20,})"
    )
    or
    value.regexpMatch(
      "(?i)sk-[a-z0-9_-]{20,}"
    )
    or
    value.regexpMatch(
      "(?i)AKIA[0-9A-Z]{16}"
    )
    or
    value.regexpMatch(
      "(?i)-----BEGIN ([A-Z ]+ )?PRIVATE KEY-----"
    )
    or
    value.regexpMatch(
      "(?i)bearer[ ]+[a-z0-9._~+/=-]{20,}"
    )
  )
  and
  not value.regexpMatch(
    "(?i).*(example|placeholder|dummy|changeme|your[_-]?token|your[_-]?key|redacted|xxxxx|test[_-]?secret).*"
  )
}

/**
 * Finds credential-like string literals assigned to identifiers
 * whose names suggest sensitive authentication material.
 */
from StringLiteral literal, AssignExpr assignment
where
  assignment.getRhs() = literal
  and
  exists(VarAccess variable |
    assignment.getLhs() = variable
    and
    isCredentialIdentifier(variable.getName())
  )
  and
  looksLikeCredentialValue(literal.getValue())
select literal,
  "Potential hardcoded credential assigned to a credential-related identifier. Replace it with an appropriately protected secret reference."
