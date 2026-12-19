MedOrbits — Fonts Directory

Directory: /assets/fonts/fonts/
Project: MedOrbits
Purpose: Manage locally hosted font files and their associated licensing documentation.
Version: 1.0.0
Last Updated: 2026-10-24

⸻

1. Purpose

The /assets/fonts/fonts/ directory contains font assets used by the MedOrbits website.

This directory currently identifies two font families:

* DM Sans — Body text, navigation, forms, buttons and interface content.
* Playfair Display — Headings, page titles and selected editorial elements.

This README documents the font inventory, intended usage, CSS integration, licensing requirements and maintenance procedures.

Important: The font inventory is based on the supplied directory listing. Font provenance and licence terms must be verified separately.

2. Directory Structure

2.1 Existing Font Structure

assets/
└── fonts/
    └── fonts/
        ├── README.md
        ├── DMSans-Bold.ttf
        ├── DMSans-Medium.ttf
        ├── DMSans-Regular.ttf
        ├── DMSans-SemiBold.ttf
        ├── PlayfairDisplay-Bold.ttf
        ├── PlayfairDisplay-Medium.ttf
        └── PlayfairDisplay-SemiBold.ttf

2.2 Licensing Documentation

The recommended licensing directory is:

assets/
└── fonts/
    └── fonts/
        └── FONT-LICENCES/
            ├── README.md
            ├── FONT-LICENSE.md
            ├── DM-SANS-LICENSE.txt
            └── PLAYFAIR-DISPLAY-LICENSE.txt

Keep existing font filenames unchanged unless a deliberate migration is required.

Do not add example font files or rename existing files solely to match a generic naming convention.

3. Existing Font Inventory

Font file	Family	Weight	CSS weight
DMSans-Regular.ttf	DM Sans	Regular	400
DMSans-Medium.ttf	DM Sans	Medium	500
DMSans-SemiBold.ttf	DM Sans	Semibold	600
DMSans-Bold.ttf	DM Sans	Bold	700
PlayfairDisplay-Medium.ttf	Playfair Display	Medium	500
PlayfairDisplay-SemiBold.ttf	Playfair Display	Semibold	600
PlayfairDisplay-Bold.ttf	Playfair Display	Bold	700

Weight assignments follow the filenames. Verify font metadata if exact weight information is required.

No separate italic font files are identified in the supplied directory listing.

4. Font Usage

4.1 DM Sans

Use DM Sans for:

* Body paragraphs and educational articles.
* Navigation and menus.
* Buttons and form controls.
* Tables and application forms.
* Course descriptions and admission guidance.
* Healthcare and career information.
* Dashboard labels and interface messages.

4.2 Playfair Display

Use Playfair Display selectively for:

* Main page headings.
* Prominent section titles.
* Editorial headings.
* Selected promotional headings.
* Brand-aligned display text.

Avoid using Playfair Display for dense tables, small form labels or lengthy instructional content where readability is more important than decorative styling.

5. CSS Integration

The following example references the existing filenames.

/* ==========================================================
   MEDORBITS GLOBAL FONT REGISTRATION
   Directory: /assets/fonts/fonts/
   ========================================================== */
/* DM Sans — Regular */
@font-face {
  font-family: “DM Sans”;
  src: url(“/assets/fonts/fonts/DMSans-Regular.ttf”) format(“truetype”);
  font-style: normal;
  font-weight: 400;
  font-display: swap;
}
/* DM Sans — Medium */
@font-face {
  font-family: “DM Sans”;
  src: url(“/assets/fonts/fonts/DMSans-Medium.ttf”) format(“truetype”);
  font-style: normal;
  font-weight: 500;
  font-display: swap;
}
/* DM Sans — Semibold */
@font-face {
  font-family: “DM Sans”;
  src: url(“/assets/fonts/fonts/DMSans-SemiBold.ttf”) format(“truetype”);
  font-style: normal;
  font-weight: 600;
  font-display: swap;
}
/* DM Sans — Bold */
@font-face {
  font-family: “DM Sans”;
  src: url(“/assets/fonts/fonts/DMSans-Bold.ttf”) format(“truetype”);
  font-style: normal;
  font-weight: 700;
  font-display: swap;
}
/* Playfair Display — Medium */
@font-face {
  font-family: “Playfair Display”;
  src: url(“/assets/fonts/fonts/PlayfairDisplay-Medium.ttf”) format(“truetype”);
  font-style: normal;
  font-weight: 500;
  font-display: swap;
}
/* Playfair Display — Semibold */
@font-face {
  font-family: “Playfair Display”;
  src: url(“/assets/fonts/fonts/PlayfairDisplay-SemiBold.ttf”) format(“truetype”);
  font-style: normal;
  font-weight: 600;
  font-display: swap;
}
/* Playfair Display — Bold */
@font-face {
  font-family: “Playfair Display”;
  src: url(“/assets/fonts/fonts/PlayfairDisplay-Bold.ttf”) format(“truetype”);
  font-style: normal;
  font-weight: 700;
  font-display: swap;
}
/* ==========================================================
   GLOBAL TYPOGRAPHY TOKENS
   ========================================================== */
:root {
  —font-body: “DM Sans”, Arial, sans-serif;
  —font-heading: “Playfair Display”, Georgia, serif;
  —font-weight-regular: 400;
  —font-weight-medium: 500;
  —font-weight-semibold: 600;
  —font-weight-bold: 700;
  —line-height-body: 1.65;
  —line-height-heading: 1.2;
}
/* ==========================================================
   BASE TYPOGRAPHY
   ========================================================== */
