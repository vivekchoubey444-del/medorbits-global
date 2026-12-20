/**
 * ============================================================================
 * MEDORBITS GLOBAL | CODEQL JAVASCRIPT INSECURE DESERIALIZATION DETECTION
 * File: /.github/codeql/queries/customs/javascript/queries/insecure-deserialization.ql
 * Version: 2.0.0
 *
 * Query: medorbits/javascript-insecure-deserialization
 * Language: JavaScript / TypeScript
 * Kind: problem
 * Severity: error
 * Precision: medium
 *
 * PURPOSE
 *   Detect potentially unsafe deserialization of externally controlled data.
 *
 * DETECTION
 *   - Node.js v8.deserialize() calls.
 *   - node-serialize unserialize() calls.
 *   - YAML load() calls from recognized YAML modules.
 *   - Dynamic deserialization of common HTTP and URL input sources.
 *
 * LIMITATIONS
 *   - Source recognition is heuristic and does not establish full data flow.
 *   - Aliased imports and dynamically resolved APIs may not be recognized.
 *   - YAML load() safety depends on the library and its configuration.
 *
 * SECURITY
 *   - Treat serialized input as untrusted.
 *   - Prefer JSON.parse() for data-only formats.
 *   - Validate parsed data against strict schemas.
 *   - Do not deserialize attacker-controlled object graphs.
 * ============================================================================
 */

/**
 * @id medorbits/javascript-insecure-deserialization
 * @kind problem
 * @problem.severity error
 * @precision medium
 * @tags security
 */

import javascript

/**
 * Recognizes potentially unsafe deserialization API names.
 */
predicate isUnsafeDeserializer(CallExpr call) {
  exists(PropAccess property |
    call.getCallee() = property and
    (
      (
        property.getPropertyName() = "deserialize" and
        property.getBase().toString().regexpMatch(
          "(?i).*(v8|serializer|serialization).*"
        )
      )
      or
      (
        property.getPropertyName() = "unserialize" and
        property.getBase().toString().regexpMatch(
          "(?i).*(serialize|nodeSerialize|node-serialize).*"
        )
      )
      or
      (
        property.getPropertyName() = "load" and
        property.getBase().toString().regexpMatch(
          "(?i).*(yaml|jsyaml|js-yaml).*"
        )
      )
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
 * Recognizes common externally controlled input expressions.
 *
 * This is syntactic source recognition, not interprocedural taint tracking.
 */
predicate isCommonUntrustedInput(Expr argument) {
  argument.toString().regexpMatch(
    "(?i).*(req|request|ctx|context)\\s*\\.\\s*"
    + "(body|query|params|headers|rawBody|data).*"
  )
  or
  argument.toString().regexpMatch(
    "(?i).*(event|message)\\s*\\.\\s*"
    + "(body|data|payload).*"
  )
  or
  argument.toString().regexpMatch(
    "(?i).*(process\\.env|searchParams|"
    + "location\\.search|location\\.hash|"
    + "URLSearchParams).*"
  )
}

/**
 * Checks whether the first argument contains a recognized external input.
 */
predicate hasUntrustedInput(CallExpr call) {
  exists(Expr argument |
    argument = call.getArgument(0) and
    isCommonUntrustedInput(argument)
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
  + "Verify the deserialization library and configuration. Prefer a "
  + "data-only format, validate the result, and avoid APIs that "
  + "instantiate executable or attacker-controlled object graphs."
