# MEDORBITS
# INTERNATIONALIZATION & LOCALIZATION STANDARD

**Document ID:** MO-STD-I18N-001  
**Version:** 2.0.0  
**Status:** Proposed Application Standard  
**Directory:** `/locales/`  
**Default Locale:** `en`  
**Fallback Locale:** `en`  
**Encoding:** UTF-8  
**Translation Format:** JSON  
**Character Standard:** Unicode  
**Recommended Runtime:** Node.js 22+ / Modern Browsers

—

## 1. Purpose and Scope

The MedOrbits localization system provides a centralized, consistent and extensible multilingual infrastructure for the entire MedOrbits platform.

It must support:

- Public website and landing pages.
- Student and applicant dashboards.
- Medical education and course catalogues.
- College and university directories.
- NEET UG and other entrance examinations.
- MBBS, BDS, BAMS, BUMS and allied health programmes.
- Admission, counselling and registration workflows.
- Application and document management.
- Fee structures and scholarship information.
- Career guidance, recruitment and employment services.
- Authentication and account management.
- Notifications, email templates and system messages.
- Accessibility labels and assistive technology.
- Search, filtering, sorting and pagination.
- Progressive Web App and future mobile applications.
- Administrative interfaces and internal operational tools.

**Core principle:** Translation must never change application logic, regulatory meaning, eligibility criteria, financial values or the underlying identity of an academic qualification.

—

## 2. Architectural Principles

The localization architecture follows these principles:

1. English is the authoritative fallback language.
2. Every production-enabled locale must have a valid translation file.
3. English defines the canonical translation-key structure.
4. All locale files must follow the same schema.
5. Translation values may differ; property names must not.
6. Missing translations must resolve through the English fallback.
7. Locale loading must be on-demand.
8. User-selected language preferences must persist.
9. Browser-language detection must respect explicit user preferences.
10. Right-to-left languages must be supported natively.
11. Translation content must never be treated as executable code.
12. All locale files must be validated automatically.
13. Incomplete translations must never be advertised as production-ready.
14. Localization must work independently of the website’s presentation framework.

The architecture must remain suitable for web, API, PWA, Android and iOS integrations.

—

## 3. Directory Architecture

### 3.1 Canonical directory

```text
/locales/
├── README.md
├── index.json
├── schema.json
├── en.json
├── hi.json
├── bn.json
├── as.json
├── ne.json
├── mr.json
├── gu.json
├── pa.json
├── ur.json
├── or.json
├── ps.json
├── fa.json
├── fr.json
├── de.json
├── es.json
├── zh.json
├── ar.json
├── ru.json
├── ka.json
├── kk.json
├── uz.json
├── ky.json
└── id.json
```

This is the supported-language target, not a declaration that every file already exists.

Only existing, validated translation files may be advertised as available.

### 3.2 File responsibilities

| File | Responsibility |
|—|—|
| `README.md` | Localization governance and contributor documentation |
| `index.json` | Locale registry and availability |
| `schema.json` | Canonical translation structure |
| `en.json` | Authoritative English dictionary |
| Other locale JSON files | Language-specific translations |

—

## 4. Supported Language Registry

The following languages form the planned language catalogue.

| Code | Language | Native name | Direction |
|—|—|—|—|
| `en` | English | English | LTR |
| `hi` | Hindi | हिन्दी | LTR |
| `bn` | Bengali | বাংলা | LTR |
| `as` | Assamese | অসমীয়া | LTR |
| `ne` | Nepali | नेपाली | LTR |
| `mr` | Marathi | मराठी | LTR |
| `gu` | Gujarati | ગુજરાતી | LTR |
| `pa` | Punjabi | ਪੰਜਾਬੀ | LTR |
| `ur` | Urdu | اردو | RTL |
| `or` | Odia | ଓଡ଼ିଆ | LTR |
| `ps` | Pashto | پښتو | RTL |
| `fa` | Persian | فارسی | RTL |
| `fr` | French | Français | LTR |
| `de` | German | Deutsch | LTR |
| `es` | Spanish | Español | LTR |
| `zh` | Chinese | 中文 | LTR |
| `ar` | Arabic | العربية | RTL |
| `ru` | Russian | Русский | LTR |
| `ka` | Georgian | ქართული | LTR |
| `kk` | Kazakh | Қазақша | LTR |
| `uz` | Uzbek | O‘zbekcha | LTR |
| `ky` | Kyrgyz | Кыргызча | LTR |
| `id` | Indonesian | Bahasa Indonesia | LTR |

