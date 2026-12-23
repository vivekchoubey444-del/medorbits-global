# MedOrbits Local Agent — Cache

**Directory:** `.medorbits-local-agent/cache/`  
**Version:** 2.0.0  
**Policy:** MO-CACHE-001  
**Classification:** Internal  
**Owner:** MedOrbits Global

—

## 1. Purpose

The cache directory provides temporary, regenerable storage for approved local-agent data that can improve performance without becoming the authoritative source of application state.

Cache contents are disposable. The agent must remain correct when the cache is:

- Empty.
- Expired.
- Unavailable.
- Corrupted.
- Cleared or rebuilt.

Do not store irreplaceable state, credentials, or sensitive records in this directory.

The cache is an optimization layer, not a database, queue, audit log, or backup system.

## 2. Directory Structure

```text
cache/
├── README.md
├── .gitignore
├── cache.config.json
├── index/
│   └── .gitkeep
├── application/
│   └── .gitkeep
├── api/
│   └── .gitkeep
├── dependencies/
│   └── .gitkeep
├── temporary/
│   └── .gitkeep
├── locks/
│   └── .gitkeep
└── quarantine/
    └── .gitkeep
```

### 2.1 Directory Responsibilities

| Directory | Purpose |
|—|—|
| `index/` | Rebuildable lookup indexes and cache metadata |
| `application/` | Reusable, non-sensitive computation results |
| `api/` | Explicitly approved and safe-to-cache API responses |
| `dependencies/` | Dependency metadata and validation results |
| `temporary/` | Short-lived temporary objects |
| `locks/` | Coordination files for cache writers and cleanup |
| `quarantine/` | Isolated invalid, malformed, or suspicious cache objects |

## 3. Cache Design Principles

1. Cache only data that can be safely regenerated or fetched again.
2. Treat every cache entry as untrusted input and validate it before use.
3. Make cache misses and cache failures safe by falling back to authoritative sources or recomputing values.
4. Define TTL, size limits, and eviction behavior per cache category.
5. Use deterministic, versioned cache keys.
6. Avoid storing personal, confidential, or security-sensitive data.
7. Never use cache as a queue, durable database, audit log, or backup.
8. Keep generated cache files out of source control.

## 4. Cache Keys and Entry Format

### 4.1 Key Generation

Cache keys must be derived from a canonical representation of the input and relevant execution context.

Use a cryptographic hash such as SHA-256 to avoid embedding raw input values in filenames.

Recommended key structure:

```text
application:v1:<sha256>
api:v2:<sha256>
dependencies:v1:<sha256>
```

The hash placeholder is illustrative. The runtime must calculate the actual digest.

### 4.2 Key Requirements

- Include a namespace and schema or format version.
- Normalize input before hashing.
- Include relevant business-logic and serialization context.
- Use deterministic encoding.
- Enforce the configured maximum key length.
- Do not embed secrets, access tokens, raw personal data, or sensitive URL query parameters.

### 4.3 Entry Metadata

A cache entry should contain the following fields as appropriate:

| Field | Description |
|—|—|
| `schema_version` | Entry schema version |
| `key` | Canonical cache key or safe identifier |
| `namespace` | Cache category |
| `created_at` | UTC creation timestamp |
| `expires_at` | UTC expiration timestamp |
| `ttl_seconds` | Configured lifetime |
| `content_type` | Serialized content type |
| `payload_size_bytes` | Serialized payload size |
| `payload_checksum` | Payload integrity checksum |
| `producer_version` | Producing component version |
| `cache_format_version` | Cache serialization format |

Do not store secrets or sensitive request metadata in entry metadata.

## 5. TTL and Expiration

Use explicit expiration timestamps and validate them on every read.

### 5.1 Suggested Starting Defaults

| Category | Suggested TTL |
|—|—:|
| Application computation results | 1 hour |
| API responses | 5 minutes |
| Dependency metadata | 6 hours |
| Index metadata | 30 minutes |
| Temporary objects | 15 minutes |

These are starting recommendations, not universal rules. Configure TTL according to data freshness requirements and upstream cache directives.

### 5.2 Expiration Rules

