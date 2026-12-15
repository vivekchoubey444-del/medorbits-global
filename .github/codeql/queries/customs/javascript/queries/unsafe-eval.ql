
/**
 * ============================================================================
 * MEDORBITS GLOBAL | CODEQL JAVASCRIPT UNSAFE EVAL DETECTION
 * File: /.github/codeql/queries/customs/javascript/queries/unsafe-eval.ql
 * Version: 1.0.0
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
 *   - eval()
 *   - Function() constructor
 *   - new Function()
 *   - setTimeout() with string-based code
 *   - setInterval() with string-based code
 *
 * SECURITY
 *   - Never execute code constructed from untrusted input.
 *   - Replace dynamic evaluation with explicit functions or dispatch maps.
 *   - Use static callback functions for timers.
 *   - Apply strict input validation at trust boundaries.
 * ============================================================================
 */

import javascript

/**
 * Identify direct calls to eval() and Function().
 */
predicate isDynamicCodeCall(CallExpr call) {
  exists(VarAccess variable |
    call.getCallee() = variable and
    (
      variable.getName() = "eval" or
      variable.getName() = "Function"
    )
  )
  or
  exists(PropAccess property |
    call.getCallee() = property and
    property.getPropertyName() = "eval"
  )
}

/**
 * Identify construction of a Function object.
 */
predicate isDynamicFunctionConstruction(NewExpr expression) {
  exists(VarAccess variable |
    expression.getCallee() = variable and
    variable.getName() = "Function"
  )
}

/**
 * Identify timers receiving string-based code.
 */
predicate isStringBasedTimer(CallExpr call) {
  exists(VarAccess variable |
    call.getCallee() = variable and
    (
      variable.getName() = "setTimeout" or
      variable.getName() = "setInterval"
    ) and
    call.getArgument(0) instanceof StringLiteral
  )
}

/**
 * Report potentially unsafe dynamic code execution.
 */
from Expr expression
where
  exists(CallExpr call |
    expression = call and isDynamicCodeCall(call)
  )
  or
  exists(NewExpr construction |
    expression = construction and
    isDynamicFunctionConstruction(construction)
  )
  or
  exists(CallExpr timer |
    expression = timer and isStringBasedTimer(timer)
  )
select expression,
  "Dynamic code execution detected. Avoid eval, Function constructors, "
  + "and string-based timers; use static functions and explicit dispatch."
