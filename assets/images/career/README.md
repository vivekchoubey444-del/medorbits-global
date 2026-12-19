##MedOrbits Career Images

**Directory**: assets/images/career/
**Project**: MedOrbits
**Category**: Career Guidance, Employment, and Professional Development Imagery
**Brand Theme**: Royal Burgundy and Champagne Gold
**Documentation Version**: 1.1.0

⸻

1. Purpose

The assets/images/career/ directory contains visual assets supporting MedOrbits career guidance, internship assistance, job-search resources, professional development, and recruitment-related services.

These assets may be used across:

* Career guidance and planning pages
* Internship information and support
* Job-search resources
* Professional development services
* Recruitment and employment support
* Career counselling and skills development
* Career-related articles and landing pages
* Promotional and informational content

Career imagery should communicate the intended service accurately and maintain a consistent, accessible, and professional website experience.

2. Current Directory Structure

The following inventory reflects the supplied directory screenshot.

assets/images/career/
├── README.md
├── career-guidance.jpg
├── internship-guidance.jpg
├── job-search.jpg
├── professional-development.jpg
└── recruitment-services.jpg

Current asset catalogue

Filename	Observed size	Intended use
career-guidance.jpg	17.0 KB	Career planning and guidance
internship-guidance.jpg	17.2 KB	Internship discovery and preparation
job-search.jpg	16.9 KB	Job-search resources and application support
professional-development.jpg	17.1 KB	Professional skills and career growth
recruitment-services.jpg	17.0 KB	Recruitment and employment support

File sizes are approximate and may change after optimization or replacement.

The screenshot confirms the listed filenames and approximate sizes. It does not independently verify image dimensions, visual content, licensing, or application references.

3. Brand and Visual Direction

All career images must complement the established MedOrbits visual identity.

Brand palette

* Royal Burgundy: #6B1838
* Champagne Gold: #C9A66B
* Warm Cream: #F6EDDD

Use existing colour tokens, gradients, typography, and component styles.

Career imagery should be:

* Professional and visually refined
* Relevant to career planning or employment services
* Consistent with the premium MedOrbits presentation
* Suitable for desktop and mobile layouts
* Clear and balanced within its intended component
* Optimized for efficient loading

If an asset is an abstract branded illustration, do not present it as a documentary photograph of a real employee, employer, workplace, or recruitment event.

4. Asset Usage Guidelines

career-guidance.jpg

Use for career planning, career counselling, education-to-employment pathways, and professional direction.

internship-guidance.jpg

Use for internship discovery, internship preparation, and practical career-experience guidance.

job-search.jpg

Use for job-search resources, application preparation, vacancy discovery, and employment guidance.

professional-development.jpg

Use for professional skills, career progression, lifelong learning, and workplace development.

recruitment-services.jpg

Use for recruitment-related information, employer engagement, and employment support services where applicable.

Images must not imply guaranteed internships, job offers, salaries, or recruitment outcomes.

5. Naming Conventions

* Use lowercase filenames.
* Separate words with hyphens.
* Prefer JPG for optimized raster illustrations and content imagery.
* Use SVG for suitable scalable vector artwork.
* Keep filenames stable after production references are established.
* Avoid unclear suffixes such as final, new, latest, or final-2.
* Check for existing assets before creating duplicates.
* Update this README when the approved inventory changes.

Before renaming or removing files, inspect references in HTML, CSS, JavaScript, JSON, and other application configuration.

6. Image Dimensions and Responsive Behaviour

Use existing component dimensions as the primary reference.

Placement	Suggested aspect ratio	Example dimensions
Career service card	4:3	800 × 600 px
Career landing-page hero	16:9	1600 × 900 px
Job-search content thumbnail	16:9	1200 × 675 px
Square career illustration	1:1	800 × 800 px
Promotional banner	2:1	1600 × 800 px

These are recommendations, not verified specifications for the current files.

Images should preserve their proportions, avoid distortion, and keep important visual elements visible after cropping.

Do not change the existing page layout or responsive breakpoints simply to accommodate an image.

7. Recommended HTML Integration

<img
  src=“/assets/images/career/career-guidance.jpg”
  alt=“”
  width=“800”
  height=“600”
  loading=“lazy”
  decoding=“async”
>

This example assumes the image exists and its dimensions match the specified values. Verify both before using the markup.

Use alt=“” for decorative imagery when the surrounding content communicates the relevant information. Provide concise alternative text for informative images.

Adapt the asset path if the application is deployed under a subdirectory rather than the domain root.

8. Optimization and Loading

Recommended practices:

* Compress images before publishing.
* Resize images to appropriate display dimensions.
* Prefer JPG for supported raster imagery.
* Remove unnecessary metadata.
* Use responsive image sources where beneficial.
* Specify image dimensions or reserve layout space.
* Lazy-load below-the-fold images where appropriate.
* Avoid unnecessary JavaScript-based image loading.

Do not lazy-load the primary above-the-fold image by default when it is the likely Largest Contentful Paint element.

File size alone does not establish visual quality, correct dimensions, or production suitability.

9. Accessibility and Content Accuracy

* Use meaningful alternative text for informative images.
* Use empty alternative text for decorative images.
* Maintain sufficient text contrast.
* Keep headings, descriptions, and calls to action as HTML.
* Preserve keyboard navigation and visible focus indicators.
* Avoid relying on colour alone to communicate meaning.
* Ensure essential career information remains available as text.
* Do not use imagery to imply guaranteed employment or professional outcomes.