html {
  font-family: var(—font-body);
  font-weight: var(—font-weight-regular);
  line-height: var(—line-height-body);
}
body {
  font-family: var(—font-body);
  font-weight: var(—font-weight-regular);
  line-height: var(—line-height-body);
}
h1,
h2,
h3,
h4,
h5,
h6 {
  font-family: var(—font-heading);
  line-height: var(—line-height-heading);
}
button,
input,
select,
textarea {
  font-family: var(—font-body);
}
/* Avoid synthetic bold and italic styles being mistaken
   for separately supplied font files. */

Path requirement: These URLs assume the deployed website serves assets from the domain root and the files are available under /assets/fonts/fonts/. Adjust the paths if the deployment uses a different structure.

6. Font Licensing and Attribution

Every font must be used according to its applicable licence.

Before deploying or redistributing a font, verify:

1. Original font family and creator.
2. Official source or authorized distribution provider.
3. Applicable licence and copyright notice.
4. Commercial website use permissions.
5. Self-hosting and web embedding permissions.
6. Public repository redistribution permissions.
7. Modification, conversion and subsetting permissions.
8. Attribution and notice requirements.

Do not assume that a font is unrestricted merely because it is available for free download.

Retain original licence files and copyright notices where required.

6.1 Licensing Status

The supplied directory listing identifies the filenames but does not independently establish their licensing status.

Both DM Sans and Playfair Display require source and licence verification before production approval.

Refer to:

/assets/fonts/fonts/FONT-LICENCES/FONT-LICENSE.md

7. Licensing Documentation

The licensing directory should contain:

File	Responsibility
FONT-LICENCES/README.md	Licensing directory documentation
FONT-LICENCES/FONT-LICENSE.md	Central licensing register
FONT-LICENCES/DM-SANS-LICENSE.txt	Original DM Sans licence, if obtained
FONT-LICENCES/PLAYFAIR-DISPLAY-LICENSE.txt	Original Playfair Display licence, if obtained

The central register should identify:

* Font family.
* Source or provider.
* Font version, where available.
* Licence name and version.
* Original licence document location.
* Permitted use and redistribution conditions.
* Required attribution.
* Verification date.
* Applicable restrictions.

Do not invent licence details. Record only information supported by the actual licence documentation.

8. Performance and Maintenance

* Load only the font weights used by the website.
* Use font-display: swap to keep text visible while fonts load.
* Avoid duplicate font declarations across stylesheets.
* Keep font paths consistent across pages.
* Consider WOFF2 conversion only after checking the licence and testing converted files.
* Retain original TTF files until all dependencies have been checked.
* Configure appropriate browser caching for static font assets.
* Test font loading on mobile and desktop devices.
* Provide suitable fallback fonts.
* Verify that translated text renders correctly.

Do not preload every font file. Preload only a confirmed critical font required for initial page rendering.

9. Accessibility and Language Support

* Maintain readable text sizes and sufficient colour contrast.
* Use DM Sans for long-form body content and interface text.
* Preserve a clear heading hierarchy.
* Ensure forms, buttons, navigation and validation messages remain readable.
* Provide fallback fonts if a custom font fails to load.
* Test the characters and writing systems required by the website.
* Verify support for Hindi, Bengali, Nepali and other required languages before relying on these font files for multilingual content.
* Add appropriately licensed fonts when additional glyph coverage is required.

Do not assume that the current font files contain every character required by all supported languages.

10. Troubleshooting

10.1 Font Does Not Load

Check the file path, filename capitalization, CSS declaration, server response and browser network errors.

10.2 Incorrect Font Weight Appears

Confirm that the correct font file is registered with the intended font-weight.

10.3 Text Uses a Fallback Font

Inspect computed CSS, font loading status and browser console errors.

10.4 Font Works Locally but Fails After Deployment

Check static asset routing, case-sensitive filenames, build output, caching and deployed file paths.

10.5 Font Licence Is Missing or Unclear

Verify the original source and applicable licence before production use or redistribution.

11. Maintenance Checklist

Before merging or deploying changes:

* [ ]	All referenced font files exist.
* [ ]	Existing filenames are preserved or all dependencies are updated.
* [ ]	CSS paths match the actual directory structure.
* [ ]	Font families, weights and styles are declared correctly.
* [ ]	Both font families have verified licensing documentation.
* [ ]	Required copyright notices and licence files are retained.
* [ ]	No unauthorized font files are included.
* [ ]	Font loading works in the deployed website.
* [ ]	Fallback fonts are configured.
* [ ]	Mobile and desktop typography have been tested.
* [ ]	Required language coverage has been checked.
* [ ]	Conversion or optimization complies with the applicable licence.

12. Related Documentation

Documentation	Location
Font inventory and integration	/assets/fonts/fonts/README.md
Licensing directory guide	/assets/fonts/fonts/FONT-LICENCES/README.md
Central licensing register	/assets/fonts/fonts/FONT-LICENCES/FONT-LICENSE.md
DM Sans licence	/assets/fonts/fonts/FONT-LICENCES/DM-SANS-LICENSE.txt
Playfair Display licence	/assets/fonts/fonts/FONT-LICENCES/PLAYFAIR-DISPLAY-LICENSE.txt

13. Change Log

Version 1.0.0 — 2026-10-24

* Created the fonts directory documentation.
* Documented the existing DM Sans and Playfair Display inventory.
* Established font usage and CSS integration guidance.
* Added licensing and attribution requirements.
* Added performance and accessibility guidance.
* Added troubleshooting and maintenance procedures.

14. Final Standard

The /assets/fonts/fonts/ directory must contain only authorized, correctly referenced, documented and actively used font assets.

Core principle: Maintain the existing DM Sans and Playfair Display files, verify their licensing, and keep all website font declarations consistent with the actual files in the repository.

Verification note: This README documents the font files identified in the supplied directory listing. It does not independently verify their contents, origin or licensing status.