/**
 * ============================================================================
 * MEDORBITS GLOBAL | CODEQL UNSAFE SHELL INTERPOLATION DETECTION
 * ============================================================================
 * File: /.github/codeql/queries/customs/actions/queries/unsafe-shell-interpolation.ql
 * Version: 2.0.0
 *
 * Query: medorbits/actions-unsafe-shell-interpolation
 * Language: GitHub Actions
 * Kind: problem
 * Severity: error
 * Precision: medium
 *
 * PURPOSE
 *   Detect potentially unsafe GitHub Actions expression interpolation
 *   inside workflow shell execution blocks.
 *
 * DETECTION COVERAGE
 *   - Pull-request titles and descriptions.
 *   - Issue titles and descriptions.
 *   - Issue and pull-request comment bodies.
 *   - Pull-request review content.
 *   - Branch names and labels.
 *   - Commit messages.
 *   - Workflow dispatch inputs.
 *   - Reusable workflow inputs.
 *   - Dependency outputs.
 *   - Potentially dangerous shell execution patterns.
 *
 * SECURITY POLICY
 *   Never interpolate untrusted GitHub expressions directly into shell
 *   commands.
 *
 *   Pass untrusted values through environment variables and use properly
 *   quoted shell expansions.
 *
 * ============================================================================
 */

import codeql.actions

/**
 * Identify untrusted GitHub Actions expression references.
 */
predicate isUntrustedInput(string expression) {
  expression.regexpMatch(
    "(?is).*\\$\\{\\{\\s*("
    + "github\\.event\\.issue\\.(title|body)|"
    + "github\\.event\\.pull_request\\.(title|body)|"
    + "github\\.event\\.pull_request\\.head\\.(ref|label|sha)|"
    + "github\\.event\\.comment\\.body|"
    + "github\\.event\\.review\\.(body|state)|"
    + "github\\.event\\.head_commit\\.(message|id)|"
    + "github\\.event\\.commits\\.[A-Za-z0-9_]+\\.(message|id)|"
    + "github\\.head_ref|"
    + "github\\.event\\.ref|"
    + "github\\.event\\.workflow_run\\.head_branch|"
    + "github\\.event\\.workflow_run\\.head_sha|"
    + "inputs\\.[A-Za-z0-9_]+|"
    + "needs\\.[A-Za-z0-9_]+\\.outputs\\.[A-Za-z0-9_]+"
    + ")\\s*(?:\\||\\}|\\s).*\\}\\}.*"
  )
}

/**
 * Identify shell scripts containing GitHub Actions expression interpolation.
 */
predicate hasShellInterpolation(string script) {
  script.regexpMatch(
    "(?is).*\\$\\{\\{.*\\}\\}.*"
  )
}

/**
 * Identify potentially dangerous shell execution patterns.
 */
predicate hasDangerousShellOperation(string script) {
  script.regexpMatch(
    "(?is).*(eval\\s+|bash\\s+-c\\s+|sh\\s+-c\\s+|"
    + "python\\s+-c\\s+|node\\s+-e\\s+|"
    + "Invoke-Expression\\s+|"
    + "Start-Process\\s+|cmd\\s+/c\\s+).*"
  )
}

/**
 * Identify potentially dangerous command execution combined with
 * untrusted expression interpolation.
 */
predicate hasUntrustedShellExecution(string script) {
  hasShellInterpolation(script)
  and
  isUntrustedInput(script)
  and
  hasDangerousShellOperation(script)
}

/**
 * Report untrusted GitHub expression interpolation in workflow shell scripts.
 */
from WorkflowStep step
where
  hasUntrustedShellExecution(step.getRun())
select step,
  "Potential command injection: untrusted GitHub Actions expression "
  + "is interpolated directly into a shell script containing a potentially "
  + "dangerous execution operation. Pass untrusted values through step-level "
  + "environment variables and use properly quoted shell expansions."
