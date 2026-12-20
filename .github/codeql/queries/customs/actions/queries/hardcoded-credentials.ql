/**
 * ============================================================================
 * MEDORBITS GLOBAL | CODEQL HARDCODED CREDENTIAL DETECTION
 * ============================================================================
 * File: /.github/codeql/queries/customs/actions/queries/hardcoded-credentials.ql
 * Version: 2.0.0
 *
 * Query: medorbits/actions-hardcoded-credentials
 * Language: GitHub Actions
 * Kind: problem
 * Severity: error
 * Precision: medium
 *
 * PURPOSE
 *   Identify potential hardcoded credentials, API keys, access tokens,
 *   passwords, private keys and authentication secrets in GitHub Actions
 *   workflow run scripts.
 *
 * DETECTION COVERAGE
 *   - GitHub personal access tokens
 *   - GitHub OAuth and application tokens
 *   - AWS access key identifiers
 *   - Stripe live and restricted keys
 *   - Private key headers
 *   - Password and secret assignments
 *   - API keys and access tokens
 *   - Client credentials
 *   - Database authentication strings
 *   - Common cloud-provider credentials
 *
 * SECURITY POLICY
 *   - Never commit actual credentials.
 *   - Use GitHub Actions encrypted secrets.
 *   - Never expose secrets in logs.
 *   - Rotate credentials when exposure is confirmed.
 *   - Avoid passing credentials through command-line arguments.
 *
 * LIMITATION
 *   This query examines workflow run scripts through the Actions library.
 *   It is not a complete repository-wide secret scanner.
 * ============================================================================
 */

import codeql.actions

/**
 * Identify credential-related variable names.
 */
predicate isCredentialName(string value) {
  value.regexpMatch(
    "(?i).*(password|passwd|pwd|secret|token|"
    + "api[_-]?key|access[_-]?key|private[_-]?key|"
    + "client[_-]?secret|auth[_-]?token|"
    + "refresh[_-]?token|credential|connection[_-]?string).*"
  )
}

/**
 * Identify known credential formats.
 */
predicate hasKnownCredentialPattern(string value) {
  value.regexpMatch(
    "(?is).*(gh[pousr]_[A-Za-z0-9_]{20,}|"
    + "github_pat_[A-Za-z0-9_]{20,}|"
    + "AKIA[0-9A-Z]{16}|"
    + "ASIA[0-9A-Z]{16}|"
    + "sk_live_[A-Za-z0-9]{16,}|"
    + "rk_live_[A-Za-z0-9]{16,}|"
    + "xox[baprs]-[A-Za-z0-9-]{10,}|"
    + "AIza[0-9A-Za-z_-]{30,}|"
    + "-----BEGIN (RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----"
    + ").*"
  )
}

/**
 * Identify credential-like assignments.
 */
predicate hasCredentialAssignment(string value) {
  value.regexpMatch(
    "(?is).*(password|passwd|pwd|secret|token|"
    + "api[_-]?key|access[_-]?key|private[_-]?key|"
    + "client[_-]?secret|credential|connection[_-]?string)"
    + "\\s*[:=]\\s*['\"][^'\"]{8,}['\"].*"
  )
}

/**
 * Identify common database connection strings containing credentials.
 */
predicate hasDatabaseCredential(string value) {
  value.regexpMatch(
    "(?is).*(postgres|postgresql|mysql|mongodb|redis)"
    + "://[^\\s:/]+:[^\\s@]+@[^\\s]+.*"
  )
}

/**
 * Exclude common placeholder values and secret references.
 */
predicate isPlaceholderOrSecretReference(string value) {
  value.regexpMatch(
    "(?is).*(YOUR_[A-Z0-9_]+|REPLACE_ME|"
    + "CHANGE_ME|PLACEHOLDER|EXAMPLE|DUMMY|"
    + "CHANGEME|INSERT_[A-Z0-9_]+|"
    + "<[^>]+>|\\*{4,}|"
    + "\\$\\{\\{\\s*secrets\\.[A-Za-z0-9_]+\\s*\\}\\}|"
    + "\\$\\{[A-Za-z_][A-Za-z0-9_]*\\}).*"
  )
}

/**
 * Identify potential hardcoded credentials.
 */
predicate isPotentialCredentialValue(string value) {
  hasKnownCredentialPattern(value)
  or
  (
    (
      hasCredentialAssignment(value)
      or hasDatabaseCredential(value)
    )
    and
    not isPlaceholderOrSecretReference(value)
  )
}

/**
 * Report potential hardcoded credentials in workflow run scripts.
 */
from WorkflowStep step
where
  isPotentialCredentialValue(step.getRun())
select step,
  "Potential hardcoded credential detected in a GitHub Actions run script. "
  + "Use GitHub Actions encrypted secrets or an approved external secret "
  + "manager. Avoid logging credentials and rotate any confirmed exposed "
  + "credential immediately."
