/**
 * @name Unsafe shell interpolation in GitHub Actions
 * @description Detects potentially untrusted data flowing into shell
 *              command execution in JavaScript-based GitHub Actions.
 *              Review whether externally controlled values are incorporated
 *              into commands without safe argument separation or validation.
 * @kind path-problem
 * @problem.severity error
 * @security-severity 8.0
 * @precision medium
 * @id medorbits/actions/unsafe-shell-interpolation
 * @tags security
 *       external/cwe/cwe-078
 *       external/cwe/cwe-089
 */

import javascript
import semmle.javascript.dataflow.DataFlow
import semmle.javascript.security.dataflow.CommandInjectionQuery

/**
 * Source: externally influenced values.
 *
 * This is a conservative source model covering common environment,
 * process argument, and request-derived values. Extend it with
 * application-specific GitHub Actions input APIs when appropriate.
 */
module ActionsShellConfig implements DataFlow::ConfigSig {
  predicate isSource(DataFlow::Node source) {
    exists(DataFlow::CallNode call |
      source = call
      and
      (
        call.getCalleeName() = "getInput"
        or
        call.getCalleeName() = "getenv"
        or
        call.getCalleeName() = "parseArgs"
      )
    )
    or
    exists(DataFlow::PropRead prop |
      source = prop
      and
      prop.getPropertyName() = [
        "GITHUB_EVENT_PATH",
        "GITHUB_WORKSPACE",
        "GITHUB_REF",
        "GITHUB_SHA",
        "GITHUB_HEAD_REF",
        "GITHUB_BASE_REF"
      ]
    )
  }

  /**
   * Sink: values passed to common command-execution APIs.
   */
  predicate isSink(DataFlow::Node sink) {
    exists(DataFlow::CallNode call |
      sink = call.getArgument(0)
      and
      (
        call.getCalleeName() = "exec"
        or
        call.getCalleeName() = "execSync"
        or
        call.getCalleeName() = "spawn"
        or
        call.getCalleeName() = "spawnSync"
      )
    )
  }
}

module ActionsShellFlow = DataFlow::Global<ActionsShellConfig>;

from
  ActionsShellFlow::PathNode source,
  ActionsShellFlow::PathNode sink
where
  ActionsShellFlow::flowPath(source, sink)
select sink.getNode(), source, sink,
  "Potentially untrusted input reaches a shell command. Use argument arrays with shell execution disabled where possible, and validate or safely encode untrusted values."
