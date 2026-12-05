
# MedOrbits PWA — Installation Guide

## 1. Purpose

This package adds Progressive Web App (PWA) capabilities to an existing MedOrbits repository.

**This is a missing-files-only package.**

It does not replace the existing website, application pages, stylesheets, JavaScript functionality, educational content, or API implementation.

The package provides the files needed to support:

- Web app manifest and application metadata.
- Service worker registration.
- Offline fallback page.
- Installable application icons.
- Basic offline caching for eligible public resources.
- An installer that connects existing HTML pages to the PWA.

Review the actual files in the ZIP before applying it.

## 2. Files Included

Extract the ZIP into the existing repository root, preserving directory structure.

Expected files:

```text
MedOrbits/
│
├── manifest.json
├── service-worker.js
├── pwa-register.js
├── offline.html
├── install_pwa.py
│
└── assets/
    └── pwa/
        ├── icon-192.png
        ├── icon-512.png
        └── icon-maskable-512.png
```

### File responsibilities

| File | Purpose |
|—|—|
| `manifest.json` | PWA name, display settings, theme and icons |
| `service-worker.js` | Offline handling and eligible resource caching |
| `pwa-register.js` | Registers the service worker in supported browsers |
| `offline.html` | Fallback page when an eligible page is unavailable offline |
| `icon-192.png` | Standard application icon |
| `icon-512.png` | High-resolution application icon |
| `icon-maskable-512.png` | Maskable icon for supported launchers |
| `install_pwa.py` | Adds PWA references to existing HTML files |

The archive is not a complete repository. Do not delete or replace existing files that are not included.

## 3. Existing Repository Compatibility

The repository may already contain HTML pages referencing:

```html
<link rel=“manifest” href=“/manifest.json”>
```

The PWA package supplies the missing root manifest and related resources.

The installer should preserve existing valid manifest references and avoid inserting duplicate references.

Before installation, inspect:

- Existing manifest links.
- Existing service-worker registrations.
- Existing mobile-web-app metadata.
- Existing scripts in the HTML pages.
- Existing Content Security Policy settings.
- Existing application routing and offline handling.

**Important:** Do not register multiple competing service workers at the same scope. If another service worker already controls the root website, review and integrate its functionality rather than blindly replacing it.

## 4. Installation Procedure

### Step 1 — Create a backup

Create a Git branch or an external backup before modifying existing HTML files.

```bash
git status —short —branch
git switch -c feature/medorbits-pwa
```

Preserve any uncommitted work before switching branches.

### Step 2 — Extract the ZIP

Copy the package contents into the repository root.

Preserve the exact paths:

```text
/manifest.json
/service-worker.js
/pwa-register.js
/offline.html
/assets/pwa/icon-192.png
/assets/pwa/icon-512.png
/assets/pwa/icon-maskable-512.png
/install_pwa.py
```

Do not extract the package into a nested directory.

### Step 3 — Inspect the installer

Before running the installer, review:

```text
install_pwa.py
```

Confirm that it:

- Processes only intended HTML and HTM files.
- Preserves existing page content.
- Does not duplicate metadata or script references.
- Does not modify existing service-worker logic.
- Does not follow symbolic links outside the repository.
- Does not overwrite unrelated files.
- Reports modified files.
- Supports a preview or dry-run mode, if provided.

If the installer does not provide a dry-run mode, preserve a backup and inspect its source before execution.

### Step 4 — Run the installer

From the repository root:

```bash
python install_pwa.py
```

Use the Python version supported by the script.

Do not assume that running the installer is risk-free merely because it is designed to preserve layout and content.

### Step 5 — Review changes

Run:

```bash
git status —short
git diff —stat
git diff — ‘*.html’ ‘*.htm’
```

Review new files:

```bash
git ls-files —others —exclude-standard
```

Verify that:

- Existing content remains intact.
- No unrelated files changed.
- No duplicate manifest links were introduced.
- The registration script is loaded only once per page.
- Script loading does not interfere with existing page functionality.
- Existing routes and navigation remain unchanged.

If the result is incorrect, restore only the affected files from your backup or Git branch after reviewing the changes.

## 5. HTML Integration

The installer should connect eligible HTML pages to the PWA resources.

The expected integration is conceptually equivalent to:

