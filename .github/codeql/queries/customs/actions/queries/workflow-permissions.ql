/**
 * ============================================================================
 * MEDORBITS GLOBAL | CODEQL WORKFLOW PERMISSIONS AUDIT
 * File: /.github/codeql/queries/customs/actions/queries/workflow-permissions.ql
 * Version: 1.0.0
 *
 * Query: medorbits/actions-excessive-workflow-permissions
 * Language: GitHub Actions
 * Kind: problem
 * Severity: warning
 * Precision: medium
 *
 * PURPOSE
 *   Identify potentially excessive GitHub Actions workflow permissions.
 *
 * DETECTION
 *   - Unrestricted write-all permissions.
 *   - Repository-wide write permissions.
 *   - Excessive contents permissions.
 *   - Pull request write permissions.
 *   - Deployment and package write permissions.
 *   - Missing explicit least-privilege configuration.
 *
 * SECURITY
 *   - Default to permissions: {}
 *   - Grant only the permissions required by each job.
 *   - Prefer read-only access.
 *   - Separate build, validation and deployment privileges.
 * ============================================================================
 */

import codeql.actions

/**
 * Detect unrestricted write permissions.
 */
predicate hasWriteAllPermissions(string workflowContent) {
  workflowContent.regexpMatch(
    "(?is).*permissions\\s*:\\s*write-all.*"
  )
}

/**
 * Detect wildcard write permissions.
 */
predicate hasWildcardWritePermissions(string workflowContent) {
  workflowContent.regexpMatch(
    "(?is).*permissions\\s*:\\s*\\*\\s*:\\s*write.*"
  )
}

/**
 * Detect explicit repository-wide write permissions.
 */
predicate hasBroadWritePermissions(string workflowContent) {
  workflowContent.regexpMatch(
    "(?is).*permissions\\s*:\\s*([\\s\\S]{0,1500})"
    + "(contents|actions|checks|deployments|packages|"
    + "pull-requests|issues|security-events|id-token)"
    + "\\s*:\\s*write.*"
  )
}

/**
 * Detect missing explicit permission declarations.
 *
 * This is a heuristic and must be reviewed at workflow scope.
 */
predicate lacksExplicitPermissions(string workflowContent) {
  not workflowContent.regexpMatch(
    "(?is).*permissions\\s*:.*"
  )
}

/**
 * Report excessive or missing workflow permissions.
 */
from WorkflowStep step
where
  hasWriteAllPermissions(step.getRun())
  or
  hasWildcardWritePermissions(step.getRun())
  or
  hasBroadWritePermissions(step.getRun())
  or
  lacksExplicitPermissions(step.getRun())
select step,
  "Review GitHub Actions permissions. Broad write access or missing "
  + "explicit least-privilege permissions may expose repository resources. "
  + "Define minimum required permissions at workflow and job level."
