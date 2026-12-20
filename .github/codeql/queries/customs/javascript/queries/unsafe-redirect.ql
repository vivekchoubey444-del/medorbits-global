/**
 * ============================================================================
 * MEDORBITS GLOBAL | CODEQL JAVASCRIPT UNSAFE REDIRECT DETECTION
 * File: /.github/codeql/queries/customs/javascript/queries/unsafe-redirect.ql
 * Version: 2.0.0
 *
 * Query: medorbits/javascript-unsafe-redirect
 * Language: JavaScript / TypeScript
 * Kind: problem
 * Severity: warning
 * Precision: medium
 *
 * PURPOSE
 *   Detect redirect operations that may use externally controlled URLs.
 *
 * DETECTION TARGETS
 *   - Express response.redirect()
 *   - HTTP response Location header assignments
 *   - Browser location assignments
 *   - window.location and location.href assignments
 *   - Location.assign() and Location.replace()
 *
 * LIMITATIONS
 *   - Dynamic destination detection is not equivalent to taint analysis.
 *   - A non-literal destination may still be safely validated.
 *   - Aliased redirect APIs and dynamically resolved properties may be missed.
 *
 * SECURITY
 *   - Allowlist trusted redirect destinations.
 *   - Reject protocol-relative and unexpected absolute URLs.
 *   - Validate URL schemes and destination hosts.
 *   - Prefer server-controlled redirect identifiers over arbitrary URLs.
 * ============================================================================
 */

/**
 * @id medorbits/javascript-unsafe-redirect
 * @kind problem
 * @problem.severity warning
 * @precision medium
 * @tags security
 */

import javascript

/**
 * Identifies calls to redirect().
 */
predicate isRedirectCall(CallExpr call) {
  exists(PropAccess property |
    call.getCallee() = property and
    property.getPropertyName() = "redirect"
  )
}

/**
 * Identifies browser navigation methods.
 */
predicate isLocationNavigationCall(CallExpr call) {
  exists(PropAccess property |
    call.getCallee() = property and
    (
      property.getPropertyName() = "assign"
      or property.getPropertyName() = "replace"
    ) and
    property.getBase().toString().regexpMatch(
      "(?i).*(location|window\\.location|document\\.location).*"
    )
  )
}

/**
 * Identifies assignments to browser navigation properties.
 */
predicate isLocationAssignment(AssignExpr assignment) {
  exists(PropAccess property |
    assignment.getLhs() = property and
    (
      property.getPropertyName() = "href"
      or property.getPropertyName() = "location"
    )
  )
}

/**
 * Identifies assignments to HTTP Location headers.
 */
predicate isLocationHeaderAssignment(AssignExpr assignment) {
  exists(PropAccess property |
    assignment.getLhs() = property and
    property.getPropertyName().toLowerCase() = "location"
  )
}

/**
 * Identifies redirect operations with non-literal destinations.
 */
predicate hasDynamicRedirectDestination(Expr expression) {
  exists(CallExpr call |
    expression = call and
    isRedirectCall(call) and
    call.getNumberOfArguments() > 0 and
    not call.getArgument(0) instanceof StringLiteral
  )
  or
  exists(CallExpr call |
    expression = call and
    isLocationNavigationCall(call) and
    call.getNumberOfArguments() > 0 and
    not call.getArgument(0) instanceof StringLiteral
  )
  or
  exists(AssignExpr assignment |
    expression = assignment and
    (
      isLocationAssignment(assignment)
      or isLocationHeaderAssignment(assignment)
    ) and
    not assignment.getRhs() instanceof StringLiteral
  )
}

/**
 * Report potentially unsafe dynamic redirect destinations.
 */
from Expr expression
where hasDynamicRedirectDestination(expression)
select expression,
  "Potential unsafe redirect: the destination is dynamically constructed. "
  + "Determine whether the value is externally controlled and validate "
  + "the destination against an explicit allowlist of trusted URLs."
