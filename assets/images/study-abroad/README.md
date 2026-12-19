#MedOrbits Study Abroad Images

**Directory**: assets/images/study-abroad/
**Project**: MedOrbits
**Category**: International Education, Student Visas, and Overseas Study Guidance
**Brand Theme**: Royal Burgundy and Champagne Gold
**Documentation Version**: 1.1.0

⸻

1. Purpose

The assets/images/study-abroad/ directory contains visual assets supporting MedOrbits’ international education and overseas study guidance services.

These images provide visual context for students exploring international universities, educational opportunities, visa guidance, and pre-departure preparation.

Images may be used for:

* Study abroad landing pages
* International education service cards
* University discovery and course exploration
* Student visa guidance
* Pre-departure preparation
* International admissions information
* Overseas education counselling
* Study abroad promotional campaigns
* Related educational content and resources

All imagery should accurately represent the associated content and maintain a consistent visual identity across the website.

2. Current Directory Structure

The following inventory reflects the supplied directory screenshot.

assets/images/study-abroad/
├── README.md
├── international-education.jpg
├── pre-departure-guidance.jpg
├── student-visa-guidance.jpg
└── university-abroad.jpg

Current asset catalogue

Filename	Observed size	Intended use
international-education.jpg	14.6 KB	International education overview
pre-departure-guidance.jpg	14.6 KB	Pre-departure preparation and student guidance
student-visa-guidance.jpg	14.6 KB	Student visa information and guidance
university-abroad.jpg	14.7 KB	Overseas university discovery and education

File sizes are approximate and may change after optimization or replacement.

The screenshot confirms the filenames and approximate sizes. It does not independently verify the visual content, dimensions, licensing, or application references.

3. Brand and Visual Direction

All study abroad imagery must complement the established MedOrbits visual identity.

Brand palette

* Royal Burgundy: #6B1838
* Champagne Gold: #C9A66B
* Warm Cream: #F6EDDD

Use existing brand colour tokens, gradients, typography, and component styles.

Visual characteristics should include:

* A professional, credible appearance
* Relevance to international education
* Clear composition and visual hierarchy
* Compatibility with mobile and desktop layouts
* Appropriate negative space for existing text
* Consistency with the premium MedOrbits presentation

If an asset is an abstract branded illustration, do not describe it as a documentary photograph of a real university, student, or destination.

Avoid unauthorized university logos, misleading campus imagery, false partnerships, and visuals that imply guaranteed admissions or visa approvals.

4. Existing Asset Guidelines

international-education.jpg

Use for general international education content, overseas study information, and introductions to global learning opportunities.

pre-departure-guidance.jpg

Use for information about preparation before travelling for education, including relevant checklists, orientation, and practical student guidance.

student-visa-guidance.jpg

Use for student visa information and related guidance. Keep accompanying content accurate and jurisdiction-specific where necessary.

Do not imply guaranteed visa approval or present general guidance as an official immigration decision.

university-abroad.jpg

Use for overseas university discovery, international course exploration, and related educational content.

Do not imply an institutional partnership, accreditation, or verified campus representation unless the claim is confirmed and authorized.

5. Naming Conventions

* Use lowercase filenames.
* Separate words with hyphens.
* Prefer JPG for optimized raster imagery.
* Use SVG for suitable scalable vector illustrations.
* Keep filenames stable after production references are established.
* Avoid unclear suffixes such as final, new, latest, or final-2.
* Check existing assets before creating duplicates.
* Update this README when the approved inventory changes.

Before renaming or removing an asset, inspect its references in HTML, CSS, JavaScript, JSON, and other application configuration.

6. Image Dimensions and Responsive Behaviour

Use the existing component dimensions and layout as the primary reference.

Placement	Suggested aspect ratio	Example dimensions
Service card	4:3	800 × 600 px
Landing-page hero	16:9	1600 × 900 px
Wide promotional banner	2:1	1600 × 800 px
Square thumbnail	1:1	800 × 800 px

These are recommendations, not verified specifications for the current assets.

Images should preserve their intended proportions and retain important visual details after cropping. Use mobile-specific imagery only when responsive cropping cannot preserve the intended composition.

Preserve the existing website layout and responsive breakpoints.

7. Recommended HTML Integration

The following example illustrates how to reference a study abroad image.

<img
  src=“/assets/images/study-abroad/international-education.jpg”
  alt=“”
  width=“800”
  height=“600”
  loading=“lazy”
  decoding=“async”
>

The dimensions are illustrative. Verify the actual image dimensions and intended component before using these values.

Use an empty alt attribute when the image is decorative and surrounding text already communicates the relevant information. Provide concise alternative text when an informative image conveys something not available elsewhere.

Adapt the asset path if the website is deployed under a subdirectory rather than the domain root.

8. Optimization and Loading

Study abroad images should balance visual quality and page performance.

Recommended practices:

* Compress images before publishing.
* Resize images to appropriate display dimensions.
* Prefer JPG for supported raster imagery.
* Remove unnecessary metadata.
* Use responsive image sources where beneficial.
* Specify image dimensions or reserve layout space.
* Lazy-load below-the-fold images where appropriate.
* Avoid unnecessary JavaScript-based image loading.
* Avoid serving oversized originals when smaller files provide sufficient quality.

Do not lazy-load the primary above-the-fold image by default when it is the likely Largest Contentful Paint element.

Assess the actual visual quality and performance of each asset rather than relying on file size alone.

9. Accessibility and Content Accuracy

* Use meaningful alternative text for informative images.
* Use empty alternative text for decorative imagery.
* Maintain sufficient text contrast.
* Keep headings, descriptions, and calls to action as HTML.
* Preserve keyboard navigation and visible focus indicators.
* Avoid relying on image colour alone to communicate meaning.
* Ensure essential study guidance remains available as accessible text.
* Do not use imagery to imply unsupported educational outcomes.

