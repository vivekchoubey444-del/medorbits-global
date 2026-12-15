/**
 * ============================================================================
 * MEDORBITS GLOBAL | CODEQL HARDCODED CREDENTIAL DETECTION
 * File: /.github/codeql/queries/customs/actions/queries/hardcoded-credentials.ql
 * Version: 1.0.0
 *
 * Query: medorbits/actions-hardcoded-credentials
 * Language: GitHub Actions
 * Kind: problem
 * Severity: error
 * Precision: medium
 *
 * PURPOSE
 *   Identify potential hardcoded credentials, API keys, access tokens,
 *   passwords and private keys in GitHub Actions workflow files.
 *
 * SECURITY
 *   - Never commit real credentials.
 *   - Use GitHub Actions secrets for sensitive values.
 *   - Rotate credentials if exposure is confirmed.
 * ============================================================================
 */

import codeql.actions

/**
 * Credential-related assignment indicators.
 */
predicate isCredentialName(string value) {
  value.regexpMatch(
    "(?i).*(password|passwd|secret|token|api[_-]?key|"
    + "access[_-]?key|private[_-]?key|client[_-]?secret).*"
  )
}

/**
 * Detect credential-like values that are not obvious placeholders
 * or GitHub Secrets references.
 */
predicate isPotentialCredentialValue(string value) {
  value.regexpMatch(
    "(?i).*(gh[pousr]_[A-Za-z0-9_]{20,}|"
    + "github_pat_[A-Za-z0-9_]{20,}|"
    + "AKIA[0-9A-Z]{16}|"
    + "-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----|"
    + "sk_live_[A-Za-z0-9]{16,}|"
    + "rk_live_[A-Za-z0-9]{16,}).*"
  )
  or
  (
    value.regexpMatch(
      "(?i).*(password|passwd|secret|token|api[_-]?key|"
      + "access[_-]?key|private[_-]?key|client[_-]?secret)"
      + "\\s*[:=]\\s*['\"][^'\"]{12,}['\"].*"
    )
    and
    not value.regexpMatch(
      "(?i).*\\$\\{\\{\\s*secrets\\.[A-Za-z0-9_]+\\s*\\}\\}.*"
    )
    and
    not value.regexpMatch(
      "(?i).*(YOUR_[A-Z0-9_]+|REPLACE_ME|"
      + "CHANGE_ME|PLACEHOLDER|EXAMPLE|DUMMY|"
      + "CHANGEME|<[^>]+>|\\*{4,}).*"
    )
  )
}

/**
 * Report potential credential exposure in workflow content.
 */
from WorkflowStep step
where
  isPotentialCredentialValue(step.getRun())
select step,
  "Potential hardcoded credential in a GitHub Actions run script. "
  + "Move sensitive values into GitHub Actions secrets and rotate "
  + "any credential confirmed to be exposed."
