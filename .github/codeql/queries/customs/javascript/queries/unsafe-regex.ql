/**
 * ============================================================================
 * MEDORBITS GLOBAL | CODEQL JAVASCRIPT UNSAFE REGEX DETECTION
 * ============================================================================
 * File: .github/codeql/queries/customs/javascript/queries/unsafe-regex.ql
 * Version: 2.1.0
 * Project version: 3.2.3
 * Policy: MO-CODEQL-JAVASCRIPT-001
 *
 * Query: medorbits/javascript-unsafe-regex
 * Language: JavaScript / TypeScript
 * Kind: path-problem
 * Severity: error
 * Security severity: 7.5
 * Precision: high
 *
 * PURPOSE
 *   Detect untrusted input flowing into dynamically constructed regular
 *   expressions without appropriate metacharacter escaping.
 *
 * DETECTION
 *   Uses the standard CodeQL regular-expression injection data-flow model.
 *
 * SECURITY COVERAGE
 *   - User-controlled regular-expression construction.
 *   - Unescaped regular-expression metacharacters.
 *   - Potential modification of regular-expression behavior.
 *
 * LIMITATIONS
 *   - Does not independently identify every catastrophic backtracking pattern.
 *   - Custom regular-expression wrappers may require additional modeling.
 *   - ReDoS requires separate regular-expression complexity analysis.
 *
 * SECURITY REQUIREMENTS
 *   - Escape untrusted literal input before embedding it in a regular expression.
 *   - Avoid accepting arbitrary regular expressions from untrusted users.
 *   - Prefer fixed, reviewed regular-expression patterns.
 *   - Limit input length where appropriate.
 *   - Review complex nested quantifiers and overlapping alternatives.
 * ============================================================================
 */

/**
 * @name Regular expression injection
 * @description Untrusted input used to construct a regular expression may
 *              allow attackers to alter its behavior or cause denial of
 *              service.
 * @kind path-problem
 * @problem.severity error
 * @security-severity 7.5
 * @precision high
 * @id medorbits/javascript-unsafe-regex
 * @tags security
 *       external/cwe/cwe-400
 *       external/cwe/cwe-730
 */

import javascript
import semmle.javascript.security.dataflow.RegExpInjectionQuery

/**
 * Standard CodeQL regular-expression injection path graph.
 */
import RegExpInjectionFlow::PathGraph

/**
 * Report untrusted input reaching a regular-expression construction sink.
 */
from
  RegExpInjectionFlow::PathNode source,
  RegExpInjectionFlow::PathNode sink
where
  RegExpInjectionFlow::flowPath(source, sink)
select
  sink.getNode(),
  source,
  sink,
  "Potential regular expression injection: this expression depends on "
  + "a $@. Escape regular-expression metacharacters before embedding "
  + "untrusted input into a regular expression.",
  source.getNode(),
  "user-controlled value"
