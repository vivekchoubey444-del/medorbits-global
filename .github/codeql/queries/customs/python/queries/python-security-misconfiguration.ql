
/**
 * ============================================================================
 * MEDORBITS GLOBAL | PYTHON SECURITY MISCONFIGURATION DETECTION
 * File: /.github/codeql/queries/customs/python/queries/python-security-misconfiguration.ql
 * Version: 1.0.0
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
 *   - Unsafe pickle deserialization.
 *   - TLS verification bypass through unverified SSL contexts.
 *   - Weak MD5 and SHA-1 hashing APIs.
 *
 * SECURITY REQUIREMENTS
 *   - Never deserialize untrusted pickle data.
 *   - Require certificate and hostname verification for TLS.
 *   - Use modern cryptographic hash algorithms.
 *   - Review every finding before applying automated remediation.
 * ============================================================================
 */

import python

/**
 * Identify calls to a potentially unsafe API by function name.
 */
predicate isSecuritySensitiveCall(Call call) {
  exists(Attribute attribute |
    call.getFunc() = attribute and
    (
      attribute.getName() = "loads" and
      (
        attribute.getObject().toString().regexpMatch(".*pickle.*")
      )
      or
      attribute.getName() = "_create_unverified_context"
      or
      (
        attribute.getName() = "md5" and
        attribute.getObject().toString().regexpMatch(".*hashlib.*")
      )
      or
      (
        attribute.getName() = "sha1" and
        attribute.getObject().toString().regexpMatch(".*hashlib.*")
      )
    )
  )
  or
  exists(Name name |
    call.getFunc() = name and
    name.getId() = "loads"
  )
}

/**
 * Report potentially insecure API usage.
 */
from Call call
where
  isSecuritySensitiveCall(call)
select call,
  "Potential Python security misconfiguration. Review this API usage: "
  + "avoid unsafe deserialization, unverified TLS contexts, and weak "
  + "cryptographic hashing algorithms."
