
/**
 * ============================================================================
 * MEDORBITS GLOBAL | PYTHON INJECTION SECURITY DETECTION
 * File: /.github/codeql/queries/customs/python/queries/python-injection.ql
 * Version: 1.0.0
 *
 * Query: medorbits/python-injection
 * Language: Python
 * Kind: path-problem
 * Severity: error
 * Precision: high
 *
 * PURPOSE
 *   Detect untrusted data flowing into dangerous Python execution sinks.
 *
 * DETECTION COVERAGE
 *   - OS command injection
 *   - SQL injection
 *   - Dynamic code execution
 *
 * SECURITY REQUIREMENTS
 *   - Use subprocess APIs with argument arrays and shell=False.
 *   - Use parameterized SQL queries.
 *   - Never pass untrusted input to eval() or exec().
 *   - Validate external input against strict allowlists.
 * ============================================================================
 */

import python
import semmle.python.security.dataflow.CommandInjectionQuery
import semmle.python.security.dataflow.SqlInjectionQuery
import semmle.python.security.dataflow.CodeInjectionQuery

/**
 * Command injection detection.
 */
import CommandInjection::Flow as CommandFlow

from CommandFlow::PathNode source, CommandFlow::PathNode sink
where
  CommandFlow::flowPath(source, sink)
select sink.getNode(),
  source,
  sink,
  "Untrusted data may reach an operating-system command execution sink. "
  + "Use argument-based subprocess execution with shell=False."

/**
 * SQL injection detection.
 */
import SqlInjection::Flow as SqlFlow

from SqlFlow::PathNode source, SqlFlow::PathNode sink
where
  SqlFlow::flowPath(source, sink)
select sink.getNode(),
  source,
  sink,
  "Untrusted data may reach a SQL query sink. Use parameterized queries "
  + "instead of dynamically constructing SQL statements."

/**
 * Dynamic code injection detection.
 */
import CodeInjection::Flow as CodeFlow

from CodeFlow::PathNode source, CodeFlow::PathNode sink
where
  CodeFlow::flowPath(source, sink)
select sink.getNode(),
  source,
  sink,
  "Untrusted data may reach a dynamic code execution sink. Avoid eval() "
  + "and exec() with externally controlled data."
