
/**
 * ============================================================================
 * MEDORBITS GLOBAL | CODEQL JAVASCRIPT UNSAFE REDIRECT DETECTION
 * File: /.github/codeql/queries/customs/javascript/queries/unsafe-redirect.ql
 * Version: 1.0.0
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
 *
 * SECURITY
 *   - Allowlist trusted redirect destinations.
 *   - Reject protocol-relative and unexpected absolute URLs.
 *   - Validate URL schemes and destination hosts.
 *   - Prefer server-controlled redirect identifiers over arbitrary URLs.
 * ============================================================================
 */

import javascript

/**
 * Identify redirect-related calls.
 */
predicate isRedirectCall(CallExpr call) {
  exists(PropAccess property |
    call.getCallee() = property and
    property.getPropertyName() = "redirect"
  )
}

/**
 * Identify assignments to browser redirect properties.
 */
predicate isLocationAssignment(AssignExpr assignment) {
  exists(PropAccess property |
    assignment.getLhs() = property and
    (
      property.getPropertyName() = "href" or
      property.getPropertyName() = "location"
    )
  )
}

/**
 * Identify assignments to HTTP Location headers.
 */
predicate isLocationHeaderAssignment(AssignExpr assignment) {
  exists(PropAccess property |
    assignment.getLhs() = property and
    property.getPropertyName() = "Location"
  )
}

/**
 * Report redirect operations with non-literal destinations.
 */
predicate hasDynamicDestination(Expr expression) {
  exists(CallExpr call |
    expression = call and
    isRedirectCall(call) and
    not call.getArgument(0) instanceof StringLiteral
  )
  or
  exists(AssignExpr assignment |
    expression = assignment and
    (
      isLocationAssignment(assignment) or
      isLocationHeaderAssignment(assignment)
    ) and
    not assignment.getRhs() instanceof StringLiteral
  )
}

from Expr expression
where
  hasDynamicDestination(expression)
select expression,
  "Potential unsafe redirect: the destination is dynamically constructed. "
  + "Validate it against an explicit allowlist of trusted destinations."
