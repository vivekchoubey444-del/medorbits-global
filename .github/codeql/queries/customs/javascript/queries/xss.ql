/**
 * ============================================================================
 * MEDORBITS GLOBAL | CODEQL JAVASCRIPT CROSS-SITE SCRIPTING DETECTION
 * ============================================================================
 * File: .github/codeql/queries/customs/javascript/queries/xss.ql
 * Version: 2.1.0
 * Project version: 3.2.3
 * Policy: MO-CODEQL-JAVASCRIPT-001
 *
 * Query: medorbits/javascript-xss
 * Language: JavaScript / TypeScript
 * Kind: path-problem
 * Severity: error
 * Security severity: 7.8
 * Precision: high
 *
 * PURPOSE
 *   Detect untrusted data flowing into potentially unsafe HTML and DOM
 *   operations that may result in cross-site scripting.
 *
 * DETECTION
 *   Uses CodeQL's standard JavaScript XSS source, sink and sanitizer models.
 *
 * SECURITY COVERAGE
 *   - Untrusted data reaching HTML injection sinks.
 *   - Unsafe DOM manipulation.
 *   - Browser-side HTML rendering vulnerabilities.
 *   - XSS flows modeled by the standard CodeQL library.
 *
 * LIMITATIONS
 *   - Custom rendering frameworks may require additional modeling.
 *   - Detection depends on source, sink and sanitizer coverage.
 *   - Context-sensitive output encoding remains necessary.
 *
 * SECURITY REQUIREMENTS
 *   - Avoid assigning untrusted input to innerHTML.
 *   - Prefer textContent for plain text.
 *   - Use context-aware output encoding.
 *   - Sanitize HTML using a maintained security library when HTML is required.
 *   - Apply framework-supported safe rendering mechanisms.
 * ============================================================================
 */

/**
 * @name Cross-site scripting
 * @description Writing untrusted data into an unsafe HTML or DOM context
 *              may allow attackers to execute malicious JavaScript.
 * @kind path-problem
 * @problem.severity error
 * @security-severity 7.8
 * @precision high
 * @id medorbits/javascript-xss
 * @tags security
 *       external/cwe/cwe-079
 *       external/cwe/cwe-116
 */

import javascript
import semmle.javascript.security.dataflow.Xss

/**
 * Standard CodeQL XSS flow graph.
 *
 * Xss::Shared provides the shared XSS tracking configuration.
 */
import Xss::Shared

/**
 * Report untrusted data reaching an XSS sink.
 */
from
  Xss::Shared::XssFlow::PathNode source,
  Xss::Shared::XssFlow::PathNode sink
where
  Xss::Shared::XssFlow::flowPath(source, sink)
select
  sink.getNode(),
  source,
  sink,
  "Potential cross-site scripting: this HTML or DOM operation depends "
  + "on a $@. Use safe text rendering or context-appropriate HTML "
  + "sanitization.",
  source.getNode(),
  "user-controlled value"
