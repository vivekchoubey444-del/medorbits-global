# Security baseline and operational requirements

## Secret incident
The source archive contained a tracked `.env` and Git history with non-empty credential-like values. The release archive excludes `.env`, but this does not revoke old credentials. Rotate every real credential that appeared in the repository or its history: database, SMTP, JWT/session, payment, storage and third-party API credentials. If the repository was pushed to a remote, coordinate Git history cleanup after rotation. Do not assume deleting the latest file is sufficient.

## Controls implemented in this release
- `.env` is excluded from the release archive and ignored by Git.
- Separate root website and API environment templates.
- PostgreSQL-backed opaque sessions; only SHA-256 token hashes are stored.
- HttpOnly, SameSite=Strict session cookie; Secure in production.
- Password hashes use bcryptjs with work factor 12.
- Registration cannot assign privileged roles; admin is not self-registerable.
- Email verification is required before login.
- Authentication and sensitive operations use rate limits.
- Browser mutations are checked against the configured Origin allowlist.
- Payment amounts are read from the server-side active service catalogue.
- Razorpay checkout signatures and webhook signatures are verified.
- Webhook events are idempotently recorded.
- Private documents must not be served from the public static directory.

## Must be completed before production
- Configure SMTP, PostgreSQL, Razorpay live credentials and webhook secret in the hosting secret manager.
- Configure exact HTTPS frontend origins and proxy hops.
- Configure shared rate-limit storage (Redis) when running multiple API instances.
- Configure malware scanning and private object storage for uploaded documents.
- Add MFA for administrators and a tested recovery process.
- Complete privacy/retention/legal review and audit-log access controls.
- Run dependency, SAST, DAST, penetration, authorization and restore tests.
- Test refunds, settlement reconciliation and payment dispute handling.

No secret values belong in this document or repository.

## Content Security Policy migration note

The public web gateway uses a transitional production CSP because the existing site still contains inline scripts and styles, and the checkout page loads Razorpay Checkout. The policy restricts default sources, blocks objects and framing, and allows only the required Razorpay script/frame/connect origins, but it still permits `unsafe-inline` for compatibility. This is not the final strict-CSP posture. Move inline scripts/styles into versioned external files or implement per-response nonces/hashes, then remove `unsafe-inline` and validate every public, account and admin page in staging.


## Admin and domain authorization boundary

The presence of static files under `admin/` does not implement administrator authorization. The active API currently enables only health, auth and payment routes by default. Do not expose privileged administration, admission decisions, document review, refund actions or user-management functions until each API route enforces server-side role/permission checks, resource ownership rules and audit logging, with negative authorization tests.
