
/**
 * ============================================================================
 * MEDORBITS GLOBAL | CODEQL EXPRESSION INJECTION DETECTION
 * File: /.github/codeql/queries/customs/actions/queries/expression-injection.ql
 * Version: 1.0.0
 *
 * Query: medorbits/actions-expression-injection
 * Language: GitHub Actions
 * Kind: problem
 * Severity: error
 * Precision: high
 *
 * PURPOSE
 *   Detect potentially unsafe interpolation of untrusted GitHub Actions
 *   expressions directly into workflow shell scripts.
 *
 * SECURITY
 *   Untrusted event data must not be interpolated directly into run commands.
 *   Prefer environment variables and safely quoted shell expansions.
 * ============================================================================
 */

import codeql.actions

/**
 * Identify workflow expressions that reference untrusted event data.
 */
predicate isUntrustedExpression(string expression) {
  expression.regexpMatch(
    "(?is).*\\$\\{\\{\\s*(github\\.event|github\\.head_ref|github\\.event_path|"
    + "inputs\\.[A-Za-z0-9_]+|needs\\.[A-Za-z0-9_]+\\.outputs\\.[A-Za-z0-9_]+)"
    + ".*\\}\\}.*"
  )
}

/**
 * Report workflow run scripts containing untrusted expression interpolation.
 */
from WorkflowStep step, string expression
where
  step.getRun().regexpMatch("(?is).*\\$\\{\\{.*\\}\\}.*") and
  isUntrustedExpression(step.getRun()) and
  expression = step.getRun()
select step,
  "Potentially unsafe GitHub Actions expression interpolation in a shell command. "
  + "Pass untrusted values through environment variables and quote their use."