```html
<link rel=“manifest” href=“/manifest.json”>
<meta name=“theme-color” content=“#153E75”>
<meta name=“mobile-web-app-capable” content=“yes”>

<script src=“/pwa-register.js” defer></script>
```

This is an example of the intended integration, not an instruction to insert duplicate tags manually.

Use the actual metadata and registration logic supplied by the package.

Avoid adding the registration script to pages where it is unnecessary or where another service worker already manages the page.

## 6. Service Worker and Caching Policy

The service worker must use a conservative caching policy.

### Eligible resources

Only same-origin GET requests for approved public resources should be considered for caching.

Examples may include:

- Public HTML pages.
- Public CSS files.
- Public JavaScript files.
- Public images.
- Application icons.
- Public static fonts.

### Excluded resources

Do not cache sensitive or user-specific content, including:

- Authentication and login endpoints.
- Registration and password-reset endpoints.
- Account and profile pages.
- Admin dashboards.
- Payment and subscription endpoints.
- Application submission endpoints.
- Private document and upload endpoints.
- API responses containing personal information.
- Session-specific or authorization-dependent pages.

Use an explicit allowlist and denylist. Do not rely only on filename extensions to identify safe resources.

### Cache freshness

The service worker should:

- Use versioned cache names.
- Remove obsolete application caches during activation.
- Avoid caching unsuccessful or opaque responses as normal application content.
- Avoid caching cross-origin requests.
- Avoid caching responses with sensitive or private content.
- Handle failed network requests without exposing cached private information.
- Provide an appropriate offline fallback for eligible public navigation requests.

Do not treat a successful service-worker registration as proof that all offline functionality works.

## 7. Offline Behaviour and Data Accuracy

Offline mode is intended to improve access to previously cached public resources.

It does not guarantee that all website features work without an internet connection.

The following may require a live connection:

- Login and authentication.
- Account updates.
- Admission applications.
- Payment processing.
- Document uploads.
- Contact and enquiry submissions.
- Live institution data.
- Updated admission deadlines.
- Current fees and counselling information.

Previously cached admission information may be outdated.

**Users must reconnect and verify current eligibility, fees, deadlines and admission procedures with official authorities before making decisions.**

## 8. Deployment Requirements

Deploy the PWA files alongside the existing website.

For a root-domain deployment, the expected public paths are:

| Resource | Expected URL path |
|—|—|
| Manifest | `/manifest.json` |
| Service worker | `/service-worker.js` |
| Registration script | `/pwa-register.js` |
| Offline fallback | `/offline.html` |
| Icon 192 | `/assets/pwa/icon-192.png` |
| Icon 512 | `/assets/pwa/icon-512.png` |
| Maskable icon | `/assets/pwa/icon-maskable-512.png` |

### HTTPS requirement

Normal service-worker operation requires a secure context.

Deploy through HTTPS. Localhost is generally treated as a secure development origin by supported browsers.

### Deployment under a subdirectory

The paths above assume deployment at the domain root.

If the website is hosted under a subdirectory, such as:

```text
https://example.com/medorbits/
```

review and update:

- Manifest `start_url`.
- Manifest `scope`.
- Icon paths.
- Service-worker registration URL.
- Service-worker scope.
- Offline fallback URL.
- HTML metadata references.

Do not assume that root-relative URLs beginning with `/` will work correctly under a subdirectory deployment.

### MIME types

Verify that the web server returns appropriate content types:

| Resource | Expected content type |
|—|—|
| `manifest.json` | `application/manifest+json` or an accepted JSON MIME type |
| `service-worker.js` | `text/javascript` or an accepted JavaScript MIME type |
| `pwa-register.js` | `text/javascript` or an accepted JavaScript MIME type |
| PNG icons | `image/png` |
| HTML pages | `text/html` |

The service worker must be served from the intended scope with a valid JavaScript response.

## 9. Verification Checklist

### A. Manifest verification

Open the website in Chrome.

Navigate to:

```text
DevTools → Application → Manifest
```

Confirm:

- [ ] Application name is correct.
- [ ] Short name is correct.
- [ ] Theme color is loaded.
- [ ] Background color is loaded.
- [ ] Start URL is correct.
- [ ] Display mode is correct.
- [ ] All icons load successfully.
- [ ] Maskable icon is recognized where supported.

### B. Service-worker verification

