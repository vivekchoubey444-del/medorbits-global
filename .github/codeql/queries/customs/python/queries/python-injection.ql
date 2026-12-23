/**
 * ============================================================================
 * MEDORBITS GLOBAL | PYTHON INJECTION SECURITY DETECTION
 * ============================================================================
 * File: .github/codeql/queries/customs/python/queries/python-injection.ql
 * Version: 2.1.0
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
 *   - Uses official CodeQL Python security configurations.
 *   - Uses global taint tracking.
 *   - Reuses framework-aware sources, sinks and sanitizers.
 *   - Reports independently detected injection vulnerabilities.
 *
 * LIMITATIONS
 *   - Reports problem alerts without path visualization.
 *   - Uses a unified severity classification.
 *   - Does not replace dedicated vulnerability-specific queries.
 * ============================================================================
 */

/**
 * @name Python injection vulnerabilities
 * @description Detects untrusted data reaching command execution, SQL execution,
 *              or dynamic code execution sinks.
 * @kind problem
 * @problem.severity error
 * @precision high
 * @id medorbits/python-injection
 * @tags security
 *       external/cwe/cwe-078
 *       external/cwe/cwe-088
 *       external/cwe/cwe-089
 *       external/cwe/cwe-094
 *       external/cwe/cwe-095
 *       external/cwe/cwe-116
 */

import python

import semmle.python.security.dataflow.CommandInjectionQuery
import semmle.python.security.dataflow.SqlInjectionQuery
import semmle.python.security.dataflow.CodeInjectionQuery

// ============================================================================
// 01. COMMAND INJECTION
// ============================================================================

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
// 02. SQL INJECTION
// ============================================================================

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
// 03. DYNAMIC CODE INJECTION
// ============================================================================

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
// 04. VULNERABILITY CLASSIFICATION
// ============================================================================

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
  ": untrusted data may reach a dangerous execution sink. "
  + "Use safe APIs, parameterized operations and context-appropriate "
  + "input validation."
