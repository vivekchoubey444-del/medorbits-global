/**
 * ============================================================================
 * MEDORBITS GLOBAL | CODEQL WORKFLOW PERMISSIONS AUDIT
 * ============================================================================
 * File: /.github/codeql/queries/customs/actions/queries/workflow-permissions.ql
 * Version: 2.0.0
 *
 * Query: medorbits/actions-excessive-workflow-permissions
 * Language: GitHub Actions
 * Kind: problem
 * Severity: warning
 * Precision: medium
 *
 * PURPOSE
 *   Identify potentially excessive GitHub Actions token permissions,
 *   unrestricted write access and missing least-privilege configuration.
 *
 * DETECTION COVERAGE
 *   - permissions: write-all
 *   - Wildcard write permissions.
 *   - Broad repository write permissions.
 *   - Contents write access.
 *   - Pull-request and issue write access.
 *   - Actions and checks write access.
 *   - Deployment and package write access.
 *   - Security-events write access.
 *   - ID-token write access.
 *   - Missing explicit permission declarations.
 *
 * SECURITY POLICY
 *   - Default to permissions: {} where appropriate.
 *   - Grant only permissions required by individual jobs.
 *   - Prefer read-only access.
 *   - Separate build, validation and deployment privileges.
 *   - Review third-party actions receiving privileged tokens.
 *
 * LIMITATION
 *   WorkflowStep.getRun() represents a shell script, not the complete
 *   workflow YAML. Workflow-level permissions must be inspected using
 *   a workflow configuration parser.
 * ============================================================================
 */

import codeql.actions

/**
 * Detect unrestricted write-all permissions.
 */
predicate hasWriteAllPermissions(string workflowContent) {
  workflowContent.regexpMatch(
    "(?im)^\\s*permissions\\s*:\\s*write-all\\s*(#.*)?$"
  )
}

/**
 * Detect wildcard write permissions.
 */
predicate hasWildcardWritePermissions(string workflowContent) {
  workflowContent.regexpMatch(
    "(?is).*permissions\\s*:\\s*"
    + "([\\s\\S]{0,500})"
    + "\\*\\s*:\\s*write.*"
  )
}

/**
 * Detect explicit broad write permissions.
 */
predicate hasBroadWritePermissions(string workflowContent) {
  workflowContent.regexpMatch(
    "(?is).*permissions\\s*:\\s*"
    + "([\\s\\S]{0,1500})"
    + "(contents|actions|checks|deployments|packages|"
    + "pull-requests|issues|security-events|id-token|"
    + "statuses|discussions|attestations)"
    + "\\s*:\\s*write.*"
  )
}

/**
 * Detect repository-wide write permission indicators.
 */
predicate hasRepositoryWritePermissions(string workflowContent) {
  workflowContent.regexpMatch(
    "(?is).*permissions\\s*:\\s*"
    + "([\\s\\S]{0,1000})"
    + "contents\\s*:\\s*write.*"
  )
}

/**
 * Detect pull-request and issue write permissions.
 */
predicate hasCollaborationWritePermissions(string workflowContent) {
  workflowContent.regexpMatch(
    "(?is).*permissions\\s*:\\s*"
    + "([\\s\\S]{0,1000})"
    + "(pull-requests|issues|discussions)"
    + "\\s*:\\s*write.*"
  )
}

/**
 * Detect deployment-related write permissions.
 */
predicate hasDeploymentWritePermissions(string workflowContent) {
  workflowContent.regexpMatch(
    "(?is).*permissions\\s*:\\s*"
    + "([\\s\\S]{0,1000})"
    + "(deployments|packages|id-token|attestations)"
    + "\\s*:\\s*write.*"
  )
}

/**
 * Detect missing explicit permission declarations.
 *
 * This predicate is only meaningful when workflowContent represents
 * the complete workflow configuration.
 */
predicate lacksExplicitPermissions(string workflowContent) {
  not workflowContent.regexpMatch(
    "(?im)^\\s*permissions\\s*:.*"
  )
}

/**
 * Identify potentially excessive permission configurations.
 */
predicate hasExcessivePermissions(string workflowContent) {
  hasWriteAllPermissions(workflowContent)
  or
  hasWildcardWritePermissions(workflowContent)
  or
  hasBroadWritePermissions(workflowContent)
}

/**
 * Identify potentially insufficiently restricted configurations.
 */
predicate requiresPermissionReview(string workflowContent) {
  hasExcessivePermissions(workflowContent)
  or
  hasRepositoryWritePermissions(workflowContent)
  or
  hasCollaborationWritePermissions(workflowContent)
  or
  hasDeploymentWritePermissions(workflowContent)
  or
  lacksExplicitPermissions(workflowContent)
}

/**
 * Report potentially excessive GitHub Actions permissions.
 *
 * IMPORTANT:
 * This step-level implementation only detects permission declarations
 * if they are actually represented in the analyzed string.
 */
from WorkflowStep step
where
  requiresPermissionReview(step.getRun())
select step,
  "Review GitHub Actions permissions for excessive privileges or missing "
  + "least-privilege configuration. Define explicit minimum permissions "
  + "at workflow and job level. Prefer permissions: {} as the workflow "
  + "baseline and grant narrowly scoped permissions only where required."