### 4.1 Language-code policy

- Use ISO 639-1 language codes where available.
- Use `id` for Indonesian.
- Never use `i18.json` as an Indonesian translation filename.
- Use lowercase filenames.
- Keep language identifiers separate from native display names.
- Do not translate locale codes.
- Do not infer production readiness from the existence of a registry entry.

### 4.2 Regional variants

Where regional differences become necessary, use BCP 47 language tags.

Examples:

- `en-IN`: Indian English.
- `en-GB`: British English.
- `pt-BR`: Brazilian Portuguese.
- `zh-Hans`: Simplified Chinese.
- `zh-Hant`: Traditional Chinese.
- `pa-IN`: Punjabi using Gurmukhi.
- `pa-PK`: Punjabi using Shahmukhi.

Regional variants must be added only when their content, script and formatting requirements are explicitly supported.

—

## 5. Locale Registry Specification

`/locales/index.json` is the authoritative locale registry.

It must contain:

- Registry version.
- Default locale.
- Fallback locale.
- Supported locale metadata.
- Translation file paths.
- Native language names.
- Text direction.
- Availability status.
- Translation completeness information.
- Loading and persistence settings.
- Browser-language detection policy.

### 5.1 Availability states

| Status | Meaning |
|—|—|
| `available` | Validated and approved for production |
| `in_progress` | Translation is being developed |
| `review` | Awaiting linguistic or technical review |
| `disabled` | Temporarily unavailable |
| `planned` | Not yet implemented |

Only `available` locales may be exposed as selectable production languages.

### 5.2 Registry integrity

A locale marked `available` must satisfy all of the following:

1. Its translation file exists.
2. Its JSON syntax is valid.
3. Its root metadata matches the registry.
4. Its translation keys match the English schema.
5. Its required placeholders are preserved.
6. Its direction is valid.
7. Its translation review is approved.

A missing or invalid file must not silently become a production locale.

—

## 6. Canonical Translation Structure

`/locales/en.json` is the authoritative dictionary.

Every translation file must follow its exact nested key structure.

### 6.1 Required root structure

```json
{
  “locale”: “en”,
  “language”: “English”,
  “nativeName”: “English”,
  “direction”: “ltr”,
  “metadata”: {},
  “common”: {},
  “navigation”: {},
  “home”: {},
  “about”: {},
  “courses”: {},
  “colleges”: {},
  “universities”: {},
  “admissions”: {},
  “exams”: {},
  “scholarships”: {},
  “hostels”: {},
  “fees”: {},
  “documents”: {},
  “careers”: {},
  “jobs”: {},
  “services”: {},
  “forms”: {},
  “auth”: {},
  “contact”: {},
  “support”: {},
  “news”: {},
  “notifications”: {},
  “footer”: {},
  “validation”: {},
  “messages”: {},
  “accessibility”: {},
  “seo”: {},
  “dateTime”: {}
}
```

This is the minimum root structure. The full English dictionary must define the complete production key hierarchy.

### 6.2 Key organization requirements

Use descriptive, predictable and hierarchical keys.

Examples:

```text
navigation.studentZone
navigation.collegeDirectory
courses.mbbs.title
admissions.importantDates
admissions.eligibility
fees.totalAmount
careers.jobAssistance
forms.studentRegistration
validation.required
accessibility.closeDialog
```

Avoid:

