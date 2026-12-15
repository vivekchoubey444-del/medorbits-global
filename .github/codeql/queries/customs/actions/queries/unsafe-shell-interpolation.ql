/**
 * ============================================================================
 * MEDORBITS GLOBAL | CODEQL UNSAFE SHELL INTERPOLATION DETECTION
 * File: /.github/codeql/queries/customs/actions/queries/unsafe-shell-interpolation.ql
 * Version: 1.0.0
 *
 * Query: medorbits/actions-unsafe-shell-interpolation
 * Language: GitHub Actions
 * Kind: problem
 * Severity: error
 * Precision: medium
 *
 * PURPOSE
 *   Detect potentially unsafe GitHub Actions expression interpolation
 *   inside shell execution blocks.
 *
 * DETECTION
 *   - Direct interpolation of pull-request metadata.
 *   - Untrusted issue titles and descriptions.
 *   - Untrusted branch names and commit messages.
 *   - User-controlled workflow dispatch inputs.
 *
 * SECURITY
 *   Never insert untrusted GitHub expressions directly into shell scripts.
 *   Pass values through environment variables and quote shell expansions.
 * ============================================================================
 */

import codeql.actions

/**
 * Identify untrusted GitHub expression references.
 */
predicate isUntrustedInput(string expression) {
  expression.regexpMatch(
    "(?is).*\\$\\{\\{\\s*("
    + "github\\.event\\.issue\\.(title|body)|"
    + "github\\.event\\.pull_request\\.(title|body)|"
    + "github\\.event\\.comment\\.body|"
    + "github\\.event\\.review\\.body|"
    + "github\\.event\\.head_commit\\.message|"
    + "github\\.head_ref|"
    + "github\\.event\\.pull_request\\.head\\.(ref|label)|"
    + "inputs\\.[A-Za-z0-9_]+"
    + ")\\s*\\}\\}.*"
  )
}

/**
 * Identify shell execution content containing expressions.
 */
predicate hasShellInterpolation(string script) {
  script.regexpMatch(
    "(?is).*\\$\\{\\{[\\s\\S]*\\}\\}.*"
  )
}

/**
 * Identify potentially dangerous shell execution contexts.
 */
predicate hasDangerousShellOperation(string script) {
  script.regexpMatch(
    "(?is).*(bash|sh|pwsh|powershell|cmd).*"
  )
  or
  script.regexpMatch(
    "(?is).*(eval|bash\\s+-c|sh\\s+-c|"
    + "python\\s+-c|node\\s+-e|Invoke-Expression).*"
  )
}

/**
 * Report unsafe shell interpolation in workflow steps.
 */
from WorkflowStep step
where
  hasShellInterpolation(step.getRun()) and
  isUntrustedInput(step.getRun()) and
  hasDangerousShellOperation(step.getRun())
select step,
  "Potential command injection: untrusted GitHub Actions expression "
  + "is interpolated directly into a shell script. Pass the value through "
  + "an environment variable and use properly quoted shell expansion."
