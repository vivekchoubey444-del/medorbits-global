/**
 * ============================================================================
 * MEDORBITs GLOBAL | CODEQL JAVASCRIPT PATH TRAVERSAL DETECTION
 * ============================================================================
 * File: .github/codeql/queries/customs/javascript/queries/path-traversal.ql
 * Version: 2.1.0
 * Project version: 3.2.3
 * Policy: MO-CODEQL-JAVASCRIPT-001
 *
 * Query: medorbits/javascript-path-traversal
 * Language: JavaScript / TypeScript
 * Kind: path-problem
 * Severity: error
 * Security severity: 7.5
 * Precision: high
 *
 * PURPOSE
 *   Detect untrusted data flowing into filesystem path operations.
 *
 * SECURITY COVERAGE
 *   - User-controlled filesystem paths.
 *   - Path traversal through directory components.
 *   - Potential access to files outside intended directories.
 *   - Path manipulation involving filesystem operations modeled by CodeQL.
 *
 * SOURCES
 *   - HTTP request parameters and bodies.
 *   - URL query parameters.
 *   - External input modeled by the standard CodeQL library.
 *
 * SINKS
 *   - Filesystem operations modeled by PathInjectionQuery.
 *
 * SECURITY REQUIREMENTS
 *   - Resolve paths against a trusted base directory.
 *   - Normalize paths before validating containment.
 *   - Reject paths outside the permitted directory.
 *   - Account for symbolic links where relevant.
 *   - Use strict filename allowlists where possible.
 *
 * LIMITATIONS
 *   - Coverage depends on standard CodeQL source and sink models.
 *   - Custom filesystem wrappers may require additional modeling.
 *   - Path normalization alone does not guarantee safe containment.
 * ============================================================================
 */

/**
 * @name Uncontrolled data used in path expression
 * @description Accessing paths influenced by users may allow an attacker
 *              to access files outside the intended directory.
 * @kind path-problem
 * @problem.severity error
 * @security-severity 7.5
 * @precision high
 * @id medorbits/javascript-path-traversal
 * @tags security
 *       external/cwe/cwe-022
 *       external/cwe/cwe-023
 *       external/cwe/cwe-036
 *       external/cwe/cwe-073
 *       external/cwe/cwe-099
 */

import javascript
import semmle.javascript.security.dataflow.PathInjectionQuery

/**
 * Standard CodeQL path-injection flow graph.
 */
import PathInjectionFlow::PathGraph

/**
 * Report untrusted data reaching a filesystem path sink.
 */
from
  PathInjectionFlow::PathNode source,
  PathInjectionFlow::PathNode sink
where
  PathInjectionFlow::flowPath(source, sink)
select
  sink.getNode(),
  source,
  sink,
  "This filesystem path depends on a $@. Validate the resolved path "
  + "against an approved base directory before accessing the filesystem.",
  source.getNode(),
  "user-provided value"
