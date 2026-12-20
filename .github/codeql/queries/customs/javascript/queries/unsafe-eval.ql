/**
 * ============================================================================
 * MEDORBITS GLOBAL | CODEQL JAVASCRIPT UNSAFE EVAL DETECTION
 * File: /.github/codeql/queries/customs/javascript/queries/unsafe-eval.ql
 * Version: 2.0.0
 *
 * Query: medorbits/javascript-unsafe-eval
 * Language: JavaScript / TypeScript
 * Kind: problem
 * Severity: error
 * Precision: high
 *
 * PURPOSE
 *   Detect dynamic code execution through JavaScript evaluation APIs.
 *
 * DETECTION TARGETS
 *   - Direct eval() calls.
 *   - Function() and new Function() constructors.
 *   - Member-based eval calls.
 *   - String-based setTimeout() and setInterval() callbacks.
 *
 * LIMITATIONS
 *   - Aliased or dynamically resolved evaluation functions may be missed.
 *   - String-based timer detection is limited to statically identifiable strings.
 *   - Detection does not establish whether evaluated code is attacker-controlled.
 *
 * SECURITY
 *   - Never execute code constructed from untrusted input.
 *   - Replace dynamic evaluation with explicit functions or dispatch maps.
 *   - Use static callback functions for timers.
 *   - Apply strict input validation at trust boundaries.
 * ============================================================================
 */

/**
 * @id medorbits/javascript-unsafe-eval
 * @kind problem
 * @problem.severity error
 * @precision high
 * @tags security
 */

import javascript

/**
 * Identifies direct eval() calls and member-based eval calls.
 */
predicate isDynamicEvalCall(CallExpr call) {
  exists(VarAccess variable |
    call.getCallee() = variable and
    variable.getName() = "eval"
  )
  or
  exists(PropAccess property |
    call.getCallee() = property and
    property.getPropertyName() = "eval"
  )
}

/**
 * Identifies direct Function() constructor calls.
 */
predicate isFunctionConstructorCall(CallExpr call) {
  exists(VarAccess variable |
    call.getCallee() = variable and
    variable.getName() = "Function"
  )
}

/**
 * Identifies new Function() expressions.
 */
predicate isFunctionConstructorExpression(NewExpr expression) {
  exists(VarAccess variable |
    expression.getCallee() = variable and
    variable.getName() = "Function"
  )
}

/**
 * Identifies string-based timer callbacks.
 */
predicate isStringBasedTimer(CallExpr call) {
  exists(VarAccess variable |
    call.getCallee() = variable and
    (
      variable.getName() = "setTimeout"
      or variable.getName() = "setInterval"
    ) and
    call.getArgument(0) instanceof StringLiteral
  )
}

/**
 * Identifies timer callbacks passed as template literals.
 */
predicate isTemplateBasedTimer(CallExpr call) {
  exists(VarAccess variable, TemplateLiteral template |
    call.getCallee() = variable and
    (
      variable.getName() = "setTimeout"
      or variable.getName() = "setInterval"
    ) and
    call.getArgument(0) = template
  )
}

/**
 * Reports direct dynamic evaluation calls.
 */
from CallExpr call
where
  isDynamicEvalCall(call)
  or isFunctionConstructorCall(call)
  or isStringBasedTimer(call)
  or isTemplateBasedTimer(call)
select call,
  "Dynamic code execution detected. Avoid eval(), Function() "
  + "constructors, and string-based timers. Use static functions "
  + "and explicit dispatch instead."

/**
 * Reports Function constructor expressions.
 */
from NewExpr construction
where isFunctionConstructorExpression(construction)
select construction,
  "Dynamic code execution through new Function() detected. Replace "
  + "runtime code construction with predefined functions."
