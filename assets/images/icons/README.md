# MedOrbits — Image Icons

**Directory:** `assets/images/icons/`  
**Purpose:** Centralized storage and documentation for icon assets used across the MedOrbits platform.

—

## 1. Directory Structure

```text
assets/
└── images/
    └── icons/
        ├── README.md
        ├── favicon.ico
        ├── favicon.svg
        ├── icon-16.png
        ├── icon-32.png
        ├── icon-48.png
        ├── icon-72.png
        ├── icon-96.png
        ├── icon-128.png
        ├── icon-144.png
        ├── icon-152.png
        ├── icon-180.png
        ├── icon-192.png
        ├── icon-256.png
        ├── icon-384.png
        ├── icon-512.png
        ├── apple-touch-icon.png
        ├── maskable-icon-192.png
        ├── maskable-icon-512.png
        └── microsoft-tile-150.png
```

This is the recommended asset layout. Add files only when they are actually generated and maintained.

## 2. Asset Naming Convention

| Asset | Recommended filename | Purpose |
|—|—|—|
| Favicon | `favicon.ico` | Browser tab and legacy browser support |
| SVG favicon | `favicon.svg` | Modern scalable browser icon |
| Small icon | `icon-16.png` | 16 × 16 browser icon |
| Standard icon | `icon-32.png` | 32 × 32 browser icon |
| Apple touch icon | `apple-touch-icon.png` | iOS home-screen shortcut |
| PWA icon | `icon-192.png` | Progressive Web App |
| PWA icon | `icon-512.png` | High-resolution PWA icon |
| Maskable icon | `maskable-icon-192.png` | Adaptive PWA icon |
| Maskable icon | `maskable-icon-512.png` | Adaptive high-resolution PWA icon |
| Microsoft tile | `microsoft-tile-150.png` | Microsoft tile integration |

## 3. Design Standards

All official MedOrbits icons should follow these standards:

- Use the approved MedOrbits brand identity.
- Maintain consistent logo proportions and clear space.
- Use transparent backgrounds only when appropriate for the asset format.
- Keep the primary symbol recognizable at small sizes.
- Avoid unnecessary text inside compact icons.
- Use SVG for scalable vector artwork wherever supported.
- Export raster icons at their exact target dimensions.
- Preserve sharp edges and avoid unintended compression artifacts.
- Provide sufficient contrast against light and dark browser interfaces.
- Keep maskable icons within the safe area recommended for adaptive icons.

## 4. Supported Formats

| Format | Usage |
|—|—|
| SVG | Scalable vector icons |
| PNG | Browser, application and PWA icons |
| ICO | Legacy and multi-resolution favicon support |
| WebP | Optional optimized image assets |

Do not replace SVG or PNG master assets with lossy formats when transparency or crisp edges are required.

## 5. HTML Integration

Add the following references inside the document `<head>` when the corresponding files exist.

```html
<link rel=“icon” href=“/assets/images/icons/favicon.ico” sizes=“any”>
<link rel=“icon” href=“/assets/images/icons/favicon.svg” type=“image/svg+xml”>
<link rel=“apple-touch-icon” href=“/assets/images/icons/apple-touch-icon.png”>

<link
  rel=“icon”
  type=“image/png”
  sizes=“32x32”
  href=“/assets/images/icons/icon-32.png”
>

<link
  rel=“icon”
  type=“image/png”
  sizes=“192x192”
  href=“/assets/images/icons/icon-192.png”
>
```

Avoid referencing files that have not yet been generated.

## 6. PWA Integration

Example entries for the web app manifest:

```json
{
  “icons”: [
    {
      “src”: “/assets/images/icons/icon-192.png”,
      “sizes”: “192x192”,
      “type”: “image/png”
    },
    {
      “src”: “/assets/images/icons/icon-512.png”,
      “sizes”: “512x512”,
      “type”: “image/png”
    },
    {
      “src”: “/assets/images/icons/maskable-icon-192.png”,
      “sizes”: “192x192”,
      “type”: “image/png”,
      “purpose”: “maskable”
    },
    {
      “src”: “/assets/images/icons/maskable-icon-512.png”,
      “sizes”: “512x512”,
      “type”: “image/png”,
      “purpose”: “maskable”
    }
  ]
}
```

## 7. Asset Optimization

Before committing icons:

1. Validate image dimensions.
2. Validate SVG markup.
3. Remove unnecessary metadata.
4. Optimize SVG and PNG assets without changing their appearance.
5. Verify transparency where required.
6. Check that all referenced assets exist.
7. Test icons on desktop and mobile layouts.
8. Verify PWA installation and home-screen appearance.

## 8. Accessibility

- Provide meaningful alternative text when an icon communicates information.
- Use empty alternative text for decorative images.
- Do not rely on color alone to communicate meaning.
- Maintain adequate contrast.
- Provide accessible labels for icon-only interactive controls.

## 9. Asset Management Rules

- Keep filenames lowercase and use hyphens.
- Do not commit duplicate versions of the same icon.
- Do not use temporary design exports in production.
- Do not embed credentials, tracking information or personal data in assets.
- Keep original editable logo artwork in the designated brand-assets directory.
- Update this README whenever the icon inventory or naming convention changes.

## 10. Validation Checklist

- [ ] Favicon files are present.
- [ ] SVG icons are valid.
- [ ] PNG dimensions match their filenames.
- [ ] Apple touch icon is available.
- [ ] PWA icons are available.
- [ ] Maskable icons respect safe-area requirements.
- [ ] HTML references point to existing files.
- [ ] Manifest references point to existing files.
- [ ] Icons display correctly in light and dark interfaces.
- [ ] No duplicate or obsolete assets remain.

—

**Ownership:** MedOrbits Engineering  
**Category:** Frontend Assets  
**Directory:** `assets/images/icons/`  
**Maintenance:** Update this document whenever production icon assets change.
