/**
 * ============================================================================
 * MEDORBITS GLOBAL | PYTHON INJECTION SECURITY DETECTION
 * ============================================================================
 * File: /.github/codeql/queries/customs/python/queries/python-injection.ql
 * Version: 2.0.0
 *
 * Query: medorbits/python-injection
 * Language: Python
 * Kind: problem
 * Severity: error
 * Precision: high
 *
 * PURPOSE
 *   Detect untrusted data flowing into dangerous Python execution sinks.
 *
 * DETECTION COVERAGE
 *   01. Operating-system command injection.
 *   02. SQL injection.
 *   03. Dynamic code injection.
 *
 * ANALYSIS
 *   - Uses standard CodeQL Python security configurations.
 *   - Uses global taint tracking.
 *   - Reuses framework-aware sources and sinks.
 *   - Reports independently detected injection vulnerabilities.
 *
 * SECURITY REQUIREMENTS
 *   - Use subprocess APIs with argument arrays and shell=False.
 *   - Use parameterized SQL queries.
 *   - Never pass untrusted input to eval() or exec().
 *   - Validate external input against strict allowlists.
 *
 * LIMITATIONS
 *   This query produces problem alerts rather than individual path
 *   explanations. Use dedicated path-problem queries when path
 *   visualization is required.
 * ============================================================================
 */

import python

// ============================================================================
// 01. COMMAND INJECTION ANALYSIS
// ============================================================================

import semmle.python.security.dataflow.CommandInjectionQuery

/**
 * Detect untrusted data reaching operating-system command execution sinks.
 */
predicate hasCommandInjection(AstNode sink) {
  exists(
    CommandInjectionFlow::PathNode source,
    CommandInjectionFlow::PathNode flowSink
  |
    CommandInjectionFlow::flowPath(source, flowSink) and
    flowSink.getNode() = sink
  )
}

// ============================================================================
// 02. SQL INJECTION ANALYSIS
// ============================================================================

import semmle.python.security.dataflow.SqlInjectionQuery

/**
 * Detect untrusted data reaching SQL execution sinks.
 */
predicate hasSqlInjection(AstNode sink) {
  exists(
    SqlInjectionFlow::PathNode source,
    SqlInjectionFlow::PathNode flowSink
  |
    SqlInjectionFlow::flowPath(source, flowSink) and
    flowSink.getNode() = sink
  )
}

// ============================================================================
// 03. DYNAMIC CODE INJECTION ANALYSIS
// ============================================================================

import semmle.python.security.dataflow.CodeInjectionQuery

/**
 * Detect untrusted data reaching dynamic code execution sinks.
 */
predicate hasCodeInjection(AstNode sink) {
  exists(
    CodeInjectionFlow::PathNode source,
    CodeInjectionFlow::PathNode flowSink
  |
    CodeInjectionFlow::flowPath(source, flowSink) and
    flowSink.getNode() = sink
  )
}

// ============================================================================
// 04. UNIFIED VULNERABILITY CLASSIFICATION
// ============================================================================

/**
 * Identify the injection vulnerability associated with a sink.
 */
string getInjectionCategory(AstNode sink) {
  result = "OS command injection" and
  hasCommandInjection(sink)
  or
  result = "SQL injection" and
  hasSqlInjection(sink)
  or
  result = "Dynamic code injection" and
  hasCodeInjection(sink)
}

// ============================================================================
// 05. SECURITY FINDINGS
// ============================================================================

from AstNode sink, string category
where
  category = getInjectionCategory(sink)
select sink,
  "Potential " + category +
  " vulnerability: untrusted data may reach a dangerous execution sink. "
  + "Use context-appropriate parameterization, safe APIs and strict "
  + "input validation."