Navigate to:

```text
DevTools → Application → Service Workers
```

Confirm:

- [ ] `/service-worker.js` loads successfully.
- [ ] Registration succeeds.
- [ ] The expected scope is active.
- [ ] No competing service worker controls the same scope.
- [ ] Activation completes successfully.
- [ ] No installation or activation errors appear in the console.

For a root deployment, the intended scope is `/`.

### C. Online functionality

Test:

- [ ] Homepage loads.
- [ ] Navigation works.
- [ ] Public pages load.
- [ ] CSS and JavaScript assets load.
- [ ] Images and icons load.
- [ ] Existing forms remain functional.
- [ ] Login and account routes are unaffected.
- [ ] API requests continue to work.
- [ ] No console errors are introduced.

### D. Offline functionality

After opening selected public pages online:

1. Open Chrome DevTools.
2. Select Network.
3. Enable Offline.
4. Reload an eligible cached page.
5. Test an uncached public page.
6. Confirm that the offline fallback behaves correctly.
7. Re-enable the network.
8. Confirm that normal functionality returns.

Do not use offline testing to submit real payments or applications.

### E. Installation

**Android / Chrome**

1. Open the HTTPS website.
2. Use Chrome’s Install app option when available.
3. Complete installation.
4. Open the installed application.
5. Verify the icon, launch URL and display behaviour.

**iPhone / Safari**

1. Open the HTTPS website in Safari.
2. Tap Share.
3. Select Add to Home Screen.
4. Confirm the application name and icon.
5. Add the application.
6. Open it from the Home Screen.

PWA installation prompts and capabilities vary by browser and operating-system version.

## 10. Troubleshooting

| Problem | What to check |
|—|—|
| Manifest not detected | Manifest path, HTML link and MIME type |
| Icon not loading | File path, file existence and image format |
| Service worker not registering | HTTPS, JavaScript response and browser console |
| Scope is incorrect | Registration URL, service-worker location and scope |
| Offline page not loading | Cache rules, fallback path and installation lifecycle |
| Old content appears | Cache version and activation cleanup |
| Website behaves incorrectly | Existing scripts, duplicate registration and cache exclusions |
| Install option unavailable | Browser support, manifest configuration and installability criteria |
| PWA fails under a subdirectory | Absolute paths, start URL and service-worker scope |

## 11. Rollback

If the PWA integration causes problems:

1. Stop deployment of the changed version.
2. Preserve the current repository state.
3. Review the HTML and PWA file changes.
4. Restore only the affected files from the backup or approved Git revision.
5. Remove the registration reference from pages only if it was introduced by this patch.
6. Verify that the original website works.
7. Review browser service-worker registrations and caches during testing.

Do not delete unrelated website files or reset the entire repository to roll back a PWA-only change.

A previously installed service worker may remain registered in users’ browsers. A server-side rollback alone does not necessarily remove existing browser registrations or cached resources.

## 12. Release Acceptance Checklist

Before production deployment:

- [ ] All expected PWA files are present.
- [ ] All icon files are valid PNG images.
- [ ] Manifest metadata is correct.
- [ ] Existing HTML changes have been reviewed.
- [ ] Duplicate service-worker registrations have been avoided.
- [ ] Cache exclusions cover private and dynamic routes.
- [ ] Offline fallback works.
- [ ] Online website functionality is unchanged.
- [ ] HTTPS is enabled.
- [ ] Service-worker scope is correct.
- [ ] Root or subdirectory paths are correct.
- [ ] Android installation has been checked where supported.
- [ ] iOS Add to Home Screen has been checked.
- [ ] Rollback procedure is documented.

## 13. Important Limitations

This package adds PWA integration; it does not automatically:

- Convert every website feature into an offline feature.
- Make authentication work offline.
- Process payments offline.
- Synchronize offline form submissions.
- Guarantee that cached information is current.
- Replace the existing website architecture.
- Modify or migrate the PostgreSQL database.
- Deploy the website.
- Guarantee browser installation eligibility.

All application functionality must continue to follow the existing MedOrbits gateway/API architecture and security boundaries.

—

**Final instruction:** Treat this ZIP as an additive PWA integration. Preserve the existing MedOrbits application, review every modified HTML file, validate cache exclusions, test online and offline behaviour, and deploy only after the complete change set has been approved.