Descriptions of recruitment, internship, and job-search services must match the services MedOrbits actually provides.

10. Missing Assets and Fallbacks

When a career image is unavailable:

* Use a verified existing fallback from the project’s placeholder library, if appropriate.
* Preserve the image container dimensions.
* Keep the service title, description, and actions visible.
* Avoid broken-image indicators where practical.
* Verify the fallback path before using it.
* Do not replace an entire service card when only its image is missing.
* Preserve the established website design system.

A missing image should not prevent users from accessing the associated career information.

11. Copyright and Licensing

Before publishing or replacing an image:

* Verify ownership or permission to use the asset.
* Confirm commercial-use and modification rights.
* Provide attribution when required.
* Obtain appropriate releases for identifiable individuals where necessary.
* Avoid unauthorized third-party logos.
* Do not fabricate employee profiles, employer partnerships, testimonials, or job placements.
* Maintain source and licensing records where appropriate.

12. Quality Assurance Checklist

File integrity

* [ ]	The image exists at the documented path.
* [ ]	The file opens and renders correctly.
* [ ]	The extension matches the actual format.
* [ ]	Dimensions and compression are appropriate.
* [ ]	Application references point to the correct asset.

Visual quality

* [ ]	The image matches its intended career service.
* [ ]	Royal Burgundy and Champagne Gold styling is preserved.
* [ ]	Cropping retains important visual elements.
* [ ]	Desktop and mobile layouts have been tested.
* [ ]	Existing layout, opening animation, header, and footer remain unchanged.

Accessibility and performance

* [ ]	Alternative text is appropriate.
* [ ]	Image dimensions are specified or layout space is reserved.
* [ ]	Loading behaviour matches the image’s position.
* [ ]	Avoidable layout shifts are prevented.
* [ ]	Text contrast remains sufficient.

Content and compliance

* [ ]	Usage rights are confirmed.
* [ ]	No unsupported employment outcomes are implied.
* [ ]	No unauthorized branding is present.
* [ ]	All referenced assets and fallbacks exist.

13. Adding More Career Images in the Future

This directory is designed to accommodate additional images as MedOrbits expands its career guidance and employment-related services.

13.1 Addition workflow

1. Save the new image in assets/images/career/.
2. Choose a descriptive lowercase filename using hyphens.
3. Prefer JPG for optimized raster illustrations.
4. Optimize the image for its intended display dimensions.
5. Add the filename and intended use to the asset catalogue.
6. Update the relevant application references.
7. Test responsive rendering, accessibility, and loading performance.
8. Verify licensing and content accuracy.
9. Update this README when the approved inventory changes.

13.2 Future asset inventory

Use this table to record additional images as they are created.

Filename	Intended use	Format	Status
example-career-image.jpg	Describe the career-related content	JPG	Proposed

Replace the example row with actual assets when they are created. Proposed entries do not confirm that files exist.

13.3 Suggested future images

Possible additions include:

* career-planning.jpg — Career planning and goal setting
* career-assessment.jpg — Career assessment resources
* resume-writing.jpg — Resume and CV preparation
* interview-preparation.jpg — Interview preparation
* professional-skills.jpg — Workplace and professional skills
* technical-skills.jpg — Technical learning and skill development
* soft-skills.jpg — Communication and interpersonal skills
* career-transition.jpg — Career change and transition guidance
* job-application.jpg — Job application preparation

These are suggestions only. Add files when supported by actual page content or service requirements, and check for duplicates before creating them.

13.4 Final verification checklist

* [ ]	The new file exists at the documented path.
* [ ]	The filename and format are correct.
* [ ]	The image matches the intended service.
* [ ]	The file is optimized.
* [ ]	Alternative text is appropriate.
* [ ]	Responsive rendering has been tested.
* [ ]	Licensing requirements are satisfied.
* [ ]	Application references are correct.
* [ ]	Existing website design and animations remain unchanged.

14. Maintenance and Version Control

When adding, replacing, or removing career images:

1. Inspect the existing directory and application references.
2. Check whether an equivalent asset already exists.
3. Preserve established filenames unless a migration is required.
4. Optimize replacement images before publishing.
5. Update the asset catalogue and documentation.
6. Test responsive rendering and accessibility.
7. Verify production paths.
8. Remove obsolete assets only after confirming they are no longer referenced.

Routine image maintenance must not alter the opening animation, header, footer, global typography, responsive breakpoints, or overall colour theme.

15. Related Directories

Potentially related locations include:

* assets/images/ — Shared image library.
* assets/images/hero/ — Hero and landing-page imagery.
* assets/images/admissions/ — Admissions guidance imagery.
* assets/images/campaigns/ — Promotional campaign assets.
* assets/images/study-abroad/ — International education imagery.
* assets/images/placeholders/ — Fallback images.
* assets/icons/career/ — Career-related icons, if present.

Verify each directory before referencing it. These locations describe potential relationships and do not confirm that every directory exists.

16. Final Standard

The assets/images/career/ directory should contain optimized, accessible, appropriately licensed, and visually consistent imagery supporting MedOrbits career guidance and employment-related content.

Future additions must be documented, linked to verified files, and tested for responsive rendering, accessibility, and content accuracy.

All changes must preserve the existing website architecture, page layouts, opening animation, header, footer, responsive behaviour, and Royal Burgundy and Champagne Gold design system.

End of document.