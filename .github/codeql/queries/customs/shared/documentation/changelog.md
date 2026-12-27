# MedOrbits Global — CodeQL Custom Security Queries Changelog

**Organization:** MedOrbits Global  
**Component:** GitHub CodeQL Security  
**Directory:** `.github/codeql/queries/customs/shared/documentation/`  
**Filename:** `changelog.md`  
**Documentation Version:** 1.0.0  
**Project Version:** 3.2.3  
**Classification:** Internal Security  
**Owner:** MedOrbits Global Security Engineering  
**Policy:** MO-CODEQL-SHARED-001  
**Status:** MAINTAINED  
**Encoding:** UTF-8  
**Line Endings:** LF

—

## 1. Purpose

This document records changes to the MedOrbits Global custom CodeQL security query collection.

It tracks:

- Query pack metadata changes.
- CodeQL dependency updates.
- New, modified, and retired security queries.
- Query compilation and test improvements.
- Security policy and detection coverage changes.
- Compatibility and maintenance updates.

Each change must identify the affected component and its verification status.

## 2. Versioning Policy

The changelog follows semantic versioning principles.

| Version level | Intended change |
|—|—|
| Major | Breaking query-pack, policy, or architecture changes |
| Minor | New security queries, detection capabilities, or significant improvements |
| Patch | Bug fixes, metadata corrections, and documentation updates |

Query-pack versions and documentation versions are maintained independently.

## 3. Changelog

### 3.1 JavaScript Security Query Pack — 2.2.0

**Release:** 2026-12-27  
**Component:** `medorbits/custom-javascript-security`  
**Manifest:** `javascript/qlpack.yml`  
**Policy:** `MO-CODEQL-JAVASCRIPT-001`

#### Changed

- Upgraded the query pack version from `2.1.0` to `2.2.0`.
- Updated the CodeQL JavaScript library dependency declaration to use a compatible-version resolution range.
- Removed the unnecessary `extractor` field from the query-pack manifest.
- Removed the explicit `library: false` declaration.
- Improved the pack description to clarify JavaScript and TypeScript security coverage.
- Retained the existing pack name, author, license, and security ownership.

#### Intended security coverage

The pack is intended to support custom detection for:

- Command injection.
- Hardcoded credentials and credential exposure.
- Insecure deserialization.
- Path traversal.
- Prototype pollution.
- Dynamic code evaluation.
- Unsafe redirects.
- Regular-expression injection.
- Cross-site scripting (XSS).

These are intended coverage areas, not confirmation that every detection is implemented or validated.

#### Verification

| Check | Status |
|—|—|
| Manifest replacement prepared | COMPLETED |
| Pack installation | NOT VERIFIED |
| Dependency resolution | NOT VERIFIED |
| Lock-file generation | NOT VERIFIED |
| Query compilation | NOT VERIFIED |
| Query test execution | NOT VERIFIED |
| Security detection validation | NOT VERIFIED |

#### Required follow-up

1. Run `codeql pack install` from the repository root.
2. Commit the generated `codeql-pack.lock.yml`.
3. Run `codeql pack check`.
4. Compile all queries in the JavaScript pack.
5. Add positive and negative test cases for every custom query.
6. Review query precision and false-positive behavior.
7. Record the verified CodeQL CLI and library versions.

### 3.2 Previous Release — 2.1.0

**Component:** `medorbits/custom-javascript-security`

#### Baseline

- Established the JavaScript and TypeScript custom security query pack.
- Declared `codeql/javascript-all` as the query library dependency.
- Documented the intended security coverage areas.
- Established MedOrbits Global Security Engineering as the component owner.

**Verification:** Historical baseline; implementation status must be established through repository testing.

## 4. Shared Query Collection Changes

Changes affecting multiple custom query packs must be recorded here.

| Date | Component | Change | Status |
|—|—|—|—|
| 2026-12-27 | JavaScript | Query pack metadata upgraded to 2.2.0 | Prepared |

Do not record a query as implemented merely because it appears in a pack description or documentation.

## 5. Security Query Lifecycle

Every custom query should follow this lifecycle:

1. Proposal and security objective definition.
2. Query implementation.
3. CodeQL compilation.
4. Positive test-case validation.
5. Negative test-case validation.
6. False-positive and false-negative review.
7. Security engineering approval.
8. Release and changelog entry.

## 6. Change Recording Requirements

Every future entry must include:

- Release date.
- Component and query-pack name.
- Previous and new version.
- Affected files.
- Added, changed, fixed, or removed functionality.
- Compatibility considerations.
- Test and compilation results.
- Verification status.
- Required follow-up actions.

Never claim successful execution, compilation, or deployment without corresponding test evidence.

## 7. Maintenance Policy

- Keep this changelog under version control.
- Record meaningful changes in chronological order.
- Preserve historical release entries.
- Update documentation when query-pack architecture changes.
- Review dependency updates before production adoption.
- Keep generated lock files under version control.
- Do not include real credentials, tokens, private keys, or sensitive vulnerability data.

## 8. Change History

| Version | Date | Description |
|—|—|—|
| 1.0.0 | 2026-12-27 | Initial shared CodeQL custom-query changelog |
| 1.0.0 | 2026-12-27 | Recorded JavaScript query pack 2.2.0 upgrade |

—

**End of File — MedOrbits Global CodeQL Changelog**
