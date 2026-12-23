/**
 * ============================================================================
 * MEDORBITS GLOBAL | CODEQL JAVASCRIPT UNSAFE REDIRECT DETECTION
 * ============================================================================
 * File: .github/codeql/queries/customs/javascript/queries/unsafe-redirect.ql
 * Version: 2.1.0
 * Project version: 3.2.3
 * Policy: MO-CODEQL-JAVASCRIPT-001
 *
 * Query: medorbits/javascript-unsafe-redirect
 * Language: JavaScript / TypeScript
 * Kind: path-problem
 * Severity: warning
 * Security severity: 6.1
 * Precision: high
 *
 * PURPOSE
 *   Detect untrusted data flowing into server-side URL redirect operations.
 *
 * DETECTION
 *   Uses the standard CodeQL server-side URL redirect taint-tracking model.
 *
 * SECURITY COVERAGE
 *   - Unvalidated redirect destinations.
 *   - User-controlled redirect URLs.
 *   - Redirect operations modeled by the standard CodeQL library.
 *
 * LIMITATIONS
 *   - Does not replace client-side URL redirect analysis.
 *   - Custom redirect wrappers may require additional modeling.
 *   - Detection depends on source, sink and sanitizer models.
 *
 * SECURITY REQUIREMENTS
 *   - Prefer an explicit allowlist of permitted redirect destinations.
 *   - Validate destination origins.
 *   - Reject untrusted external redirect targets.
 *   - Avoid directly using request parameters as redirect destinations.
 * ============================================================================
 */

/**
 * @name Server-side unvalidated URL redirection
 * @description Untrusted data flowing into a server-side redirect may allow
 *              attackers to redirect users to malicious websites.
 * @kind path-problem
 * @problem.severity warning
 * @security-severity 6.1
 * @precision high
 * @id medorbits/javascript-unsafe-redirect
 * @tags security
 *       external/cwe/cwe-601
 */

import javascript
import semmle.javascript.security.dataflow.ServerSideUrlRedirectQuery

/**
 * Standard CodeQL server-side URL redirect path graph.
 */
import ServerSideUrlRedirectFlow::PathGraph

/**
 * Report untrusted data reaching a server-side redirect sink.
 */
from
  ServerSideUrlRedirectFlow::PathNode source,
  ServerSideUrlRedirectFlow::PathNode sink
where
  ServerSideUrlRedirectFlow::flowPath(source, sink)
select
  sink.getNode(),
  source,
  sink,
  "Unvalidated URL redirection: this redirect destination depends on "
  + "a $@. Use an explicit allowlist or validate the destination origin.",
  source.getNode(),
  "user-controlled URL"
