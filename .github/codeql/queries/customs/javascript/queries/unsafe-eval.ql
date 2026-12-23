/**
 * ============================================================================
 * MEDORBITS GLOBAL | CODEQL JAVASCRIPT UNSAFE EVALUATION DETECTION
 * ============================================================================
 * File: .github/codeql/queries/customs/javascript/queries/unsafe-eval.ql
 * Version: 2.1.0
 * Project version: 3.2.3
 * Policy: MO-CODEQL-JAVASCRIPT-001
 *
 * Query: medorbits/javascript-unsafe-eval
 * Language: JavaScript / TypeScript
 * Kind: path-problem
 * Severity: error
 * Security severity: 9.3
 * Precision: high
 *
 * PURPOSE
 *   Detect untrusted data flowing into dynamic JavaScript code evaluation.
 *
 * DETECTION
 *   Uses the standard CodeQL code-injection taint-tracking model.
 *
 * SECURITY COVERAGE
 *   - Direct eval() usage.
 *   - Function-constructor evaluation.
 *   - Other dynamic evaluation sinks modeled by CodeQL.
 *   - Framework expression evaluation modeled by the standard library.
 *
 * LIMITATIONS
 *   - Coverage depends on standard CodeQL source and sink models.
 *   - Custom evaluation frameworks may require additional modeling.
 *   - Constant expressions and dynamically constructed code require
 *     contextual review.
 *
 * SECURITY REQUIREMENTS
 *   - Avoid evaluating user-controlled strings as JavaScript.
 *   - Prefer JSON.parse() for JSON data.
 *   - Avoid dynamically constructing executable functions.
 *   - Use allowlisted operations instead of dynamic method invocation.
 *   - Apply context-specific validation and sanitization.
 * ============================================================================
 */

/**
 * @name Code injection through dynamic evaluation
 * @description Evaluating untrusted data as JavaScript code may allow
 *              arbitrary code execution.
 * @kind path-problem
 * @problem.severity error
 * @security-severity 9.3
 * @precision high
 * @id medorbits/javascript-unsafe-eval
 * @tags security
 *       external/cwe/cwe-094
 *       external/cwe/cwe-095
 *       external/cwe/cwe-079
 *       external/cwe/cwe-116
 */

import javascript
import semmle.javascript.security.dataflow.CodeInjectionQuery

/**
 * Standard CodeQL code-injection path graph.
 */
import CodeInjectionFlow::PathGraph

/**
 * Report untrusted data reaching a dynamic code-evaluation sink.
 */
from
  CodeInjectionFlow::PathNode source,
  CodeInjectionFlow::PathNode sink
where
  CodeInjectionFlow::flowPath(source, sink)
select
  sink.getNode(),
  source,
  sink,
  "Potential code injection: this dynamic evaluation depends on a $@. "
  + "Avoid evaluating untrusted strings as JavaScript. Use safe data "
  + "parsing or an explicitly allowlisted operation instead.",
  source.getNode(),
  "user-controlled value"
