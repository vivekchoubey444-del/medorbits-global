# MedOrbits Well-Known Resources

**Project:** MedOrbits Global  
**Version:** 3.2.2  
**Directory:** `public/.well-known/`

## 1. Purpose

This directory contains publicly accessible metadata and discovery files used by browsers, mobile applications, identity providers and security integrations.

Resources follow the IETF `/.well-known/` URI convention.

## 2. Directory Structure

```text
.well-known/
├── README.md
├── apple-app-site-association
├── change-password
└── openid-configuration
```

## 3. Resource Registry

| File | Purpose |
|—|—|
| `apple-app-site-association` | Apple Universal Links and associated domains |
| `change-password` | Standard password-change discovery endpoint |
| `openid-configuration` | OpenID Connect provider metadata |

## 4. Apple App Site Association

**Endpoint:**

```text
https://medorbits.in/.well-known/apple-app-site-association
```

Requirements:

- Valid JSON without a `.json` extension.
- Correct Apple Developer Team ID.
- Correct application bundle identifier.
- HTTPS delivery.
- No redirects.
- Public accessibility.
- Valid associated-domain entitlement in the iOS application.

## 5. Change Password

**Endpoint:**

```text
https://medorbits.in/.well-known/change-password
```

This endpoint should redirect users to the official password-management page.

Requirements:

- Secure HTTPS destination.
- Authentication before password changes.
- Current-password or approved recovery verification.
- CSRF protection where applicable.
- Rate limiting.
- Secure password-reset token handling.

## 6. OpenID Connect Configuration

**Endpoint:**

```text
https://medorbits.in/.well-known/openid-configuration
```

The OpenID Connect discovery document describes the identity provider’s supported endpoints and capabilities.

Before publication, verify:

- Issuer URL.
- Authorization endpoint.
- Token endpoint.
- UserInfo endpoint.
- JWKS endpoint.
- Supported grant types.
- Signing algorithms.
- PKCE support.
- Token authentication methods.
- Logout capabilities.

Do not advertise endpoints or capabilities that are not implemented.

## 7. HTTP and Hosting Requirements

All public resources should:

- Use HTTPS.
- Return appropriate HTTP status codes.
- Avoid authentication requirements for public metadata.
- Use correct content types.
- Avoid unexpected redirects.
- Be accessible without session cookies.

Recommended content types:

| Resource | Content-Type |
|—|—|
| Apple association | `application/json` |
| Change password | `text/html; charset=utf-8` |
| OpenID configuration | `application/json` |
| README | `text/markdown; charset=utf-8` |

## 8. Security Policy

- Never publish credentials or private keys.
- Never expose internal service URLs.
- Keep signing private keys outside the public directory.
- Publish only public JWKS keys.
- Validate all external identity-provider configuration.
- Review changes before deployment.
- Do not expose internal account or user information.

## 9. Validation Checklist

- [ ] All filenames match their required endpoint paths.
- [ ] JSON documents parse successfully.
- [ ] Apple Team ID and bundle ID are correct.
- [ ] Password-change destination exists.
- [ ] OpenID endpoints are implemented and tested.
- [ ] HTTPS is enforced.
- [ ] No unexpected redirects occur.
- [ ] Correct content types are returned.
- [ ] No secrets are present.
- [ ] Production endpoints are externally verified.

## 10. Implementation Status

These files define the intended discovery resources. Their presence does not establish that the corresponding Apple association, password-management or OpenID Connect services are fully implemented.

—

**Maintainer:** MedOrbits Global  
**Version:** 3.2.2  
**License:** MIT
