/**
 * @name Potentially unsafe GitHub Actions permission handling
 * @description Identifies JavaScript code that accesses or modifies
 *              GitHub Actions permission-related configuration.
 *              Review whether workflow permissions follow the principle
 *              of least privilege and whether tokens are appropriately scoped.
 * @kind problem
 * @problem.severity warning
 * @security-severity 6.0
 * @precision low
 * @id medorbits/actions/workflow-permissions
 * @tags security
 *       external/cwe/cwe-250
 *       external/cwe/cwe-269
 */

import javascript

/**
 * Identifies permission-related property names.
 */
private predicate isPermissionProperty(string name) {
  name = [
    "permissions",
    "permission",
    "GITHUB_TOKEN",
    "github_token",
    "token",
    "contents",
    "actions",
    "checks",
    "deployments",
    "issues",
    "packages",
    "pull-requests",
    "security-events",
    "statuses"
  ]
}

/**
 * Identifies access to permission-related configuration.
 */
from PropAccess access
where
  isPermissionProperty(access.getPropertyName())
select access,
  "Permission-related configuration or token access detected. Review workflow token scope, write permissions, and least-privilege requirements."
