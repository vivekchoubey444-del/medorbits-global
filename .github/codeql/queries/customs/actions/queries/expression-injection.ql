/**
 * @name Potential dynamic expression injection in GitHub Actions
 * @description Detects JavaScript eval calls that may execute dynamically
 *              constructed code in custom GitHub Actions implementations.
 *              Review whether untrusted action inputs or environment values
 *              can influence the evaluated expression.
 * @kind problem
 * @problem.severity error
 * @security-severity 8.0
 * @precision low
 * @id medorbits/actions/expression-injection
 * @tags security
 *       external/cwe/cwe-094
 *       external/cwe/cwe-095
 *       external/cwe/cwe-116
 */

import javascript

/**
 * Identifies direct calls to the JavaScript eval function.
 *
 * This is a sink-oriented heuristic. It does not establish data flow
 * from GitHub Actions expressions, workflow inputs, or environment
 * variables into the evaluated argument.
 */
from CallExpr call
where
  call.getCalleeName() = "eval"
select call,
  "Potential dynamic code execution through eval(). Review whether untrusted GitHub Actions inputs or environment values can influence this expression."
