/**
 * ============================================================================
 * MEDORBITS GLOBAL | HARDCODED CREDENTIAL DETECTION
 * ============================================================================
 *
 * @name Hardcoded credentials in JavaScript and TypeScript actions
 * @description Detects potentially hardcoded credentials, API keys,
 *              access tokens, authorization values, and private-key
 *              material in JavaScript and TypeScript implementations.
 *
 * @kind problem
 * @problem.severity error
 * @security-severity 8.0
 * @precision medium
 * @id medorbits/javascript/hardcoded-credentials
 *
 * @tags security
 *       external/cwe/cwe-798
 *       external/cwe/cwe-259
 *
 * Organization : MedOrbits Global
 * Component    : JavaScript Security Query Pack
 * Version      : 1.1.0
 * Policy       : MO-CODEQL-JS-001
 *
 * ============================================================================
 */

import javascript

/**
 * Determines whether an identifier suggests credential storage.
 */
private predicate isCredentialIdentifier(string name) {
  name.regexpMatch(
    "(?i).*(password|passwd|secret|token|api[_-]?key|access[_-]?key|private[_-]?key|client[_-]?secret|auth[_-]?key|authorization|credential|bearer).*"
  )
}

/**
 * Excludes common placeholder and documentation values.
 */
private predicate isPlaceholderValue(string value) {
  value.regexpMatch(
    "(?i).*(example|placeholder|dummy|changeme|your[_-]?token|your[_-]?key|redacted|xxxxx|replace[_-]?me|insert[_-]?here|sample[_-]?secret|test[_-]?secret).*"
  )
}

/**
 * Detects recognizable credential formats.
 *
 * Supported patterns:
 * - GitHub personal access tokens and application tokens.
 * - OpenAI-style API keys.
 * - AWS access key identifiers.
 * - PEM private-key headers.
 * - Bearer authorization values.
 * - JWT-like token structures.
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
      "AKIA[0-9A-Z]{16}"
    )
    or
    value.regexpMatch(
      "-----BEGIN ([A-Z ]+ )?PRIVATE KEY-----"
    )
    or
    value.regexpMatch(
      "(?i)bearer[ ]+[a-z0-9._~+/=-]{20,}"
    )
    or
    value.regexpMatch(
      "eyJ[a-zA-Z0-9_-]{10,}\\.[a-zA-Z0-9_-]{10,}\\.[a-zA-Z0-9_-]{10,}"
    )
  )
  and
  not isPlaceholderValue(value)
}

/**
 * Identifies direct assignments of credential-like string literals
 * to variables with credential-related names.
 *
 * This query is heuristic and does not establish whether a credential
 * is active, valid, or exploitable.
 */
from StringLiteral literal, AssignExpr assignment, VarAccess variable
where
  assignment.getRhs() = literal
  and
  assignment.getLhs() = variable
  and
  isCredentialIdentifier(variable.getName())
  and
  looksLikeCredentialValue(literal.getValue())
select literal,
  "Potential hardcoded credential assigned to a credential-related identifier. Replace it with a protected secret reference and rotate the credential if it has been exposed."
