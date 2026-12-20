/**
 * ============================================================================
 * MEDORBITS GLOBAL | CODEQL JAVASCRIPT UNSAFE REGULAR EXPRESSION DETECTION
 * File: /.github/codeql/queries/customs/javascript/queries/unsafe-regex.ql
 * Version: 2.0.0
 *
 * Query: medorbits/javascript-unsafe-regex
 * Language: JavaScript / TypeScript
 * Kind: problem
 * Severity: warning
 * Precision: medium
 *
 * PURPOSE
 *   Identify potentially vulnerable regular expressions that may cause
 *   catastrophic backtracking and Regular Expression Denial of Service.
 *
 * DETECTION TARGETS
 *   - Nested quantified groups.
 *   - Quantified groups containing alternation.
 *   - Repeated overlapping alternatives.
 *   - Dynamically constructed RegExp patterns.
 *
 * LIMITATIONS
 *   - Pattern matching is heuristic and does not prove catastrophic behavior.
 *   - Dynamic pattern construction is not automatically a vulnerability.
 *   - Runtime input length and matching context affect exploitability.
 *
 * SECURITY
 *   - Avoid ambiguous nested repetition.
 *   - Bound input length before matching.
 *   - Use safe-regex analysis and adversarial test cases.
 *   - Avoid dynamically constructing regular expressions from untrusted input.
 * ============================================================================
 */

/**
 * @id medorbits/javascript-unsafe-regex
 * @kind problem
 * @problem.severity warning
 * @precision medium
 * @tags security
 */

import javascript

/**
 * Identifies nested quantified groups.
 *
 * Examples requiring review:
 *   (a+)+
 *   (a*)*
 *   (a+){2,}
 */
predicate hasNestedQuantifiers(string pattern) {
  pattern.regexpMatch(
    "(?s).*(\\([^)]*[+*][^)]*\\)[+*]|"
    + "\\([^)]*[+*][^)]*\\)\\{[0-9,]+\\}).*"
  )
}

/**
 * Identifies quantified groups containing alternation.
 *
 * Examples requiring review:
 *   (a|aa)+
 *   (ab|a)* 
 */
predicate hasQuantifiedAlternation(string pattern) {
  pattern.regexpMatch(
    "(?s).*\\([^)]*\\|[^)]*\\)([+*]|\\{[0-9,]+\\}).*"
  )
}

/**
 * Identifies suspicious adjacent repetition operators.
 */
predicate hasAdjacentRepetition(string pattern) {
  pattern.regexpMatch(
    "(?s).*[+*]\\s*[+*].*"
  )
}

/**
 * Identifies potentially suspicious regular expression literals.
 */
predicate hasSuspiciousRegexPattern(RegExpLiteral regex) {
  hasNestedQuantifiers(regex.getPattern())
  or hasQuantifiedAlternation(regex.getPattern())
  or hasAdjacentRepetition(regex.getPattern())
}

/**
 * Identifies RegExp constructor calls with non-literal patterns.
 */
predicate isDynamicRegExpCall(CallExpr call) {
  exists(VarAccess variable |
    call.getCallee() = variable and
    variable.getName() = "RegExp" and
    call.getNumberOfArguments() > 0 and
    not call.getArgument(0) instanceof StringLiteral
  )
}

/**
 * Identifies new RegExp() expressions with non-literal patterns.
 */
predicate isDynamicRegExpConstruction(NewExpr expression) {
  exists(VarAccess variable |
    expression.getCallee() = variable and
    variable.getName() = "RegExp" and
    expression.getNumberOfArguments() > 0 and
    not expression.getArgument(0) instanceof StringLiteral
  )
}

/**
 * Report suspicious regular-expression literals.
 */
from RegExpLiteral regex
where hasSuspiciousRegexPattern(regex)
select regex,
  "Potentially vulnerable regular expression. Review nested repetition, "
  + "alternation and overlapping alternatives for catastrophic backtracking. "
  + "Test with adversarial input."

/**
 * Report dynamically constructed regular expressions.
 */
from Expr expression
where
  exists(CallExpr call |
    expression = call and isDynamicRegExpCall(call)
  )
  or
  exists(NewExpr construction |
    expression = construction and
    isDynamicRegExpConstruction(construction)
  )
select expression,
  "Regular expression pattern is dynamically constructed. Determine whether "
  + "the pattern is externally controlled, validate its source, and constrain "
  + "input length to reduce potential ReDoS exposure."