- Respect `Cache-Control`, `Expires`, `ETag`, and `Last-Modified` where applicable.
- Never cache responses marked `no-store`.
- Do not cache authenticated responses or private data without a documented security review.
- Never serve expired entries as fresh.
- Explicitly configure stale-while-revalidate per namespace if implemented.
- Expose stale status to the caller whenever stale data is permitted.

## 6. Size Limits and Eviction

Set both per-entry and total-cache limits.

### 6.1 Suggested Initial Limits

| Setting | Suggested Value |
|—|—:|
| Maximum cache directory size | 100 MiB |
| Maximum single entry | 5 MiB |
| Cleanup interval | 1 hour |
| Default eviction policy | LRU |
| Expired-entry priority | First |

The configured limits must be enforced by the cache implementation, not merely documented.

### 6.2 Eviction Requirements

- Track total bytes and entry count.
- Remove expired entries before evicting valid entries.
- Use least recently used (LRU) eviction where configured.
- Prevent unbounded cache growth.
- Handle disk-full errors without crashing the agent.
- Preserve pinned entries when supported.
- Never evict active lock files or files currently being written.
- Coordinate cleanup with active writers.

## 7. Atomic Writes and Concurrency

Cache writes must prevent partially written entries from becoming visible.

### 7.1 Write Sequence

1. Calculate and validate the cache key.
2. Acquire a namespace/key lock or equivalent process-safe coordination mechanism.
3. Create a unique temporary file in the same filesystem.
4. Write the serialized cache entry.
5. Flush and close the file.
6. Validate the serialized record and checksum.
7. Atomically rename the temporary file to its final cache path where supported.
8. Release the lock.
9. On failure, remove only the temporary file owned by that operation.

### 7.2 Locking Requirements

- Use process-safe coordination when multiple processes share the cache.
- Do not assume an in-process mutex coordinates multiple processes.
- Verify lock ownership before releasing a lock.
- Do not automatically delete a lock merely because its timestamp is old.
- Verify the owning process and lock identity before stale-lock recovery.
- Isolate cache directories by instance if safe cross-process locking is unavailable.

## 8. Integrity and Validation

Treat every cache entry as untrusted input.

### 8.1 Validation Requirements

- Validate JSON or other expected formats before deserialization.
- Check entry schema and cache format version.
- Verify payload size and checksum when configured.
- Reject path traversal and absolute paths.
- Reject unexpected file types.
- Prevent symbolic-link escapes.
- Validate namespace and key formats.
- Reject malformed or checksum-mismatched entries.

### 8.2 Corruption Handling

- Treat corrupt entries as cache misses.
- Move suspicious entries to `quarantine/` only when safe.
- Never execute quarantined content.
- Rebuild indexes from validated entries where possible.
- Do not automatically purge quarantine contents without an explicit retention policy.

A checksum detects accidental corruption relative to the stored checksum. It does not establish authenticity if an attacker can modify both the payload and checksum.

## 9. API Response Caching

API response caching requires explicit approval and strict authorization boundaries.

### 9.1 Allowed Responses

Cache only endpoints and response classes explicitly approved by the integration owner.

### 9.2 Prohibited Response Content

Do not cache responses containing:

- Credentials or authentication tokens.
- Private user information.
- Medical or health data.
- Payment information.
- Session credentials.
- Other confidential or security-sensitive records.

### 9.3 API Cache Rules

- Do not cache non-idempotent operations such as payments, writes, or state-changing requests.
- Respect upstream cache directives.
- Respect authorization and tenant boundaries.
- Include safe tenant, locale, API version, and representation dimensions when they affect the response.
- Never share user-specific entries across users or tenants.
- Do not cache authentication or authorization decisions beyond their explicitly approved lifetime.
- Reject responses containing `Set-Cookie` unless an explicit security policy permits them.
- Do not cache responses marked `private`, `no-store`, or `no-cache`.

## 10. Security and Privacy

### 10.1 Sensitive Data Restrictions

Never store:

- Passwords.
- API keys.
- Access tokens.
- Refresh tokens.
- Private keys.
- Cookies.
- Session credentials.
- Payment credentials.
- Private medical or personal documents.

### 10.2 Filesystem Security

