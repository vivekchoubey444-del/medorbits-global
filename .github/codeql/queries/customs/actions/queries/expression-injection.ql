/**
 * @name Potential dynamic expression injection in JavaScript actions
 * @description Detects direct JavaScript eval() calls that may execute
 *              dynamically constructed code in custom GitHub Actions.
 *              Review whether untrusted action inputs, environment values,
 *              or external data can influence the evaluated argument.
 * @kind problem
 * @problem.severity error
 * @security-severity 8.0
 * @precision low
 * @id medorbits/javascript/expression-injection
 * @tags security
 *       external/cwe/cwe-094
 *       external/cwe/cwe-095
 *       external/cwe/cwe-116
 */

import javascript

/**
 * Identifies direct calls to the JavaScript eval function.
 *
 * This is a sink-oriented heuristic.
 * It does not establish whether the argument contains untrusted data.
 *
 * Review findings manually and consider replacing dynamic execution
 * with safer parsing or explicit application logic.
 */
from CallExpr call
where
  call.getCalleeName() = "eval"
select call,
  "Potential dynamic code execution through eval(). Review whether untrusted action inputs, environment variables, or external data can influence the evaluated argument."
