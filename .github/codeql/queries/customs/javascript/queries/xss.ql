
/**
 * ============================================================================
 * MEDORBITS GLOBAL | CODEQL JAVASCRIPT CROSS-SITE SCRIPTING DETECTION
 * File: /.github/codeql/queries/customs/javascript/queries/xss.ql
 * Version: 1.0.0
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
 *   Uses CodeQL's standard JavaScript XSS data-flow model.
 *
 * SECURITY
 *   - Prefer textContent over innerHTML for plain text.
 *   - Use framework-supported output encoding.
 *   - Sanitize HTML with a maintained allowlist-based sanitizer.
 *   - Avoid unsafe DOM APIs with untrusted data.
 * ============================================================================
 */

import javascript
import semmle.javascript.security.dataflow.DomBasedXssQuery

/**
 * Standard CodeQL DOM-based XSS flow analysis.
 */
import DomBasedXss::Flow

from DomBasedXss::Flow::PathNode source,
     DomBasedXss::Flow::PathNode sink
where
  DomBasedXss::Flow::flowPath(source, sink)
select sink.getNode(),
  source,
  sink,
  "Untrusted data may reach a DOM-based XSS sink. Use safe DOM APIs, "
  + "context-aware encoding, or a maintained HTML sanitizer."
