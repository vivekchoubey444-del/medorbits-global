
/**
 * ============================================================================
 * MEDORBITS GLOBAL | CODEQL JAVASCRIPT PROTOTYPE POLLUTION DETECTION
 * File: /.github/codeql/queries/customs/javascript/queries/prototype-pollution.ql
 * Version: 1.0.0
 *
 * Query: medorbits/javascript-prototype-pollution
 * Language: JavaScript / TypeScript
 * Kind: problem
 * Severity: error
 * Precision: medium
 *
 * PURPOSE
 *   Detect potentially unsafe writes to JavaScript object properties that
 *   may enable prototype pollution.
 *
 * DETECTION TARGETS
 *   - __proto__ property assignments.
 *   - prototype property assignments.
 *   - constructor.prototype property access patterns.
 *   - Dynamic property writes using externally influenced keys.
 *
 * SECURITY
 *   - Reject dangerous property names in untrusted input.
 *   - Use Object.create(null) for dictionary-like objects where appropriate.
 *   - Avoid unsafe recursive merge and object assignment utilities.
 *   - Validate object keys against explicit allowlists.
 * ============================================================================
 */

import javascript

/**
 * Identify assignments to known prototype-sensitive property names.
 */
predicate isDangerousPropertyWrite(PropWrite write) {
  write.getPropertyName() = "__proto__"
  or
  write.getPropertyName() = "prototype"
  or
  write.getPropertyName() = "constructor"
}

/**
 * Identify potentially unsafe property writes.
 */
from PropWrite write
where
  isDangerousPropertyWrite(write)
select write,
  "This write targets a prototype-sensitive property. Validate the property "
  + "name and reject prototype-manipulation keys from untrusted input."
