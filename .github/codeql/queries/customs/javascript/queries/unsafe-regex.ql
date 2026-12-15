
/**
 * ============================================================================
 * MEDORBITS GLOBAL | CODEQL JAVASCRIPT UNSAFE REGULAR EXPRESSION DETECTION
 * File: /.github/codeql/queries/customs/javascript/queries/unsafe-regex.ql
 * Version: 1.0.0
 *
 * Query: medorbits/javascript-unsafe-regex
 * Language: JavaScript / TypeScript
 * Kind: problem
 * Severity: warning
 * Precision: medium
 *
 * PURPOSE
 *   Identify potentially vulnerable regular expressions that may cause
 *   catastrophic backtracking and Regular Expression Denial of Service
 *   (ReDoS).
 *
 * DETECTION TARGETS
 *   - Nested quantifiers.
 *   - Repeated overlapping alternations.
 *   - Quantified groups containing ambiguous repetition.
 *   - RegExp constructors using dynamically supplied patterns.
 *
 * SECURITY
 *   - Avoid ambiguous nested repetition.
 *   - Bound input length before matching.
 *   - Use safe-regex analysis and adversarial test cases.
 *   - Avoid dynamically constructing regular expressions from untrusted input.
 * ============================================================================
 */

import javascript

/**
 * Identify regular expression literals with potentially dangerous
 * nested repetition or overlapping alternation structures.
 */
predicate hasSuspiciousRegexPattern(RegExpLiteral regex) {
  regex.getPattern().regexpMatch(
    "(?s).*(\\([^)]*[+*][^)]*\\)[+*]|"
    + "\\([^)]*\\|[^)]*\\)[+*]|"
    + "([+*])\\s*([+*])).*"
  )
}

/**
 * Identify RegExp constructor calls with dynamic patterns.
 */
predicate isDynamicRegExpConstruction(NewExpr expression) {
  exists(VarAccess variable |
    expression.getCallee() = variable and
    variable.getName() = "RegExp" and
    not expression.getArgument(0) instanceof StringLiteral
  )
}

/**
 * Report suspicious regular-expression literals.
 */
from RegExpLiteral regex
where
  hasSuspiciousRegexPattern(regex)
select regex,
  "Potentially vulnerable regular expression. Review repetition and "
  + "alternation for catastrophic backtracking and test with adversarial input."

/**
 * Report dynamically constructed regular expressions separately.
 */
from NewExpr expression
where
  isDynamicRegExpConstruction(expression)
select expression,
  "Regular expression pattern is dynamically constructed. Validate the "
  + "pattern source and constrain input length to reduce ReDoS exposure."
