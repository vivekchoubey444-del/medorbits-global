/**
 * ============================================================================
 * MEDORBITS GLOBAL | PYTHON SECURITY MISCONFIGURATION DETECTION
 * ============================================================================
 * File: /.github/codeql/queries/customs/python/queries/python-security-misconfiguration.ql
 * Version: 2.0.0
 *
 * Query: medorbits/python-security-misconfiguration
 * Language: Python
 * Kind: problem
 * Severity: warning
 * Precision: medium
 *
 * PURPOSE
 *   Detect common security-sensitive Python API misconfigurations.
 *
 * DETECTION COVERAGE
 *   01. Unsafe pickle deserialization.
 *   02. TLS verification bypasses.
 *   03. Weak MD5 and SHA-1 hashing.
 *   04. Disabled HTTPS certificate verification.
 *   05. Insecure SSL context construction.
 *   06. Unsafe YAML deserialization.
 *   07. Insecure HTTP request configuration.
 *
 * SECURITY REQUIREMENTS
 *   - Never deserialize untrusted pickle data.
 *   - Use yaml.safe_load() for untrusted YAML.
 *   - Require certificate and hostname verification.
 *   - Use modern cryptographic hash algorithms.
 *   - Never disable TLS verification in production.
 *   - Review every finding before automated remediation.
 *
 * LIMITATIONS
 *   Name-based API matching is heuristic and may produce false positives.
 *   It does not establish whether input is attacker-controlled.
 * ============================================================================
 */

import python

/**
 * Match a call to an attribute with a particular method name.
 */
predicate callsAttribute(Call call, string methodName) {
  exists(Attribute attribute |
    call.getFunc() = attribute and
    attribute.getName() = methodName
  )
}

/**
 * Match calls to a named function.
 */
predicate callsFunction(Call call, string functionName) {
  exists(Name name |
    call.getFunc() = name and
    name.getId() = functionName
  )
}

/**
 * Identify pickle deserialization calls.
 */
predicate isUnsafePickleDeserialization(Call call) {
  callsAttribute(call, "load")
  or
  callsAttribute(call, "loads")
}

/**
 * Identify potentially unsafe YAML deserialization.
 */
predicate isUnsafeYamlDeserialization(Call call) {
  callsAttribute(call, "load")
  or
  callsAttribute(call, "unsafe_load")
}

/**
 * Identify unverified SSL context construction.
 */
predicate createsUnverifiedSslContext(Call call) {
  callsAttribute(call, "_create_unverified_context")
}

/**
 * Identify weak hashing function calls.
 */
predicate usesWeakHashFunction(Call call) {
  callsAttribute(call, "md5")
  or
  callsAttribute(call, "sha1")
}

/**
 * Identify requests that explicitly disable certificate verification.
 */
predicate disablesHttpCertificateVerification(Call call) {
  exists(Keyword keyword |
    call.getKeyword(keyword) and
    keyword.getArg() = "verify" and
    keyword.getValue() instanceof False
  )
}

/**
 * Identify insecure SSL configuration patterns.
 */
predicate usesInsecureSslConfiguration(Call call) {
  callsAttribute(call, "CERT_NONE")
  or
  callsAttribute(call, "check_hostname")
}

/**
 * Identify potentially insecure API calls.
 */
predicate isSecuritySensitiveCall(Call call) {
  isUnsafePickleDeserialization(call)
  or
  isUnsafeYamlDeserialization(call)
  or
  createsUnverifiedSslContext(call)
  or
  usesWeakHashFunction(call)
  or
  disablesHttpCertificateVerification(call)
  or
  usesInsecureSslConfiguration(call)
}

/**
 * Classify the detected security misconfiguration.
 */
string getSecurityCategory(Call call) {
  result = "potentially unsafe pickle deserialization"
  and isUnsafePickleDeserialization(call)
  or
  result = "potentially unsafe YAML deserialization"
  and isUnsafeYamlDeserialization(call)
  or
  result = "unverified TLS context construction"
  and createsUnverifiedSslContext(call)
  or
  result = "weak cryptographic hashing"
  and usesWeakHashFunction(call)
  or
  result = "disabled HTTPS certificate verification"
  and disablesHttpCertificateVerification(call)
  or
  result = "potentially insecure SSL configuration"
  and usesInsecureSslConfiguration(call)
}

/**
 * Report potentially insecure Python API configurations.
 */
from Call call, string category
where
  category = getSecurityCategory(call)
select call,
  "Potential Python security misconfiguration: "
  + category
  + ". Review the API usage and apply a secure alternative. "
  + "Use safe deserialization, verified TLS connections and "
  + "modern cryptographic algorithms."
