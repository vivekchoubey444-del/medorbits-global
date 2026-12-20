/**
 * ============================================================================
 * MEDORBITS GLOBAL | CODEQL JAVASCRIPT PROTOTYPE POLLUTION DETECTION
 * File: /.github/codeql/queries/customs/javascript/queries/prototype-pollution.ql
 * Version: 2.0.0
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
 *   - __proto__ property writes.
 *   - constructor and prototype property writes.
 *   - Computed property writes using prototype-sensitive keys.
 *   - Dynamic property writes that may require manual security review.
 *
 * LIMITATIONS
 *   - A dangerous property name does not alone prove exploitable pollution.
 *   - This query does not establish whether a dynamic key is attacker-controlled.
 *   - Full source-to-sink analysis requires data-flow modeling.
 *
 * SECURITY
 *   - Reject dangerous property names in untrusted input.
 *   - Use Object.create(null) for dictionary-like objects where appropriate.
 *   - Avoid unsafe recursive merge and object assignment utilities.
 *   - Validate object keys against explicit allowlists.
 * ============================================================================
 */

/**
 * @id medorbits/javascript-prototype-pollution
 * @kind problem
 * @problem.severity error
 * @precision medium
 * @tags security
 */

import javascript

/**
 * Identifies statically known prototype-sensitive property names.
 */
predicate isDangerousPropertyName(string name) {
  name = "__proto__"
  or name = "prototype"
  or name = "constructor"
}

/**
 * Identifies direct writes to prototype-sensitive properties.
 */
predicate isDangerousPropertyWrite(PropWrite write) {
  isDangerousPropertyName(write.getPropertyName())
}

/**
 * Identifies writes through computed property expressions whose
 * property name is statically represented as a dangerous string.
 */
predicate isComputedDangerousPropertyWrite(PropWrite write) {
  exists(StringLiteral key |
    write.getPropertyNameExpr() = key and
    isDangerousPropertyName(key.getValue())
  )
}

/**
 * Identifies direct writes to prototype-sensitive properties.
 */
predicate isPrototypeManipulationWrite(PropWrite write) {
  isDangerousPropertyWrite(write)
  or isComputedDangerousPropertyWrite(write)
}

from PropWrite write
where isPrototypeManipulationWrite(write)
select write,
  "This property write targets a prototype-sensitive key. Validate the "
  + "property name and reject prototype-manipulation keys from untrusted "
  + "input. Confirm whether the operation can modify an object's prototype."
