/**
 * @name Potentially unsafe command execution in GitHub Actions
 * @description Identifies potentially dangerous shell execution calls in
 *              JavaScript-based GitHub Actions implementations. Review
 *              whether pull-request-controlled input can reach these
 *              execution points, particularly in privileged workflows.
 * @kind problem
 * @problem.severity error
 * @security-severity 8.0
 * @precision low
 * @id medorbits/actions/insecure-pull-request-workflow
 * @tags security
 *       external/cwe/cwe-078
 *       external/cwe/cwe-088
 */

import javascript

/**
 * Identifies potentially dangerous process-execution functions.
 */
private predicate isShellExecutionFunction(CallExpr call) {
  call.getCalleeName() = [
    "exec",
    "execSync",
    "spawn",
    "spawnSync",
    "execFile",
    "execFileSync"
  ]
}

/**
 * Finds JavaScript calls that may execute external commands.
 *
 * This is a heuristic. It does not establish that untrusted pull-request
 * input reaches the command or that the call executes with elevated
 * GitHub Actions permissions.
 */
from CallExpr call
where
  isShellExecutionFunction(call)
select call,
  "Potentially unsafe command execution in a GitHub Actions implementation. Review shell usage, pull-request-controlled input, workflow permissions, and command argument handling."