- Apply restrictive filesystem permissions.
- Keep cache directories outside publicly served web roots.
- Do not follow symbolic links outside the approved cache root.
- Normalize and validate paths before file operations.
- Do not load executable code or plugins from cache.
- Treat cached API content and dependency metadata as untrusted data.
- Redact sensitive values before writing metadata.
- Do not include cache contents in reports, backups, or support bundles by default.

## 11. Cleanup and Recovery

The cleanup process must follow a controlled sequence.

### 11.1 Cleanup Sequence

1. Acquire a cleanup lock.
2. Identify expired entries using validated metadata.
3. Remove expired entries.
4. Apply the configured eviction policy when size limits are exceeded.
5. Skip active writes and valid active locks.
6. Record aggregate cleanup results without logging cached payloads.
7. Release the cleanup lock.

### 11.2 Recovery Rules

| Condition | Required Action |
|—|—|
| Corrupted index | Rebuild from validated entries |
| Corrupted entry | Treat as a miss and isolate or remove |
| Unavailable cache directory | Continue without caching where possible |
| Disk-full condition | Disable or reject cache writes safely |
| Lock timeout | Fail the cache operation safely |
| Invalid metadata | Reject the affected entry |

Cache failures must not prevent essential agent operations.

## 12. Git and Backup Policy

Cache data is generated, temporary, and potentially sensitive. It must not be committed to Git.

### 12.1 Git Requirements

- Keep the cache-local `.gitignore` in place.
- Track only documentation, reviewed configuration, and optional `.gitkeep` placeholders.
- Exclude generated indexes, payloads, locks, temporary files, and quarantine contents.
- Do not add cache contents to automated commit-and-push path lists.
- Do not commit local cache data even when it appears harmless.

### 12.2 Recommended Root-Level Ignore Rules

The following rules are intended for a repository-root `.gitignore`:

```gitignore
# MedOrbits Local Agent cache data
/.medorbits-local-agent/cache/*

!/.medorbits-local-agent/cache/README.md
!/.medorbits-local-agent/cache/.gitignore
!/.medorbits-local-agent/cache/cache.config.json
!/.medorbits-local-agent/cache/cache.config.schema.json

!/.medorbits-local-agent/cache/index/
!/.medorbits-local-agent/cache/application/
!/.medorbits-local-agent/cache/api/
!/.medorbits-local-agent/cache/dependencies/
!/.medorbits-local-agent/cache/temporary/
!/.medorbits-local-agent/cache/locks/
!/.medorbits-local-agent/cache/quarantine/

# Preserve directory placeholders
!/.medorbits-local-agent/cache/**/.gitkeep
```

The cache-local `.gitignore` should remain the primary policy for cache contents.

## 13. Operational Checklist

Before enabling the cache implementation, verify the following:

- [ ] Cache contents are fully regenerable.
- [ ] TTL and size limits are configured and enforced.
- [ ] Cache keys are deterministic, hashed, and versioned.
- [ ] Sensitive and user-specific data is excluded or strictly isolated.
- [ ] API caching respects upstream directives and authorization boundaries.
- [ ] Writes are atomic and concurrent access is coordinated.
- [ ] Expired entries are never treated as fresh.
- [ ] Corrupt entries fail closed as cache misses.
- [ ] Cleanup and eviction are bounded.
- [ ] Cache failure does not prevent essential agent operation.
- [ ] Cache contents are excluded from Git and backups by default.
- [ ] Configuration is validated against the matching JSON Schema.
- [ ] Runtime behavior is covered by automated tests.

## 14. Implementation Requirements

The configuration file defines policy and defaults. It does not independently implement cache behavior.

The runtime cache implementation must:

1. Load and validate `cache.config.json`.
2. Enforce configured namespaces, TTLs, size limits, and eviction rules.
3. Generate deterministic cache keys.
4. Validate entries before returning cached values.
5. Enforce filesystem boundaries and permissions.
6. Coordinate concurrent operations.
7. Perform safe cleanup and recovery.
8. Emit sanitized operational metrics and logs.
9. Continue essential operations when caching is unavailable.
10. Fail safely when configuration or integrity validation fails.

Do not report a cache feature as operational until its implementation and tests confirm the behavior.

## 15. Important

The cache is an optimization layer, not a source of truth.

The MedOrbits Local Agent must be able to start and perform essential operations with an empty cache.

Cache configuration settings take effect only when the runtime cache implementation validates and enforces them.