- Ambiguous keys.
- Duplicate meanings.
- Unexplained abbreviations.
- Presentation-specific identifiers.
- Keys based on the translated English sentence.
- Repeated keys with conflicting meanings.

Translation keys must describe the meaning or purpose of the content, not its current visual placement.

—

## 7. Translation Content Standards

### 7.1 Language quality

Translations must be:

- Grammatically correct.
- Natural and culturally appropriate.
- Consistent with education-sector terminology.
- Understandable to the intended audience.
- Suitable for formal admissions and professional communication.
- Reviewed before production approval.

### 7.2 Medical education terminology

Preserve established academic abbreviations and examination names.

Examples:

- MBBS
- BDS
- BAMS
- BUMS
- NEET UG
- NEET PG
- FMGE
- NMC
- MCC
- AIQ
- State Quota

Translate explanatory descriptions without changing official abbreviations.

### 7.3 Regulatory accuracy

Never modify or reinterpret:

- Eligibility requirements.
- Admission rules.
- Counselling procedures.
- Reservation terminology.
- Qualification names.
- Academic duration.
- Fee amounts.
- Official deadlines.
- Government authority names.

Official regulatory content must be reviewed against its authoritative source before publication.

### 7.4 Formatting

Preserve:

- URLs.
- API endpoints.
- File paths.
- Email addresses.
- Course identifiers.
- Currency values.
- Dynamic placeholders.
- Technical identifiers.

Do not hardcode locale-specific dates, currency symbols or number formatting into shared application logic.

—

## 8. Dynamic Placeholders and Message Formatting

Translation strings must support dynamic application values.

Example:

```json
{
  “welcome”: “Welcome, {name}”,
  “applicationNumber”: “Application number: {number}”,
  “yearLabel”: “Academic year {year}”,
  “range”: “Between {min} and {max}”,
  “resultCount”: “{count} results found”
}
```

### 8.1 Placeholder rules

- Preserve every placeholder name.
- Do not rename placeholders between languages.
- Do not remove placeholders during translation.
- Do not introduce unsupported placeholders.
- Validate placeholder consistency automatically.

### 8.2 Pluralization

Do not implement pluralization using simple English-only conditionals.

Use ICU MessageFormat or an equivalent standards-based message formatter.

Example:

```text
{count, plural,
  =0 {No applications found}
  one {# application found}
  other {# applications found}
}
```

Plural categories must follow the target language’s locale rules.

### 8.3 Interpolation security

- Treat interpolated values as untrusted data.
- Escape output according to its rendering context.
- Never evaluate translation strings as JavaScript.
- Never inject interpolated content through unrestricted `innerHTML`.

—

## 9. Date, Time, Number and Currency Localization

Use the JavaScript Internationalization API (`Intl`) wherever possible.

Recommended interfaces:

- `Intl.DateTimeFormat`
- `Intl.NumberFormat`
- `Intl.RelativeTimeFormat`
- `Intl.PluralRules`
- `Intl.Collator`
- `Intl.ListFormat`

Examples:

```javascript
new Intl.DateTimeFormat(localeCode, {
  dateStyle: “medium”
});

new Intl.NumberFormat(localeCode, {
  style: “currency”,
  currency: “INR”
});
```

### Requirements

- Preserve underlying numerical values.
- Do not use formatted strings as database values.
- Keep currency codes explicit.
- Support Indian numbering conventions where appropriate.
- Support regional date and time formats.
- Respect the user’s configured timezone.
- Do not assume that all languages use the same plural rules.

Localization must never alter the underlying financial amount or application data.

—

## 10. Right-to-Left Language Support

The following default locales require RTL presentation:

- Arabic (`ar`)
- Persian (`fa`)
- Urdu (`ur`)
- Pashto (`ps`)

### 10.1 Document configuration

```javascript
document.documentElement.lang = locale.locale;
document.documentElement.dir = locale.direction;
```

### 10.2 CSS requirements

Prefer logical CSS properties.

