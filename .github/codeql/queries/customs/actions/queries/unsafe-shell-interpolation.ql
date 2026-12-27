/**
 * ============================================================================
 * MEDORBITS GLOBAL | UNSAFE SHELL INTERPOLATION DETECTION
 * ============================================================================
 *
 * @name Unsafe shell interpolation in JavaScript actions
 * @description Detects potentially untrusted data flowing into shell
 *              command execution in JavaScript and TypeScript applications,
 *              including custom GitHub Actions implementations.
 *
 * @kind path-problem
 * @problem.severity error
 * @security-severity 8.0
 * @precision medium
 * @id medorbits/javascript/unsafe-shell-interpolation
 *
 * @tags security
 *       external/cwe/cwe-078
 *       external/cwe/cwe-089
 *
 * Organization : MedOrbits Global
 * Component    : JavaScript Security Query Pack
 * Version      : 1.1.0
 * Policy       : MO-CODEQL-JS-001
 *
 * ============================================================================
 */

import javascript
import semmle.javascript.dataflow.DataFlow
import semmle.javascript.dataflow.TaintTracking

/**
 * ActionsShellConfig
 *
 * Defines untrusted sources and command-execution sinks.
 *
 * Sources:
 * - GitHub Actions Toolkit input functions.
 * - Node.js process environment values.
 * - Process command-line arguments.
 *
 * Sinks:
 * - child_process.exec()
 * - child_process.execSync()
 *
 * This configuration deliberately focuses on APIs that execute
 * shell command strings.
 */
module ActionsShellConfig implements DataFlow::ConfigSig {

  /**
   * Identifies externally influenced values.
   */
  predicate isSource(DataFlow::Node source) {

    // GitHub Actions Toolkit input APIs.
    exists(DataFlow::CallNode call |
      source = call
      and
      call.getCalleeName() = [
        "getInput",
        "getMultilineInput",
        "getBooleanInput"
      ]
    )

    or

    // Node.js environment and argument objects.
    exists(DataFlow::PropRead prop |
      source = prop
      and
      prop.getPropertyName() = [
        "env",
        "argv"
      ]
    )
  }

  /**
   * Identifies command strings passed to shell-execution APIs.
   */
  predicate isSink(DataFlow::Node sink) {

    exists(DataFlow::CallNode call |
      sink = call.getArgument(0)
      and
      call.getCalleeName() = [
        "exec",
        "execSync"
      ]
    )
  }
}

/**
 * Global taint-tracking configuration.
 */
module ActionsShellFlow =
  TaintTracking::Global<ActionsShellConfig>;

/**
 * Path graph for security-flow visualization.
 */
import ActionsShellFlow::PathGraph

/**
 * Reports untrusted data reaching shell command execution.
 */
from
  ActionsShellFlow::PathNode source,
  ActionsShellFlow::PathNode sink
where
  ActionsShellFlow::flowPath(source, sink)
select
  sink.getNode(),
  source,
  sink,
  "Potentially untrusted input reaches shell command execution. Avoid constructing shell command strings from external data. Prefer argument arrays with shell execution disabled and validate inputs."