Visa requirements, university admission criteria, qualification recognition, tuition costs, and immigration rules may vary by destination and change over time. Keep these details in appropriate content sources rather than embedding essential information directly into images.

10. Missing Assets and Fallbacks

When a study abroad image is unavailable:

1. Use a verified existing placeholder when appropriate.
2. Preserve the original image container dimensions.
3. Keep the relevant headings, descriptions, and controls visible.
4. Avoid broken-image indicators where practical.
5. Verify that the fallback path resolves correctly.
6. Avoid replacing the entire component when only its image is missing.
7. Preserve the existing website design system.

Do not reference a proposed image or mobile variant in production until the file exists.

11. Copyright, Licensing, and Compliance

Before publishing or replacing study abroad images:

* Verify ownership or permission to use the asset.
* Confirm commercial-use and modification rights.
* Provide attribution when required.
* Obtain appropriate releases for identifiable individuals where necessary.
* Avoid unauthorized university logos and institutional branding.
* Do not imply official partnerships without authorization.
* Do not imply guaranteed admission, scholarships, or visa approval.
* Avoid exposing private student or applicant information.
* Maintain image source and licensing records where appropriate.

12. Quality Assurance Checklist

File integrity

* [ ]	The image exists at the documented path.
* [ ]	The file opens and renders correctly.
* [ ]	The extension matches the actual file format.
* [ ]	Dimensions and compression are appropriate.
* [ ]	Application references point to the correct asset.

Visual quality

* [ ]	The image matches the intended study abroad content.
* [ ]	Royal Burgundy and Champagne Gold styling is preserved.
* [ ]	Cropping retains important visual details.
* [ ]	Desktop and mobile layouts have been tested.
* [ ]	Existing page layouts, opening animation, header, and footer remain unchanged.

Accessibility and performance

* [ ]	Alternative text is appropriate.
* [ ]	Image dimensions are specified or layout space is reserved.
* [ ]	Loading behaviour matches the image’s position.
* [ ]	Avoidable layout shifts are prevented.
* [ ]	Text contrast remains sufficient.

Content and compliance

* [ ]	Usage rights are confirmed.
* [ ]	No unsupported partnerships or outcomes are implied.
* [ ]	Visa and admissions content is represented accurately.
* [ ]	All referenced assets and fallbacks exist.

13. Adding More Study Abroad Images in the Future

This directory is designed to accommodate additional imagery as MedOrbits expands its international education services.

13.1 Addition workflow

1. Save the new image in assets/images/study-abroad/.
2. Choose a descriptive lowercase filename using hyphens.
3. Prefer JPG for optimized raster imagery.
4. Optimize the image for its intended display dimensions.
5. Verify the image’s relevance, quality, and usage rights.
6. Add the filename and intended use to the asset catalogue.
7. Update the relevant application references.
8. Test responsive rendering, accessibility, and loading performance.
9. Update this README when the approved inventory changes.

13.2 Future asset inventory

Use this table to record additional approved images.

Filename	Intended use	Format	Status
example-study-abroad.jpg	Describe the image and its page	JPG	Proposed

Replace the example row with actual filenames when the files are created. Proposed entries do not confirm that files exist.

13.3 Suggested future images

Potential additions include:

* international-admissions.jpg — International application guidance
* overseas-scholarships.jpg — Scholarship information
* international-student-life.jpg — Student life and adaptation
* global-career-opportunities.jpg — International career pathways
* study-abroad-counselling.jpg — Overseas education counselling
* international-documentation.jpg — Application document guidance
* student-accommodation-abroad.jpg — Accommodation guidance
* international-course-selection.jpg — Course discovery and planning

These are suggestions only. Add images when supported by actual page content or service requirements, and check for duplicates before creating new files.

13.4 Final verification checklist

* [ ]	The new image exists at the documented path.
* [ ]	The filename and format are correct.
* [ ]	The image matches the intended page.
* [ ]	The file is appropriately optimized.
* [ ]	Alternative text is suitable.
* [ ]	Responsive rendering has been tested.
* [ ]	Licensing requirements are satisfied.
* [ ]	Application references are correct.
* [ ]	Existing website styling and animations remain unchanged.

14. Maintenance and Version Control

When adding, replacing, or removing study abroad images:

1. Inspect the existing directory and application references.
2. Check whether an equivalent asset already exists.
3. Preserve established filenames unless a migration is required.
4. Optimize replacement images before publishing.
5. Update the asset catalogue and documentation.
6. Test responsive rendering and accessibility.
7. Verify deployed asset paths.
8. Remove obsolete files only after confirming they are no longer referenced.

Routine image maintenance must not alter the opening animation, header, footer, global typography, responsive breakpoints, or overall colour theme.

15. Related Directories

Potentially related locations include:

* assets/images/ — Shared image library.
* assets/images/hero/ — Hero and landing-page imagery.
* assets/images/education/ — Educational imagery.
* assets/images/admissions/ — Admissions imagery.
* assets/images/services/ — Service-specific imagery.
* assets/images/placeholders/ — General fallback imagery.
* assets/icons/ — Interface and category icons.

Verify each directory before referencing it. These locations describe potential relationships and do not confirm that every directory exists.

16. Final Standard

The assets/images/study-abroad/ directory should contain optimized, accessible, appropriately licensed, and visually consistent imagery supporting MedOrbits’ international education services.

Future additions must be documented, linked to verified files, and tested for responsive rendering, accessibility, and content accuracy.

All changes must preserve the existing website architecture, page layouts, opening animation, header, footer, responsive behaviour, and Royal Burgundy and Champagne Gold design system.

End of document.