```css
.component {
  margin-inline-start: 1rem;
  padding-inline-end: 1rem;
  border-inline-start: 1px solid currentColor;
  text-align: start;
}
```

Avoid hardcoded left/right positioning unless the design genuinely requires physical positioning.

### 10.3 RTL requirements

Test:

- Main navigation.
- Dropdown menus.
- Form layouts.
- Breadcrumbs.
- Search controls.
- Modal dialogs.
- Tables.
- Pagination.
- Icons and directional arrows.
- Mobile navigation.
- Notifications.
- Date and number displays.

Use `dir=“auto”` or `<bdi>` for mixed-direction user-generated content where appropriate.

Do not reverse all icons or numeric values indiscriminately.

—

## 11. Secure Locale Loading

Locale loading must be registry-controlled.

The loader must:

1. Read the locale registry.
2. Validate the requested language code.
3. Confirm that the locale exists in the registry.
4. Confirm that its status is `available`.
5. Resolve the translation file using the registry’s trusted path.
6. Validate the returned locale metadata.
7. Load the English fallback if necessary.
8. Update document language and direction.
9. Persist the user’s selected locale only after successful loading.
10. Handle network and parsing failures safely.

### 11.1 Security requirements

- Never construct a translation URL directly from unrestricted user input.
- Never load an unregistered locale.
- Never permit arbitrary filesystem paths.
- Never trust a locale file solely because it returned HTTP 200.
- Validate content type and response structure.
- Avoid caching invalid translation responses.
- Prevent repeated fallback loops.
- Do not expose private user information in translation requests.

### 11.2 Loading strategy

Use on-demand loading.

Load English during initial application startup. Load additional approved languages when selected or required.

Do not download all language dictionaries unnecessarily.

—

## 12. Translation Lookup and Fallback

Implement a centralized translation service.

The lookup service must support:

- Nested translation keys.
- English fallback.
- Missing-key detection.
- Safe interpolation.
- Pluralization.
- Formatting.
- Missing-translation diagnostics.
- Optional development warnings.

### 12.1 Required fallback sequence

1. Requested locale translation.
2. English translation.
3. Explicit caller-provided fallback.
4. Translation key as the final diagnostic fallback.

A missing key must not crash the application.

Do not silently conceal translation defects during development.

### 12.2 Lookup security

- Reject invalid or empty keys.
- Reject prototype-sensitive path segments such as `__proto__`, `constructor` and `prototype`.
- Use own-property checks.
- Do not traverse inherited object properties.
- Do not mutate the translation dictionary during lookup.

—

## 13. Language Preference and Detection

The system should support three preference sources:

1. Explicit user selection.
2. Previously saved user preference.
3. Browser language preference.

### 13.1 Preference precedence

The order must be:

1. Authenticated user’s saved account preference, when available.
2. Explicit language selection in the current session.
3. Previously persisted browser preference.
4. Supported browser language.
5. Default English.

An explicit user selection must not be overwritten by automatic browser detection.

### 13.2 Persistence

Recommended storage key:

```text
medorbits_locale
```

For anonymous browser preferences, local storage may be used.

For authenticated accounts, the preference should also be stored in the user’s profile.

Do not store sensitive account data in the localization system.

—

## 14. Accessibility Requirements

Localization must include accessibility content, not only visible page text.

Translate:

- Accessible names.
- ARIA labels.
- Form instructions.
- Error messages.
- Success announcements.
- Loading announcements.
- Modal titles.
- Screen-reader descriptions.
- Navigation labels.
- Empty-state messages.
- Keyboard instructions.

### Requirements

- Preserve semantic HTML.
- Maintain meaningful focus order.
- Support keyboard navigation.
- Ensure translated text remains readable at increased zoom.
- Do not rely on color alone to communicate status.
- Avoid inaccessible text embedded in images.
- Support language and direction changes without breaking focus.

—

## 15. SEO and Search Localization

Localized SEO content must be maintained separately from ordinary interface labels.

Support:

