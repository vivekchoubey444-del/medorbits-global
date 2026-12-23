/**
 * ============================================================================
 * MEDORBITs GLOBAL | CODEQL JAVASCRIPT INSECURE DESERIALIZATION DETECTION
 * ============================================================================
 * File: .github/codeql/queries/customs/javascript/queries/insecure-deserialization.ql
 * Version: 2.1.0
 * Project version: 3.2.3
 * Policy: MO-CODEQL-JAVASCRIPT-001
 *
 * Query: medorbits/javascript-insecure-deserialization
 * Language: JavaScript / TypeScript
 * Kind: path-problem
 * Severity: warning
 * Security severity: 9.8
 * Precision: high
 *
 * PURPOSE
 *   Detect untrusted data flowing into potentially unsafe deserialization
 *   operations in JavaScript and TypeScript applications.
 *
 * DETECTION
 *   Uses the standard CodeQL unsafe-deserialization taint-tracking model.
 *
 * SECURITY COVERAGE
 *   - User-controlled data reaching unsafe deserialization operations.
 *   - Deserialization patterns modeled by the standard CodeQL library.
 *   - Relevant sources, sinks and sanitizers supported by that library.
 *
 * LIMITATIONS
 *   - Does not guarantee detection of every serialization framework.
 *   - Custom deserialization APIs may require additional models.
 *   - Safe parsing depends on parser configuration and data handling.
 *
 * SECURITY REQUIREMENTS
 *   - Avoid deserializing untrusted data where possible.
 *   - Prefer JSON for data interchange where appropriate.
 *   - Disable arbitrary object construction in deserialization frameworks.
 *   - Validate data against explicit schemas.
 *   - Review custom parser and framework configurations.
 * ============================================================================
 */

/**
 * @name Deserialization of user-controlled data
 * @description Deserializing untrusted data may allow attackers to execute
 *              arbitrary code or manipulate application behavior.
 * @kind path-problem
 * @problem.severity warning
 * @security-severity 9.8
 * @precision high
 * @id medorbits/javascript-insecure-deserialization
 * @tags security
 *       external/cwe/cwe-502
 */

import javascript
import semmle.javascript.security.dataflow.UnsafeDeserializationQuery

/**
 * Standard CodeQL unsafe-deserialization path graph.
 */
import UnsafeDeserializationFlow::PathGraph

/**
 * Report untrusted data reaching an unsafe deserialization sink.
 */
from
  UnsafeDeserializationFlow::PathNode source,
  UnsafeDeserializationFlow::PathNode sink
where
  UnsafeDeserializationFlow::flowPath(source, sink)
select
  sink.getNode(),
  source,
  sink,
  "Unsafe deserialization depends on a $@. Avoid deserializing "
  + "untrusted data or configure the parser to prevent arbitrary "
  + "object construction.",
  source.getNode(),
  "user-provided value"
