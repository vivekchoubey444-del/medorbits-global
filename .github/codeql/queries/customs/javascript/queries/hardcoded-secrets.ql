/**
 * ============================================================================
 * MEDORBITS GLOBAL | CODEQL JAVASCRIPT HARDCODED SECRETS DETECTION
 * File: /.github/codeql/queries/customs/javascript/queries/hardcoded-secrets.ql
 * Version: 2.0.0
 *
 * Query: medorbits/javascript-hardcoded-secrets
 * Language: JavaScript / TypeScript
 * Kind: problem
 * Severity: error
 * Precision: medium
 *
 * PURPOSE
 *   Detect potential hardcoded credentials and sensitive tokens in
 *   JavaScript and TypeScript source code.
 *
 * DETECTION
 *   - GitHub, AWS, Stripe, Slack and Google API credential formats.
 *   - Password, token, API-key and client-secret assignments.
 *   - Private-key headers and embedded private-key material.
 *   - Credentials in variable declarations, assignments and object properties.
 *
 * LIMITATIONS
 *   - Pattern-based detection; findings require manual verification.
 *   - Dynamically assembled, encoded or externally loaded secrets may be missed.
 *   - Placeholder filtering is heuristic and cannot prove a value is harmless.
 *
 * SECURITY
 *   - Use environment variables or a managed secrets provider.
 *   - Never commit real credentials.
 *   - Rotate credentials confirmed to be exposed.
 * ============================================================================
 */

/**
 * @id medorbits/javascript-hardcoded-secrets
 * @kind problem
 * @problem.severity error
 * @precision medium
 * @tags security
 */

import javascript

/**
 * Returns true when a string resembles a known credential format.
 */
predicate hasKnownSecretFormat(String value) {
  value.regexpMatch(
    "(?i).*(gh[pousr]_[A-Za-z0-9_]{20,}|"
    + "github_pat_[A-Za-z0-9_]{20,}|"
    + "AKIA[0-9A-Z]{16}|"
    + "ASIA[0-9A-Z]{16}|"
    + "sk_live_[A-Za-z0-9]{16,}|"
    + "rk_live_[A-Za-z0-9]{16,}|"
    + "xox[baprs]-[A-Za-z0-9-]{10,}|"
    + "AIza[0-9A-Za-z_-]{30,}|"
    + "-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----).*"
  )
}

/**
 * Excludes common documentation values and environment references.
 */
predicate isPlaceholderValue(String value) {
  value.regexpMatch(
    "(?i).*(YOUR_|EXAMPLE|PLACEHOLDER|REPLACE_ME|"
    + "CHANGE_ME|DUMMY|CHANGEME|INSERT_|"
    + "process\\.env|import\\.meta\\.env|"
    + "\\$\\{\\{|<YOUR_|<API_KEY>|<TOKEN>|"
    + "xxxx+|\\*{4,}).*"
  )
}

/**
 * Identifies names commonly associated with credentials.
 */
predicate isCredentialName(String name) {
  name.regexpMatch(
    "(?i).*(password|passwd|pwd|secret|token|"
    + "api[_-]?key|access[_-]?key|private[_-]?key|"
    + "client[_-]?secret|auth[_-]?token|"
    + "refresh[_-]?token|credential|"
    + "connection[_-]?string|authorization).*"
  )
}

/**
 * Checks whether a literal is assigned to a credential-like variable.
 */
predicate isCredentialVariableValue(StringLiteral literal) {
  exists(Assignment assignment |
    assignment.getRhs() = literal and
    isCredentialName(assignment.getLhs().toString())
  )
  or
  exists(VariableDeclarator declarator |
    declarator.getInit() = literal and
    isCredentialName(declarator.getBindingPattern().toString())
  )
}

/**
 * Checks whether a literal is stored in a credential-like object property.
 */
predicate isCredentialPropertyValue(StringLiteral literal) {
  exists(Property property |
    property.getInit() = literal and
    isCredentialName(property.getName())
  )
}

/**
 * Identifies sensitive string literals.
 *
 * A literal is reported when it either matches a recognized credential
 * format or appears in a credential-related assignment or property.
 */
predicate isSensitiveLiteral(StringLiteral literal) {
  not isPlaceholderValue(literal.getValue()) and
  (
    hasKnownSecretFormat(literal.getValue())
    or
    (
      literal.getValue().length() >= 8 and
      (
        isCredentialVariableValue(literal)
        or
        isCredentialPropertyValue(literal)
      )
    )
  )
}

from StringLiteral literal
where isSensitiveLiteral(literal)
select literal,
  "Potential hardcoded credential. Move this value into a managed "
  + "secrets store or environment configuration. Verify whether the "
  + "credential is active and rotate it if exposure is confirmed."