- Localized page titles.
- Meta descriptions.
- Canonical URLs.
- `hreflang` relationships.
- Open Graph metadata.
- Localized structured data where appropriate.
- Language-specific sitemap entries.
- Search-friendly translated headings.

### SEO rules

- Do not advertise an incomplete locale through `hreflang`.
- Do not generate duplicate canonical URLs.
- Use valid BCP 47 language tags.
- Preserve official institution and qualification names where required.
- Do not translate official URLs or identifiers indiscriminately.

Localized SEO content must be based on actual translated page availability.

—

## 16. Translation Validation and Quality Gates

All locale files must pass automated validation.

### 16.1 Mandatory validation

| Check | Requirement |
|—|—|
| JSON syntax | Valid |
| UTF-8 encoding | Valid |
| Root metadata | Correct |
| Locale identifier | Matches filename |
| Registry consistency | Valid |
| Required keys | Complete |
| Extra keys | Rejected unless schema-approved |
| Placeholder consistency | Exact |
| Direction | Correct |
| Translation file existence | Verified |
| Availability status | Approved |
| Empty required values | Rejected |
| Duplicate JSON keys | Rejected |

### 16.2 Translation completeness

A file is not complete merely because its JSON parses.

A production-ready translation must have:

- Complete key coverage.
- Correct placeholder coverage.
- Approved terminology.
- Linguistic review.
- RTL verification when applicable.
- Functional language-switching tests.

### 16.3 Suggested repository commands

```bash
npm run locales:validate
npm run locales:check
npm run locales:coverage
npm run validate
npm test
```

These commands must be registered in the actual root `package.json` only after their scripts are implemented.

### 16.4 CI requirements

The localization validation workflow must:

1. Detect modified locale files.
2. Validate JSON syntax.
3. Validate the canonical schema.
4. Compare translation keys against English.
5. Compare dynamic placeholders.
6. Validate locale metadata.
7. Validate registry availability.
8. Detect missing translation files.
9. Produce a machine-readable report.
10. Fail the build when production locale requirements are violated.

A failed translation check must not be bypassed by silently marking a locale available.

—

## 17. Caching and Performance

Use version-aware caching for public translation files.

Requirements:

- Cache immutable, versioned assets where possible.
- Use suitable HTTP cache headers.
- Revalidate mutable registry metadata.
- Refresh changed locale files through the service worker.
- Avoid caching private user data.
- Avoid unnecessary requests during language switching.
- Prevent duplicate concurrent loads of the same locale.
- Keep English fallback available offline.
- Support graceful fallback during network failures.

The service worker must not indefinitely serve outdated translation dictionaries after a deployment.

—

## 18. Security Standards

Translation files are data, not executable code.

### Prohibited practices

- Executing translation content.
- Evaluating translated JavaScript.
- Unrestricted `innerHTML` insertion.
- Loading arbitrary locale URLs.
- Allowing user-controlled filesystem paths.
- Storing credentials or API secrets.
- Including private applicant information.
- Exposing internal configuration through translations.

### Required controls

- Strict registry validation.
- JSON parsing and schema validation.
- Safe nested-key lookup.
- Context-aware output escaping.
- Trusted locale file paths.
- Content Security Policy.
- Automated repository secret scanning.

—

## 19. Translation Governance

Every production translation should have an identifiable review status.

### 19.1 Recommended metadata

- Translation version.
- Source dictionary version.
- Last updated timestamp.
- Reviewer status.
- Translation completeness.
- Terminology review status.
- Approval status.

### 19.2 Contribution workflow

When adding a language:

1. Confirm the correct ISO language code.
2. Determine script and regional variant requirements.
3. Add the locale metadata to the registry.
4. Create the translation file from the English dictionary.
5. Preserve every existing key.
6. Translate all required values.
7. Preserve placeholders and formatting.
8. Validate syntax and schema.
9. Validate key and placeholder parity.
10. Perform linguistic review.
11. Test desktop and mobile interfaces.
12. Test RTL where applicable.
13. Test browser detection and persistence.
14. Test fallback and offline behavior.
15. Approve the locale before production activation.

