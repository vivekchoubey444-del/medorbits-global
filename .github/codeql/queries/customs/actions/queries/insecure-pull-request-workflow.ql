/**
 * ============================================================================
 * MEDORBITS GLOBAL | CODEQL INSECURE PULL REQUEST WORKFLOW DETECTION
 * File: /.github/codeql/queries/customs/actions/queries/insecure-pull-request-workflow.ql
 * Version: 1.0.0
 *
 * Query: medorbits/actions-insecure-pull-request-workflow
 * Language: GitHub Actions
 * Kind: problem
 * Severity: error
 * Precision: medium
 *
 * PURPOSE
 *   Identify potentially unsafe GitHub Actions pull-request workflows.
 *
 * DETECTION
 *   - pull_request_target combined with checkout of untrusted code.
 *   - Privileged workflow execution involving fork-controlled content.
 *   - Write permissions in pull-request workflows.
 *   - Unsafe use of pull-request event expressions in shell commands.
 *
 * SECURITY
 *   Treat pull-request titles, bodies, branch names and fork code as untrusted.
 *   Never execute untrusted pull-request code in a privileged context.
 * ============================================================================
 */

import codeql.actions

/**
 * Identify privileged pull-request event usage.
 */
predicate usesPullRequestTarget(string workflowContent) {
  workflowContent.regexpMatch(
    "(?is).*pull_request_target\\s*:.*"
  )
}

/**
 * Identify checkout steps that may fetch pull-request-controlled code.
 */
predicate checksOutPullRequestCode(string workflowContent) {
  workflowContent.regexpMatch(
    "(?is).*uses\\s*:\\s*actions/checkout@[^\\n]*"
    + "([\\s\\S]{0,500})ref\\s*:\\s*.*"
  )
  or
  workflowContent.regexpMatch(
    "(?is).*ref\\s*:\\s*\\$\\{\\{\\s*github\\.event\\.pull_request\\.head\\."
    + "(sha|ref)\\s*\\}\\}.*"
  )
}

/**
 * Identify workflows requesting write permissions.
 */
predicate requestsWritePermissions(string workflowContent) {
  workflowContent.regexpMatch(
    "(?is).*permissions\\s*:\\s*([\\s\\S]{0,1000})"
    + "(contents|pull-requests|actions|packages|checks)"
    + "\\s*:\\s*write.*"
  )
}

/**
 * Identify untrusted pull-request expressions embedded in shell commands.
 */
predicate interpolatesPullRequestInput(string workflowContent) {
  workflowContent.regexpMatch(
    "(?is).*run\\s*:\\s*([\\s\\S]{0,1000})"
    + "\\$\\{\\{\\s*github\\.event\\.pull_request\\."
    + "(title|body|head\\.ref|head\\.label)\\s*\\}\\}.*"
  )
}

/**
 * Analyze workflow files represented by workflow steps.
 */
from WorkflowStep step
where
  (
    usesPullRequestTarget(step.getRun()) and
    checksOutPullRequestCode(step.getRun())
  )
  or
  requestsWritePermissions(step.getRun())
  or
  interpolatesPullRequestInput(step.getRun())
select step,
  "Potentially insecure pull-request workflow configuration. "
  + "Review privileged event triggers, checkout references, write permissions "
  + "and untrusted shell interpolation. Use least-privilege permissions "
  + "and isolate untrusted pull-request execution."
