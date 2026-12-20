/**
 * ============================================================================
 * MEDORBITS GLOBAL | CODEQL EXPRESSION INJECTION DETECTION
 * ============================================================================
 * File: /.github/codeql/queries/customs/actions/queries/expression-injection.ql
 * Version: 2.0.0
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
 * SECURITY COVERAGE
 *   - github.event
 *   - github.event.*
 *   - github.head_ref
 *   - github.event_path
 *   - github.ref
 *   - github.workflow
 *   - github.actor
 *   - github.triggering_actor
 *   - github.repository
 *   - github.event_name
 *   - inputs.*
 *   - needs.*.outputs.*
 *
 * SECURITY POLICY
 *   Untrusted GitHub Actions expressions must not be interpolated directly
 *   into shell commands.
 *
 *   Prefer passing values through environment variables and quoting their
 *   expansions inside shell scripts.
 *
 * IMPORTANT
 *   This query is intended for the GitHub Actions CodeQL library.
 *   Validate API compatibility against the CodeQL version and library
 *   configured in the repository before deployment.
 * ============================================================================
 */

import codeql.actions

/**
 * Determine whether an expression references potentially untrusted
 * GitHub Actions context data.
 */
predicate isUntrustedExpression(string expression) {
  expression.regexpMatch(
    "(?is).*\\$\\{\\{\\s*("
    + "github\\.event(?:\\.[A-Za-z0-9_]+)*"
    + "|github\\.head_ref"
    + "|github\\.event_path"
    + "|github\\.ref"
    + "|github\\.actor"
    + "|github\\.triggering_actor"
    + "|github\\.repository"
    + "|github\\.event_name"
    + "|inputs\\.[A-Za-z0-9_]+"
    + "|needs\\.[A-Za-z0-9_]+\\.outputs\\.[A-Za-z0-9_]+"
    + ")\\s*(?:\\||\\}|\\.|\\s).*\\}\\}.*"
  )
}

/**
 * Determine whether a workflow run command contains GitHub Actions
 * expression interpolation.
 */
predicate containsExpressionInterpolation(string script) {
  script.regexpMatch("(?is).*\\$\\{\\{.*\\}\\}.*")
}

/**
 * Identify workflow run commands containing potentially unsafe
 * expression interpolation.
 */
from WorkflowStep step
where
  containsExpressionInterpolation(step.getRun()) and
  isUntrustedExpression(step.getRun())
select step,
  "Potentially unsafe GitHub Actions expression interpolation in a shell "
  + "command. Move untrusted values into step-level environment variables "
  + "and use quoted shell expansions."
