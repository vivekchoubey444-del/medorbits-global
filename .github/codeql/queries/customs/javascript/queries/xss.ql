/**
 * ============================================================================
 * MEDORBITS GLOBAL | CODEQL JAVASCRIPT CROSS-SITE SCRIPTING DETECTION
 * File: /.github/codeql/queries/customs/javascript/queries/xss.ql
 * Version: 2.0.0
 *
 * Query: medorbits/javascript-xss
 * Language: JavaScript / TypeScript
 * Kind: path-problem
 * Severity: error
 * Precision: high
 *
 * PURPOSE
 *   Detect potentially untrusted data flowing into browser HTML execution
 *   and DOM manipulation sinks.
 *
 * SOURCES AND SINKS
 *   Uses CodeQL's standard JavaScript DOM-based XSS data-flow model.
 *
 * DETECTION
 *   - Untrusted data reaching modeled DOM-based XSS sinks.
 *   - Source-to-sink paths for security investigation.
 *   - Framework and browser APIs supported by the installed CodeQL library.
 *
 * LIMITATIONS
 *   - Coverage depends on the installed CodeQL library's source and sink models.
 *   - Custom sanitizers and application-specific trust boundaries may require
 *     additional modeling.
 *
 * SECURITY
 *   - Prefer textContent over innerHTML for plain text.
 *   - Use framework-supported output encoding.
 *   - Sanitize HTML with a maintained allowlist-based sanitizer.
 *   - Avoid unsafe DOM APIs with untrusted data.
 * ============================================================================
 */

/**
 * @id medorbits/javascript-xss
 * @kind path-problem
 * @problem.severity error
 * @precision high
 * @tags security
 */

import javascript
import semmle.javascript.security.dataflow.DomBasedXssQuery
import DomBasedXss::PathGraph

from DomBasedXss::PathNode source,
     DomBasedXss::PathNode sink
where
  DomBasedXss::flowPath(source, sink)
select sink.getNode(), source, sink,
  "Untrusted data may reach a DOM-based XSS sink. Use safe DOM APIs, "
  + "context-aware output encoding, or a maintained HTML sanitizer."
