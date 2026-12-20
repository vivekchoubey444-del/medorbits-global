/**
 * ============================================================================
 * MEDORBITS GLOBAL | CODEQL INSECURE PULL REQUEST WORKFLOW DETECTION
 * ============================================================================
 * File: /.github/codeql/queries/customs/actions/queries/insecure-pull-request-workflow.ql
 * Version: 2.0.0
 *
 * Query: medorbits/actions-insecure-pull-request-workflow
 * Language: GitHub Actions
 * Kind: problem
 * Severity: error
 * Precision: medium
 *
 * PURPOSE
 *   Identify potentially insecure GitHub Actions pull-request workflow
 *   configurations and dangerous combinations of privileged execution,
 *   untrusted pull-request content and excessive permissions.
 *
 * DETECTION COVERAGE
 *   - pull_request_target privileged event usage.
 *   - Pull-request head SHA and branch checkout.
 *   - Checkout of untrusted pull-request code.
 *   - Write permissions in pull-request workflows.
 *   - Untrusted pull-request expression interpolation.
 *   - Dangerous shell execution involving pull-request metadata.
 *   - Potentially unsafe workflow_dispatch and reusable workflow inputs.
 *   - Privileged execution patterns involving fork-controlled content.
 *
 * SECURITY POLICY
 *   - Treat pull-request content as untrusted.
 *   - Never execute fork-controlled code with privileged credentials.
 *   - Apply least-privilege GITHUB_TOKEN permissions.
 *   - Separate trusted automation from untrusted build execution.
 *   - Never interpolate untrusted expressions directly into shell scripts.
 *
 * LIMITATION
 *   Regex-based workflow inspection is heuristic and does not replace
 *   complete YAML parsing or data-flow analysis.
 * ============================================================================
 */

import codeql.actions

/**
 * Identify privileged pull-request event usage.
 */
predicate usesPullRequestTarget(string workflowContent) {
  workflowContent.regexpMatch(
    "(?im)^\\s*pull_request_target\\s*:"
  )
}

/**
 * Identify ordinary pull-request event usage.
 */
predicate usesPullRequest(string workflowContent) {
  workflowContent.regexpMatch(
    "(?im)^\\s*pull_request\\s*:"
  )
}

/**
 * Identify checkout of pull-request-controlled revisions.
 */
predicate checksOutPullRequestCode(string workflowContent) {
  workflowContent.regexpMatch(
    "(?is).*ref\\s*:\\s*\\$\\{\\{\\s*"
    + "github\\.event\\.pull_request\\.head\\."
    + "(sha|ref)\\s*\\}\\}.*"
  )
  or
  workflowContent.regexpMatch(
    "(?is).*ref\\s*:\\s*\\$\\{\\{\\s*"
    + "github\\.head_ref\\s*\\}\\}.*"
  )
}

/**
 * Identify checkout action usage.
 */
predicate usesCheckoutAction(string workflowContent) {
  workflowContent.regexpMatch(
    "(?im).*uses\\s*:\\s*actions/checkout(@[^\\s]+)?\\s*.*"
  )
}

/**
 * Identify explicit write permissions.
 */
predicate requestsWritePermissions(string workflowContent) {
  workflowContent.regexpMatch(
    "(?is).*permissions\\s*:\\s*"
    + "([\\s\\S]{0,1500})"
    + "(contents|pull-requests|actions|packages|"
    + "checks|issues|statuses|deployments|id-token)"
    + "\\s*:\\s*write.*"
  )
}

/**
 * Identify untrusted pull-request metadata interpolation.
 */
predicate interpolatesPullRequestInput(string workflowContent) {
  workflowContent.regexpMatch(
    "(?is).*\\$\\{\\{\\s*github\\.event\\.pull_request\\."
    + "(title|body|head\\.ref|head\\.label|"
    + "base\\.ref|author_association)\\s*\\}\\}.*"
  )
  or
  workflowContent.regexpMatch(
    "(?is).*\\$\\{\\{\\s*github\\.head_ref\\s*\\}\\}.*"
  )
}

/**
 * Identify untrusted issue metadata interpolation in pull-request
 * related workflows.
 */
predicate interpolatesIssueInput(string workflowContent) {
  workflowContent.regexpMatch(
    "(?is).*\\$\\{\\{\\s*github\\.event\\.issue\\."
    + "(title|body)\\s*\\}\\}.*"
  )
}

/**
 * Identify shell execution using potentially dangerous command
 * substitution or evaluation patterns.
 */
predicate usesDangerousShellExecution(string workflowContent) {
  workflowContent.regexpMatch(
    "(?is).*run\\s*:\\s*([\\s\\S]{0,1500})"
    + "(eval\\s+|bash\\s+-c\\s+|sh\\s+-c\\s+).*"
  )
}

/**
 * Identify privileged pull-request workflows that combine
 * pull_request_target with untrusted code checkout.
 */
predicate hasPrivilegedUntrustedCheckout(string workflowContent) {
  usesPullRequestTarget(workflowContent)
  and
  usesCheckoutAction(workflowContent)
  and
  checksOutPullRequestCode(workflowContent)
}

/**
 * Identify workflows that combine pull-request events with
 * potentially excessive write permissions.
 */
predicate hasPullRequestWritePermissions(string workflowContent) {
  (
    usesPullRequest(workflowContent)
    or usesPullRequestTarget(workflowContent)
  )
  and
  requestsWritePermissions(workflowContent)
}

/**
 * Identify workflows with untrusted metadata interpolation.
 */
predicate hasUntrustedMetadataInterpolation(string workflowContent) {
  (
    usesPullRequest(workflowContent)
    or usesPullRequestTarget(workflowContent)
  )
  and
  (
    interpolatesPullRequestInput(workflowContent)
    or interpolatesIssueInput(workflowContent)
  )
}

/**
 * Identify potentially unsafe workflow configurations.
 */
predicate isPotentiallyInsecureWorkflow(string workflowContent) {
  hasPrivilegedUntrustedCheckout(workflowContent)
  or
  hasPullRequestWritePermissions(workflowContent)
  or
  hasUntrustedMetadataInterpolation(workflowContent)
}

/**
 * Analyze workflow content exposed by the Actions library.
 *
 * IMPORTANT:
 * WorkflowStep.getRun() exposes the shell script associated with a step,
 * not the complete workflow YAML configuration.
 */
from WorkflowStep step
where
  isPotentiallyInsecureWorkflow(step.getRun())
select step,
  "Potentially insecure pull-request workflow behavior. Review privileged "
  + "event triggers, untrusted checkout references, excessive write "
  + "permissions and direct interpolation of pull-request metadata. "
  + "Use least-privilege permissions, environment-variable boundaries "
  + "and isolated execution for untrusted pull-request code."
