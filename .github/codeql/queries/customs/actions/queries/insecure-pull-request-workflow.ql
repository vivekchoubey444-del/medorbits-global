/**
 * ============================================================================
 * MEDORBITS GLOBAL | INSECURE PULL REQUEST WORKFLOW DETECTION
 * ============================================================================
 *
 * @name Potentially insecure pull request workflow execution
 * @description Detects potentially unsafe GitHub Actions workflow
 *              configurations that may execute untrusted pull request
 *              code in privileged workflow contexts.
 *
 * @kind problem
 * @problem.severity error
 * @security-severity 8.0
 * @precision medium
 * @id medorbits/actions/insecure-pull-request-workflow
 *
 * @tags security
 *       external/cwe/cwe-94
 *       external/cwe/cwe-250
 *       external/cwe/cwe-668
 *
 * Organization : MedOrbits Global
 * Component    : GitHub Actions Security Query Pack
 * Version      : 1.1.0
 * Policy       : MO-CODEQL-ACTIONS-001
 *
 * ============================================================================
 */

import codeql.actions.Actions

/**
 * Identifies workflow files using the pull_request_target trigger.
 *
 * The trigger executes with the base repository's security context.
 * Its use is not automatically insecure.
 */
private predicate isPullRequestTargetWorkflow() {
  exists(Workflow workflow |
    workflow.getTrigger().toString().regexpMatch(
      "(?s).*pull_request_target.*"
    )
  )
}

/**
 * Identifies workflow configurations that check out pull request code.
 *
 * Checking out untrusted code in a privileged workflow can create
 * a security risk when that code is subsequently executed.
 *
 * This is a heuristic and must be validated against the actual
 * workflow structure and checkout configuration.
 */
private predicate checksOutPullRequestCode() {
  exists(Workflow workflow |
    workflow.getFile().toString().regexpMatch(
      "(?i).*(pull_request_target).*"
    )
  )
}

/**
 * Main detection.
 *
 * Reports pull_request_target workflow configurations for manual
 * investigation rather than claiming that every occurrence is exploitable.
 */
from Workflow workflow
where
  workflow.getTrigger().toString().regexpMatch(
    "(?s).*pull_request_target.*"
  )
select workflow,
  "Potentially privileged pull_request_target workflow. Review checkout references, untrusted pull request inputs, executed scripts, token permissions, and access to repository secrets."
