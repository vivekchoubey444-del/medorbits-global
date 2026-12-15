
/**
 * ============================================================================
 * MEDORBITS GLOBAL | CODEQL JAVASCRIPT INSECURE DESERIALIZATION DETECTION
 * File: /.github/codeql/queries/customs/javascript/queries/insecure-deserialization.ql
 * Version: 1.0.0
 *
 * Query: medorbits/javascript-insecure-deserialization
 * Language: JavaScript / TypeScript
 * Kind: problem
 * Severity: error
 * Precision: medium
 *
 * PURPOSE
 *   Detect potentially unsafe deserialization of untrusted data.
 *
 * DETECTION
 *   - Node.js v8.deserialize() calls.
 *   - Node.js node-serialize unserialize() calls.
 *   - YAML deserialization APIs that may construct executable objects.
 *   - Dynamic object deserialization from externally controlled input.
 *
 * SECURITY
 *   - Treat serialized input as untrusted.
 *   - Prefer JSON.parse() for data-only formats.
 *   - Validate parsed data against strict schemas.
 *   - Do not deserialize attacker-controlled object graphs.
 * ============================================================================
 */

import javascript

/**
 * Identify calls to potentially unsafe deserialization APIs.
 */
predicate isUnsafeDeserializer(CallExpr call) {
  exists(PropAccess property |
    call.getCallee() = property and
    (
      property.getPropertyName() = "unserialize" or
      property.getPropertyName() = "deserialize" or
      property.getPropertyName() = "load"
    )
  )
  or
  exists(VarAccess variable |
    call.getCallee() = variable and
    (
      variable.getName() = "unserialize" or
      variable.getName() = "deserialize"
    )
  )
}

/**
 * Identify calls whose arguments originate from common external inputs.
 */
predicate hasUntrustedInput(CallExpr call) {
  exists(Expr argument |
    argument = call.getArgument(0) and
    (
      argument.toString().regexpMatch(
        "(?i).*(req|request|ctx|context|event)\\s*\\.\\s*"
        + "(body|query|params|headers|data).*"
      )
      or
      argument.toString().regexpMatch(
        "(?i).*(process\\.env|searchParams|"
        + "location\\.search|location\\.hash).*"
      )
    )
  )
}

/**
 * Report potentially unsafe deserialization operations.
 */
from CallExpr call
where
  isUnsafeDeserializer(call) and
  hasUntrustedInput(call)
select call,
  "Potential insecure deserialization of externally controlled data. "
  + "Use a data-only format, validate the result, and avoid APIs that "
  + "instantiate executable or attacker-controlled object graphs."
