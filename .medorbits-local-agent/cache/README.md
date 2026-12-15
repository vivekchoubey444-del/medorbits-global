MedOrbits Local Agent — Cache

Directory: .medorbits-local-agent/cache/
Purpose: Temporary, regenerable storage for approved local-agent data that can improve performance without becoming the authoritative source of application state.

Cache contents are disposable. The agent must remain correct when the cache is empty, expired, unavailable, or cleared. Do not store irreplaceable state, credentials, or sensitive records in this directory.

Directory structure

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

|Directory      |Purpose                                                 |
|—————|———————————————————|
|`index/`       |Rebuildable lookup indexes and cache metadata           |
|`application/` |Reusable, non-sensitive computation results             |
|`api/`         |Explicitly approved and safe-to-cache API responses     |
|`dependencies/`|Dependency metadata and validation results              |
|`temporary/`   |Short-lived temporary objects                           |
|`locks/`       |Coordination files for cache writers and cleanup        |
|`quarantine/`  |Isolated invalid, malformed, or suspicious cache objects|

Cache design principles

1. Cache only data that can be safely regenerated or fetched again.
2. Treat every cache entry as untrusted input and validate it before use.
3. Make cache misses and cache failures safe: the application should fall back to its authoritative source or recompute the value.
4. Define TTL, size limits, and eviction behavior per cache category.
5. Use deterministic, versioned cache keys.
6. Avoid storing personal, confidential, or security-sensitive data.
7. Do not use cache as a queue, durable database, audit log, or backup.
8. Keep cache files out of source control.

Cache keys and entries

Cache keys should be derived from a canonical representation of the input and relevant context. Use a cryptographic hash such as SHA-256 to avoid embedding raw input values in filenames.

A cache entry should include, as appropriate:

• schema_version
• key
• namespace
• created_at in UTC
• expires_at in UTC
• ttl_seconds
• content_type
• payload_size_bytes
• payload_checksum
• producer_version
• cache_format_version

Do not put secrets, access tokens, raw personal data, or full request URLs containing sensitive query parameters in keys or metadata.

Include a namespace and version in keys so changes to serialization, business logic, or data shape naturally invalidate old entries. For example:

application:v1:<sha256>
api:v2:<sha256>
dependencies:v1:<sha256>

The hash placeholder above is illustrative; the runtime must calculate the actual digest.

TTL and expiration

Use explicit expiration times and validate them on every read. Suggested starting defaults:

|Category                       |Suggested default TTL                                 |
|-——————————|——————————————————:|
|Application computation results|1 hour                                                |
|API responses                  |5 minutes, unless the API contract specifies otherwise|
|Dependency metadata            |6 hours                                               |
|Index metadata                 |30 minutes                                            |
|Temporary objects              |15 minutes                                            |

These values are examples, not universal rules. Configure TTL by data freshness requirements and upstream cache directives. Respect Cache-Control, Expires, ETag, and Last-Modified where applicable. Do not cache responses marked no-store, authenticated responses, or private data unless a documented security review explicitly permits it.

Expired entries must never be served as fresh. If stale-while-revalidate is implemented, it must be explicitly configured per namespace and must expose the stale status to the caller.

Size limits and eviction

Set both per-entry and total-cache limits. Suggested initial limits:

• Maximum cache directory size: 100 MiB.
• Maximum single entry: 5 MiB.
• Cleanup interval: 1 hour.
• Default eviction: least recently used (LRU), with expired entries removed first.

The configured values must be enforced by the cache implementation, not merely documented. Track total bytes and entry count. Prevent unbounded growth and handle disk-full errors without crashing the agent.

Never evict active lock files or files currently being written. Coordinate cleanup with writers.

Atomic writes and concurrency

1. Calculate and validate the cache key.
2. Acquire a namespace/key lock or equivalent process-safe coordination mechanism.
3. Write the new entry to a unique temporary file in the same filesystem.
4. Flush and close the file.
5. Validate the serialized record and checksum.
6. Atomically rename the temporary file to its final cache path where supported.
7. Release the lock.
8. On failure, remove only the temporary file owned by that operation.

Use lock expiry and stale-lock recovery to prevent abandoned locks from blocking the cache indefinitely. Do not assume an in-process mutex coordinates multiple processes. If multiple agent instances share a cache directory, use an appropriate cross-process locking strategy or isolate each instance’s cache.