### 19.3 Change management

Changing a canonical English key requires:

- Updating the English dictionary.
- Updating all maintained locale files.
- Updating application references.
- Updating localization tests.
- Reviewing affected translated content.

Avoid renaming keys merely to improve wording.

—

## 20. Platform Integration

The localization system must remain independent of the frontend framework.

### Web

Support modern browsers, responsive layouts, browser language detection and accessible language switching.

### API

Use the authenticated user’s locale preference when producing localized application messages where appropriate.

API responses must retain stable machine-readable error codes independently of translated display messages.

### PWA

Cache approved public locale assets and refresh them after deployment.

### Android and iOS

Expose the same canonical locale identifiers and translation semantics to future native applications.

Do not create incompatible translations for different platforms without an approved reason.

—

## 21. Testing Strategy

The localization test suite must include:

### Unit tests

- Nested-key lookup.
- Fallback resolution.
- Placeholder validation.
- Pluralization.
- Invalid locale rejection.
- Missing translation handling.

### Integration tests

- Locale registry loading.
- Translation file loading.
- Language switching.
- User preference persistence.
- Browser-language detection.
- API localization.

### Accessibility tests

- Screen-reader labels.
- Keyboard navigation.
- Language metadata.
- RTL focus behavior.

### Visual tests

- Long translated labels.
- Text expansion.
- Mobile overflow.
- RTL layouts.
- Mixed-script content.
- Form validation messages.

### Offline tests

- English fallback.
- Cached translation retrieval.
- Updated locale asset handling.

—

## 22. Production Readiness Checklist

### Architecture

- [ ] Central locale registry implemented.
- [ ] English dictionary established as canonical.
- [ ] Translation schema implemented.
- [ ] Locale loading service implemented.
- [ ] Missing-key fallback implemented.

### Language support

- [ ] All advertised files exist.
- [ ] Locale metadata validated.
- [ ] Native names displayed correctly.
- [ ] Language direction configured.
- [ ] Regional variants handled correctly.

### Translation integrity

- [ ] No missing required keys.
- [ ] No unauthorized extra keys.
- [ ] Placeholder parity verified.
- [ ] Translation terminology reviewed.
- [ ] Regulatory content verified.

### User experience

- [ ] Language selector implemented.
- [ ] Browser detection implemented.
- [ ] User preference persistence implemented.
- [ ] Mobile language switching tested.
- [ ] RTL layouts tested.

### Security and performance

- [ ] Locale codes validated against registry.
- [ ] Translation content treated as untrusted data.
- [ ] No unrestricted HTML injection.
- [ ] Cache invalidation implemented.
- [ ] PWA offline behavior verified.
- [ ] Locale assets versioned.

### Quality assurance

- [ ] JSON validation automated.
- [ ] Schema validation automated.
- [ ] Placeholder validation automated.
- [ ] CI localization gate enabled.
- [ ] Translation reports generated.
- [ ] Production availability independently verified.

—

## 23. Final Engineering Standard

The `/locales/` directory is the canonical multilingual content layer for MedOrbits.

All website modules, dashboards, APIs, public interfaces, PWA components and future mobile applications must follow the same locale identifiers, translation semantics, formatting rules and fallback behavior.

English remains the authoritative fallback dictionary.

A language may be advertised as production-ready only after its file, schema, placeholders, metadata, translation quality and interface behavior have been verified.

No missing translation, invalid locale, unsupported language code or incomplete translation file may silently be treated as production-ready.

—

**MEDORBITS — LOCALIZATION & INTERNATIONALIZATION STANDARD**

| Field | Value |
|—|—|
| Document | MO-STD-I18N-001 |
| Version | 2.0.0 |
| Directory | `/locales/` |
| Default locale | `en` |
| Fallback locale | `en` |
| Encoding | UTF-8 |
| Format | JSON |
| Governance | Centralized, validated and version-controlled |
