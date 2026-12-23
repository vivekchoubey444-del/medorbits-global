/**
 * ============================================================================
 * MEDORBITS GLOBAL | CODEQL JAVASCRIPT COMMAND INJECTION DETECTION
 * ============================================================================
 * File: .github/codeql/queries/customs/javascript/queries/command-injection.ql
 * Version: 2.1.0
 * Project version: 3.2.3
 * Policy: MO-CODEQL-JAVASCRIPT-001
 *
 * Query: medorbits/javascript-command-injection
 * Language: JavaScript / TypeScript
 * Kind: path-problem
 * Severity: error
 * Security severity: 9.8
 * Precision: high
 *
 * PURPOSE
 *   Detect potentially untrusted data flowing into operating-system command
 *   execution APIs in JavaScript and TypeScript applications.
 *
 * DETECTION
 *   Uses the standard CodeQL command-injection taint-tracking configuration.
 *
 * SOURCES
 *   - HTTP request parameters and bodies.
 *   - URL query parameters.
 *   - HTTP headers.
 *   - Environment-controlled input.
 *   - External API responses.
 *
 * SINKS
 *   - child_process.exec().
 *   - child_process.execSync().
 *   - child_process.execFile() where shell execution is enabled.
 *   - child_process.spawn() where shell execution is enabled.
 *   - Other sinks modeled by the standard CodeQL library.
 *
 * SECURITY REQUIREMENTS
 *   - Prefer execFile() or spawn() with argument arrays.
 *   - Keep shell execution disabled.
 *   - Validate arguments using strict allowlists.
 *   - Never concatenate untrusted input into shell commands.
 *
 * VALIDATION
 *   Compilation and regression testing are required before release.
 * ============================================================================
 */

/**
 * @name Potential command injection
 * @description Untrusted data flowing into operating-system command execution
 *              APIs may allow an attacker to execute arbitrary commands.
 * @kind path-problem
 * @problem.severity error
 * @security-severity 9.8
 * @precision high
 * @id medorbits/javascript-command-injection
 * @tags security
 *       external/cwe/cwe-078
 *       external/cwe/cwe-088
 */

import javascript
import semmle.javascript.security.dataflow.CommandInjectionQuery

/**
 * Standard CodeQL command-injection flow graph.
 */
import CommandInjectionFlow::PathGraph

/**
 * Report paths from untrusted sources to command execution sinks.
 */
from
  CommandInjectionFlow::PathNode source,
  CommandInjectionFlow::PathNode sink
where
  CommandInjectionFlow::flowPath(source, sink)
select
  sink.getNode(),
  source,
  sink,
  "Potential command injection: this command depends on an untrusted $@. "
  + "Avoid shell command construction and use argument-based process APIs "
  + "with shell execution disabled.",
  source.getNode(),
  "user-provided value"