Integrity and validation

• Validate JSON or other expected formats before deserialization.
• Check the entry schema and cache format version.
• Verify payload size and checksum when configured.
• Reject path traversal, absolute paths, unexpected file types, and symbolic-link escapes.
• Treat malformed or checksum-mismatched entries as cache misses.
• Move suspicious entries to quarantine/ only when safe to do so; never execute quarantined content.
• Rebuild indexes from valid entries when possible.

A checksum detects accidental corruption relative to the stored checksum; it does not establish authenticity if an attacker can modify both the payload and checksum.

API response caching

API responses require special care:

• Cache only endpoints and response classes explicitly approved by the integration owner.
• Do not cache responses containing credentials, tokens, private user information, medical data, payment data, or other sensitive information.
• Do not cache non-idempotent operations such as payments, writes, or state-changing requests.
• Respect upstream cache directives and authorization boundaries.
• Include safe tenant, locale, API version, and representation dimensions in the key when they affect the response.
• Never share a cache entry across users or tenants when the response is user-specific.
• Do not cache authentication or authorization decisions beyond their explicitly approved lifetime.

Security and privacy

• Apply restrictive filesystem permissions.
• Do not store passwords, API keys, access tokens, refresh tokens, private keys, cookies, or session credentials.
• Redact sensitive values before writing cache metadata.
• Keep cache directories outside publicly served web roots.
• Do not follow symbolic links outside the approved cache root.
• Validate paths after normalization and before file operations.
• Do not load executable code or plugins from cache.
• Treat cached API content and dependency metadata as untrusted data.
• Do not include cache contents in reports, backups, or support bundles by default.

Cleanup and recovery

The cleanup process should:

1. Acquire a cleanup lock.
2. Identify expired entries using validated metadata.
3. Remove expired entries before evicting valid entries for size limits.
4. Apply the configured eviction policy.
5. Skip active writes and valid active locks.
6. Record aggregate cleanup results without logging cached payloads.
7. Release the cleanup lock.

If the cache index is corrupted, rebuild it from validated entries. If an entry is corrupt, treat it as a miss and isolate or remove it. If the cache directory is unavailable, continue without caching where possible and emit a sanitized operational warning.

Git policy

Cache data is generated, temporary, and potentially sensitive. It should not be committed to Git.

Recommended .gitignore entries:

# MedOrbits Local Agent cache data
/.medorbits-local-agent/cache/*
!/.medorbits-local-agent/cache/README.md
!/.medorbits-local-agent/cache/.gitignore
!/.medorbits-local-agent/cache/cache.config.json
!/.medorbits-local-agent/cache/index/
!/.medorbits-local-agent/cache/application/
!/.medorbits-local-agent/cache/api/
!/.medorbits-local-agent/cache/dependencies/
!/.medorbits-local-agent/cache/temporary/
!/.medorbits-local-agent/cache/locks/
!/.medorbits-local-agent/cache/quarantine/

# Cache contents and runtime artifacts
**/cache/**
*.cache
*.cache.json
*.cache.bin
*.cache.tmp
*.lock
*.partial
*.staging

# Preserve directory placeholders
!**/.gitkeep

The rules above are intended for a cache-local .gitignore. Keep only documentation, the reviewed configuration file, and optional .gitkeep placeholders tracked. Do not add cache contents to automated commit-and-push path lists.

Operational checklist

☐ Cache contents are fully regenerable.
☐ TTL and size limits are configured and enforced.
☐ Cache keys are deterministic, hashed, and versioned.
☐ Sensitive and user-specific data is excluded or strictly isolated.
☐ API caching respects upstream directives and authorization boundaries.
☐ Writes are atomic and concurrent access is coordinated.
☐ Expired entries are never treated as fresh.
☐ Corrupt entries fail closed as cache misses.
☐ Cleanup and eviction are bounded.
☐ Cache failure does not prevent essential agent operation.
☐ Cache contents are excluded from Git and backups by default.

Important

The cache is an optimization layer, not a source of truth. The agent must be able to start and perform essential operations with an empty cache. Cache configuration settings take effect only when the runtime cache implementation validates and enforces them.