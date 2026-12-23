/**
 * ============================================================================
 * MEDORBITS GLOBAL | PYTHON SECURITY MISCONFIGURATION DETECTION
 * ============================================================================
 * File: .github/codeql/queries/customs/python/queries/python-security-misconfiguration.ql
 * Version: 1.0.0
 *
 * Query: medorbits/python-security-misconfiguration
 * Language: Python
 * Kind: problem
 * Severity: warning
 * Precision: medium
 *
 * PURPOSE
 *   Identify potentially insecure Python application configurations.
 *
 * DETECTION COVERAGE
 *   01. Disabled TLS certificate verification.
 *   02. Flask debug mode enabled.
 *   03. Unsafe YAML loader configuration.
 *   04. Unverified SSL context creation.
 *
 * LIMITATIONS
 *   - Primarily syntax-based detection.
 *   - Does not resolve every imported alias or dynamically constructed value.
 *   - Findings require contextual security review.
 * ============================================================================
 */

/**
 * @name Python security misconfiguration
 * @description Identifies potentially insecure Python security configurations.
 * @kind problem
 * @problem.severity warning
 * @precision medium
 * @id medorbits/python-security-misconfiguration
 * @tags security
 *       external/cwe/cwe-016
 *       external/cwe/cwe-295
 *       external/cwe/cwe-489
 *       external/cwe/cwe-502
 */

import python

// ============================================================================
// 01. NAMED BOOLEAN ARGUMENT HELPERS
// ============================================================================

predicate hasNamedFalseArgument(Call call, string argumentName) {
  exists(Keyword keyword |
    call.getANamedArg() = keyword and
    keyword.getArg() = argumentName and
    keyword.getValue() instanceof False
  )
}

predicate hasNamedTrueArgument(Call call, string argumentName) {
  exists(Keyword keyword |
    call.getANamedArg() = keyword and
    keyword.getArg() = argumentName and
    keyword.getValue() instanceof True
  )
}

// ============================================================================
// 02. TLS CERTIFICATE VERIFICATION DISABLED
// ============================================================================

predicate isTlsVerificationDisabled(Call call) {
  (
    call.getFunc().toString() = "requests.get" or
    call.getFunc().toString() = "requests.post" or
    call.getFunc().toString() = "requests.put" or
    call.getFunc().toString() = "requests.patch" or
    call.getFunc().toString() = "requests.delete" or
    call.getFunc().toString() = "requests.request" or
    call.getFunc().toString() = "httpx.get" or
    call.getFunc().toString() = "httpx.post" or
    call.getFunc().toString() = "httpx.put" or
    call.getFunc().toString() = "httpx.patch" or
    call.getFunc().toString() = "httpx.delete" or
    call.getFunc().toString() = "httpx.request"
  ) and
  hasNamedFalseArgument(call, "verify")
}

// ============================================================================
// 03. FLASK DEBUG MODE ENABLED
// ============================================================================

predicate isFlaskDebugEnabled(Call call) {
  call.getFunc().toString() = "app.run" and
  hasNamedTrueArgument(call, "debug")
}

// ============================================================================
// 04. UNSAFE YAML LOADER
// ============================================================================

predicate isUnsafeYamlLoader(Call call) {
  call.getFunc().toString() = "yaml.load" and
  exists(Keyword loader |
    call.getANamedArg() = loader and
    loader.getArg() = "Loader" and
    (
      loader.getValue().toString() = "yaml.Loader" or
      loader.getValue().toString() = "yaml.UnsafeLoader"
    )
  )
}

// ============================================================================
// 05. UNVERIFIED SSL CONTEXT
// ============================================================================

predicate isUnverifiedSslContext(Call call) {
  call.getFunc().toString() = "ssl._create_unverified_context"
}

// ============================================================================
// 06. UNIFIED MISCONFIGURATION CLASSIFICATION
// ============================================================================

string getMisconfigurationCategory(Call call) {
  result = "TLS certificate verification disabled" and
  isTlsVerificationDisabled(call)
  or
  result = "Flask debug mode enabled" and
  isFlaskDebugEnabled(call)
  or
  result = "Unsafe YAML loader configuration" and
  isUnsafeYamlLoader(call)
  or
  result = "Unverified SSL context creation" and
  isUnverifiedSslContext(call)
}

// ============================================================================
// 07. SECURITY FINDINGS
// ============================================================================

from Call call, string category
where
  category = getMisconfigurationCategory(call)
select call,
  "Potential Python security misconfiguration: " + category +
  ". Review the configuration and apply the appropriate security controls."
