/**
 * ============================================================================
 * MEDORBITs GLOBAL | CODEQL JAVASCRIPT HARDCODED SECRETS DETECTION
 * ============================================================================
 * File: .github/codeql/queries/customs/javascript/queries/hardcoded-secrets.ql
 * Version: 2.1.0
 * Project version: 3.2.3
 * Policy: MO-CODEQL-JAVASCRIPT-001
 *
 * Query: medorbits/javascript-hardcoded-secrets
 * Language: JavaScript / TypeScript
 * Kind: path-problem
 * Severity: error
 * Precision: medium
 *
 * PURPOSE
 *   Detect constant values that flow into credential-sensitive locations.
 *
 * DETECTION
 *   Uses the standard CodeQL JavaScript hardcoded-credentials model.
 *
 * SECURITY COVERAGE
 *   - Hardcoded passwords.
 *   - Hardcoded credential values.
 *   - Hardcoded values reaching credential-sensitive API locations.
 *
 * LIMITATIONS
 *   - Does not detect every secret format.
 *   - Does not replace repository history scanning.
 *   - Detection depends on the standard library's source and sink models.
 *   - Environment-specific and dynamically generated secrets may be missed.
 *
 * RECOMMENDATION
 *   Enable GitHub Secret Scanning and push protection where available.
 * ============================================================================
 */

/**
 * @name Hardcoded credential
 * @description A constant value may contain a hardcoded credential used in
 *              a security-sensitive location.
 * @kind path-problem
 * @problem.severity error
 * @security-severity 8.0
 * @precision medium
 * @id medorbits/javascript-hardcoded-secrets
 * @tags security
 *       external/cwe/cwe-798
 *       external/cwe/cwe-259
 */

import javascript
import semmle.javascript.security.dataflow.HardcodedCredentialsQuery

import HardcodedCredentials::PathGraph

/**
 * Identify constant credential values flowing into sensitive locations.
 */
from
  HardcodedCredentials::PathNode source,
  HardcodedCredentials::PathNode sink
where
  HardcodedCredentials::flowPath(source, sink)
select
  sink.getNode(),
  source,
  sink,
  "Potential hardcoded credential: a constant value flows into a "
  + "credential-sensitive location. Move the credential into an approved "
  + "secret-management system and rotate it if it has been exposed.",
  source.getNode(),
  "hardcoded credential value"
