/**
 * ============================================================================
 * MEDORBITS GLOBAL | CODEQL JAVASCRIPT COMMAND INJECTION DETECTION
 * ============================================================================
 * File: /.github/codeql/queries/customs/javascript/queries/command-injection.ql
 * Version: 2.0.0
 *
 * Query: medorbits/javascript-command-injection
 * Language: JavaScript / TypeScript
 * Kind: path-problem
 * Severity: error
 * Precision: high
 *
 * PURPOSE
 *   Detect untrusted data flowing into operating-system command execution
 *   APIs in JavaScript and TypeScript applications.
 *
 * SOURCES
 *   - HTTP request parameters.
 *   - URL query parameters.
 *   - Request bodies.
 *   - HTTP headers.
 *   - Environment-controlled input.
 *   - External API responses.
 *
 * SINKS
 *   - child_process.exec().
 *   - child_process.execSync().
 *   - child_process.execFile() with shell execution.
 *   - child_process.spawn() with shell execution.
 *   - Other sinks modeled by the standard CodeQL library.
 *
 * SECURITY
 *   - Prefer execFile() or spawn() with argument arrays.
 *   - Keep shell execution disabled.
 *   - Validate arguments against strict allowlists.
 *   - Never concatenate untrusted input into shell commands.
 *
 * ============================================================================
 */

import javascript
import semmle.javascript.security.dataflow.CommandInjectionQuery

/**
 * Standard CodeQL command-injection source-to-sink configuration.
 */
import CommandInjection::Flow

/**
 * Path graph for source-to-sink visualization.
 */
import CommandInjection::Flow::PathGraph

/**
 * Report untrusted data reaching a command execution sink.
 */
from CommandInjection::Flow::PathNode source,
     CommandInjection::Flow::PathNode sink
where
  CommandInjection::Flow::flowPath(source, sink)
select sink.getNode(),
  source,
  sink,
  "Potential operating-system command injection: untrusted data may reach "
  + "a command execution operation. Avoid shell command construction and "
  + "use argument-based process APIs with shell execution disabled."
