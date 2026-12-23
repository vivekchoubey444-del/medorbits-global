/**
 * ============================================================================
 * MEDORBITS GLOBAL | CODEQL JAVASCRIPT PROTOTYPE POLLUTION DETECTION
 * ============================================================================
 * File: .github/codeql/queries/customs/javascript/queries/prototype-pollution.ql
 * Version: 2.1.0
 * Project version: 3.2.3
 * Policy: MO-CODEQL-JAVASCRIPT-001
 *
 * Query: medorbits/javascript-prototype-pollution
 * Language: JavaScript / TypeScript
 * Kind: path-problem
 * Severity: error
 * Security severity: 6.1
 * Precision: high
 *
 * PURPOSE
 *   Detect untrusted objects flowing into potentially vulnerable deep-merge
 *   operations that may modify JavaScript object prototypes.
 *
 * DETECTION
 *   Uses the standard CodeQL prototype-pollution taint-tracking model.
 *
 * SECURITY COVERAGE
 *   - User-controlled objects reaching vulnerable deep-extend operations.
 *   - Prototype-polluting merge patterns modeled by CodeQL.
 *   - Relevant sources, sinks and sanitizers supported by the library.
 *
 * LIMITATIONS
 *   - Does not independently detect every prototype-polluting assignment.
 *   - Custom merge utilities may require additional modeling.
 *   - Computed-property assignment vulnerabilities require separate analysis.
 *
 * SECURITY REQUIREMENTS
 *   - Reject dangerous property names such as __proto__ and constructor.
 *   - Avoid unsafe recursive object merging.
 *   - Prefer Map for untrusted keys.
 *   - Consider Object.create(null) for dictionary objects.
 *   - Keep dependencies patched.
 * ============================================================================
 */

/**
 * @name Prototype-polluting merge call
 * @description User-controlled objects flowing into vulnerable deep-merge
 *              operations may allow modification of object prototypes.
 * @kind path-problem
 * @problem.severity error
 * @security-severity 6.1
 * @precision high
 * @id medorbits/javascript-prototype-pollution
 * @tags security
 *       external/cwe/cwe-078
 *       external/cwe/cwe-079
 *       external/cwe/cwe-094
 *       external/cwe/cwe-400
 *       external/cwe/cwe-471
 *       external/cwe/cwe-915
 */

import javascript
import semmle.javascript.security.dataflow.PrototypePollutionQuery

/**
 * Standard CodeQL prototype-pollution path graph.
 */
import PrototypePollutionFlow::PathGraph

/**
 * Report untrusted objects reaching vulnerable deep-merge operations.
 */
from
  PrototypePollutionFlow::PathNode source,
  PrototypePollutionFlow::PathNode sink
where
  PrototypePollutionFlow::flowPath(source, sink)
select
  sink.getNode(),
  source,
  sink,
  "Potential prototype pollution: an untrusted object reaches a "
  + "vulnerable deep-merge operation. Use a safe merge implementation "
  + "and reject dangerous property names such as __proto__ and constructor.",
  source.getNode(),
  "user-controlled object"
