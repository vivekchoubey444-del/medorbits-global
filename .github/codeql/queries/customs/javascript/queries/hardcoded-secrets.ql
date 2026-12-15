
/**
 * ============================================================================
 * MEDORBITS GLOBAL | CODEQL JAVASCRIPT HARDCODED SECRETS DETECTION
 * File: /.github/codeql/queries/customs/javascript/queries/hardcoded-secrets.ql
 * Version: 1.0.0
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
 *   - API keys and access tokens.
 *   - Password and client-secret assignments.
 *   - Private-key material.
 *   - Common cloud and payment credential formats.
 *
 * SECURITY
 *   - Use environment variables or a managed secrets provider.
 *   - Never commit real credentials.
 *   - Rotate credentials confirmed to be exposed.
 * ============================================================================
 */

import javascript

/**
 * Identify string literals that resemble sensitive credentials.
 */
predicate isSensitiveLiteral(StringLiteral literal) {
  literal.getValue().regexpMatch(
    "(?i).*(gh[pousr]_[A-Za-z0-9_]{20,}|"
    + "github_pat_[A-Za-z0-9_]{20,}|"
    + "AKIA[0-9A-Z]{16}|"
    + "sk_live_[A-Za-z0-9]{16,}|"
    + "rk_live_[A-Za-z0-9]{16,}|"
    + "-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----).*"
  )
  or
  (
    literal.getValue().regexpMatch(
      "(?i)^(?!.*(YOUR_|EXAMPLE|PLACEHOLDER|"
      + "REPLACE_ME|CHANGE_ME|DUMMY|CHANGEME|"
      + "process\\.env|\\$\\{\\{)).{12,}$"
    )
    and
    exists(Assignment assignment |
      assignment.getRhs() = literal and
      assignment.getLhs().toString().regexpMatch(
        "(?i).*(password|passwd|secret|token|api[_-]?key|"
        + "access[_-]?key|private[_-]?key|client[_-]?secret).*"
      )
    )
  )
}

/**
 * Report potentially exposed credential literals.
 */
from StringLiteral literal
where
  isSensitiveLiteral(literal)
select literal,
  "Potential hardcoded credential. Move sensitive values into a "
  + "managed secrets store or environment configuration and rotate "
  + "any confirmed exposed credential."
