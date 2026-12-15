
/**
 * ============================================================================
 * MEDORBITS GLOBAL | CODEQL JAVASCRIPT COMMAND INJECTION DETECTION
 * File: /.github/codeql/queries/customs/javascript/queries/command-injection.ql
 * Version: 1.0.0
 *
 * Query: medorbits/javascript-command-injection
 * Language: JavaScript / TypeScript
 * Kind: path-problem
 * Severity: error
 * Precision: high
 *
 * PURPOSE
 *   Detect untrusted data flowing into operating-system command execution APIs.
 *
 * SOURCES
 *   - HTTP request parameters
 *   - URL query parameters
 *   - Request bodies
 *   - Environment-controlled input
 *
 * SINKS
 *   - child_process.exec()
 *   - child_process.execSync()
 *   - child_process.execFile() with shell execution
 *   - child_process.spawn() with shell execution
 *
 * SECURITY
 *   Prefer execFile() or spawn() with argument arrays and shell disabled.
 *   Validate arguments against strict allowlists.
 * ============================================================================
 */

import javascript
import semmle.javascript.security.dataflow.CommandInjectionQuery

/**
 * The standard CodeQL CommandInjectionQuery library performs source-to-sink
 * analysis and models sanitization and command execution behavior.
 */
import CommandInjection::Flow

from CommandInjection::Flow::PathNode source,
     CommandInjection::Flow::PathNode sink
where
  CommandInjection::Flow::flowPath(source, sink)
select sink.getNode(),
  source,
  sink,
  "This command execution operation may receive untrusted input. "
  + "Avoid shell command construction and use argument-based process APIs."
