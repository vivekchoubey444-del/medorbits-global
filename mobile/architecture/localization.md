# MedOrbits Global — Localization and Internationalization Architecture

**Document ID:** MO-MOBILE-ARCH-006  
**Project:** MedOrbits Global  
**Version:** 3.2.2  
**Runtime:** Capacitor 7  
**Platforms:** Android and iOS  
**Architecture:** Internationalization (i18n) and Localization (l10n)  
**Status:** Architecture specification

—

## 1. Purpose

This document defines the localization and internationalization architecture for the MedOrbits Global mobile application.

The objective is to support multiple languages, regional formats, localized educational information and accessible multilingual experiences across Android and iOS.

Localization must cover:

- Application interface text.
- Navigation labels.
- Forms and validation messages.
- Admission information.
- Course and college content.
- Notifications.
- Error messages.
- Dates and times.
- Numbers and currencies.
- Document labels.
- Accessibility descriptions.
- Right-to-left language support.

## 2. Objectives

1. Support multiple Indian and international languages.
2. Provide consistent translations across application modules.
3. Support regional date, number and currency formats.
4. Handle right-to-left scripts.
5. Avoid hardcoded user-facing strings.
6. Support language selection.
7. Maintain translation quality.
8. Provide fallback behavior for missing translations.
9. Preserve user language preferences.
10. Keep official admission information accurate across languages.

## 3. Internationalization Principles

- Internationalization must be built into the application architecture.
- All user-facing text should use translation keys.
- Translation data should be separated from application logic.
- Language selection should not require reinstalling the application.
- Language preferences should persist across sessions.
- Translation fallbacks must be deterministic.
- Dates and numbers should use locale-aware formatting.
- Text layout must support longer translations.
- Right-to-left layouts must be tested independently.
- Official terminology must be reviewed before publication.

## 4. Supported Language Strategy

The initial language catalogue should include the following languages.

| Code | Language | Direction |
|—|—|—|
| en | English | LTR |
| hi | Hindi | LTR |
| bn | Bengali | LTR |
| as | Assamese | LTR |
| ne | Nepali | LTR |
| mr | Marathi | LTR |
| gu | Gujarati | LTR |
| pa | Punjabi | LTR |
| ur | Urdu | RTL |
| or | Odia | LTR |
| ps | Pashto | RTL |
| fa | Persian | RTL |
| fr | French | LTR |
| de | German | LTR |
| es | Spanish | LTR |
| zh | Chinese | LTR |
| ar | Arabic | RTL |
| ru | Russian | LTR |
| ka | Georgian | LTR |
| kk | Kazakh | LTR |
| uz | Uzbek | LTR |
| ky | Kyrgyz | LTR |

Language codes should be reviewed against current ISO language-code conventions. Use BCP 47 locale identifiers when region or script distinctions are required.

Examples:

```text
en-IN
en-US
hi-IN
bn-IN
as-IN
ur-IN
ar-SA
zh-CN
```

The language catalogue defines planned support, not proof that every translation is available.

## 5. Localization Architecture

```text id=“1nwdqj”
┌─────────────────────────────────────────────┐
│             PRESENTATION LAYER              │
│                                             │
│ Translated Labels | Forms | Messages        │
└──────────────────────┬──────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────┐
│              LOCALIZATION CORE              │
│                                             │
│ Translation Resolver | Locale Manager        │
│ Language Selector | Fallback Resolver       │
│ Date | Number | Currency Formatters          │
└──────────────────────┬──────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────┐
│               TRANSLATION DATA               │
│                                             │
│ English | Hindi | Bengali | Assamese         │
│ Nepali | Urdu | French | German | Others     │
└──────────────────────┬──────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────┐
│             APPLICATION SERVICES             │
│                                             │
│ Admissions | Education | Careers | Support   │
└─────────────────────────────────────────────┘
```

## 6. Recommended Directory Structure

```text id=“lq3d3q”
mobile/
└── src/
    ├── localization/
    │   ├── index.js
    │   ├── i18n.js
    │   ├── locale-manager.js
    │   ├── translation-loader.js
    │   ├── fallback-resolver.js
    │   ├── language-registry.js
    │   ├── direction-manager.js
    │   ├── formatters/
    │   │   ├── date.js
    │   │   ├── number.js
    │   │   └── currency.js
    │   └── dictionaries/
    │       ├── en.json
    │       ├── hi.json
    │       ├── bn.json
    │       ├── as.json
    │       ├── ne.json
    │       ├── mr.json
    │       ├── gu.json
    │       ├── pa.json
    │       ├── ur.json
    │       ├── or.json
    │       ├── ps.json
    │       ├── fa.json
    │       ├── fr.json
    │       ├── de.json
    │       ├── es.json
    │       ├── zh.json
    │       ├── ar.json
    │       ├── ru.json
    │       ├── ka.json
    │       ├── kk.json
    │       ├── uz.json
    │       └── ky.json
    │
    └── config/
```

The actual directory structure may be adjusted to match the frontend build system.

## 7. Translation Key Convention

Use stable, descriptive translation keys organized by feature.

Recommended structure:

```json id=“5p4kt8”
{
  “common”: {
    “appName”: “MedOrbits Global”,
    “continue”: “Continue”,
    “cancel”: “Cancel”,
    “save”: “Save”,
    “submit”: “Submit”,
    “loading”: “Loading...”,
    “retry”: “Try again”
  },
  “navigation”: {
    “home”: “Home”,
    “courses”: “Courses”,
    “admissions”: “Admissions”,
    “profile”: “Profile”,
    “support”: “Support”
  },
  “auth”: {
    “login”: “Login”,
    “register”: “Register”,
    “email”: “Email address”,
    “password”: “Password”
  },
  “admissions”: {
    “title”: “Admission guidance”,
    “importantDates”: “Important dates”,
    “eligibility”: “Eligibility”,
    “applicationStatus”: “Application status”
  },
  “documents”: {
    “title”: “Documents”,
    “upload”: “Upload document”,
    “verificationPending”: “Verification pending”
  },
  “errors”: {
    “network”: “Check your internet connection.”,
    “unexpected”: “Something went wrong. Please try again.”
  }
}
```

### Key naming rules

- Use lowercase namespaces.
- Use descriptive names.
- Keep keys stable.
- Avoid numeric keys.
- Avoid embedding language names in keys.
- Avoid reusing a key when its meaning differs.
- Do not use translated text as a key.
- Keep feature-specific keys within their namespace.

## 8. Translation Resolver

The localization service should expose a simple interface.

Example:

```javascript id=“7w2r9k”
export function translate(dictionary, key, fallback = key) {
  if (!dictionary || typeof dictionary !== ‘object’) {
    return fallback;
  }

  const value = key
    .split(‘.’)
    .reduce((current, part) => current?.[part], dictionary);

  return typeof value === ‘string’ ? value : fallback;
}
```

This is a basic resolver example. Production implementation should support interpolation, pluralization, formatting and missing-key diagnostics.

Recommended interface:

```javascript id=“8kl4t8”
t(‘common.save’);
t(‘auth.login’);
t(‘admissions.importantDates’);
```

## 9. Fallback Strategy

Use a deterministic fallback hierarchy.

```text id=“0jrye7”
Selected Locale
      |
      ▼
Regional Locale
      |
      ▼
Base Language
      |
      ▼
English
      |
      ▼
Translation Key / Safe Fallback
```

Example:

```text
Selected: en-IN
Fallback: en
Final fallback: en
```

For languages with regional variants, use the selected regional dictionary first and then the base language.

Do not silently display missing translation keys in production.

## 10. Language Selection

Users should be able to select a language from:

- Initial onboarding.
- Application settings.
- Profile preferences.

Recommended selection options:

- Use device language.
- English.
- Hindi.
- Bengali.
- Assamese.
- Other supported languages.

### Language selection requirements

- Display language names in their native scripts.
- Allow users to change language at any time.
- Persist the preference.
- Update visible content immediately where possible.
- Preserve the current navigation state.
- Avoid requiring application restart unless a native component requires it.

## 11. Locale Detection

Recommended detection order:

1. Explicit user preference.
2. Previously saved locale.
3. Device locale.
4. Application default locale.

Example:

```javascript id=“n4x8ga”
export function resolveLocale({
  userLocale,
  savedLocale,
  deviceLocale,
  fallback = ‘en’
} = {}) {
  const candidate =
    userLocale ||
    savedLocale ||
    deviceLocale ||
    fallback;

  try {
    return Intl.getCanonicalLocales(candidate)[0] || fallback;
  } catch {
    return fallback;
  }
}
```

Do not automatically change a user’s saved language every time the device language changes.

## 12. Date and Time Formatting

Use the JavaScript internationalization API.

Example:

```javascript id=“d5l7ma”
export function formatDate(value, locale = ‘en-IN’, options = {}) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return ‘’;
  }

  return new Intl.DateTimeFormat(locale, {
    day: ‘2-digit’,
    month: ‘short’,
    year: ‘numeric’,
    ...options
  }).format(date);
}
```

Requirements:

- Store timestamps in a consistent machine-readable format.
- Prefer ISO 8601 for API timestamps.
- Format dates at presentation time.
- Distinguish dates from timestamps.
- Apply explicit timezone rules where necessary.
- Avoid parsing ambiguous date strings.

Admission deadlines must preserve the official timezone and deadline semantics. Locale formatting must not change the actual deadline.

## 13. Number Formatting

Use `Intl.NumberFormat`.

Example:

```javascript id=“8m8s12”
export function formatNumber(value, locale = ‘en-IN’) {
  const number = Number(value);

  if (!Number.isFinite(number)) {
    return ‘’;
  }

  return new Intl.NumberFormat(locale).format(number);
}
```

Indian number grouping should be used for Indian regional locales where appropriate.

## 14. Currency Formatting

Example:

```javascript id=“z1pkc4”
export function formatCurrency(
  value,
  currency = ‘INR’,
  locale = ‘en-IN’
) {
  const amount = Number(value);

  if (!Number.isFinite(amount)) {
    return ‘’;
  }

  return new Intl.NumberFormat(locale, {
    style: ‘currency’,
    currency
  }).format(amount);
}
```

Requirements:

- Store numeric amounts separately from display strings.
- Store currency codes using ISO 4217.
- Do not assume all amounts are INR.
- Do not use localized currency strings in calculations.
- Display fee periods and applicable academic sessions clearly.

## 15. Pluralization and Interpolation

Translations must support grammatically correct plural forms.

Avoid manually appending English suffixes.

Example conceptual translation structure:

```json id=“a7l1cu”
{
  “notifications”: {
    “unread”: {
      “one”: “{{count}} unread notification”,
      “other”: “{{count}} unread notifications”
    }
  }
}
```

Use an i18n library or a locale-aware pluralization implementation based on `Intl.PluralRules`.

Interpolation must escape untrusted values before rendering them into HTML.

## 16. Right-to-Left Language Support

RTL languages initially include:

- Arabic.
- Persian.
- Urdu.
- Pashto.

### Requirements

- Set the correct document direction.
- Use logical CSS properties.
- Mirror directional icons where appropriate.
- Preserve correct number formatting.
- Test mixed-language content.
- Ensure form fields behave correctly.
- Maintain correct screen-reader reading order.

Example:

```javascript id=“d3lq0g”
const RTL_LANGUAGES = new Set([
  ‘ar’,
  ‘fa’,
  ‘ur’,
  ‘ps’
]);

export function getTextDirection(locale) {
  const language = locale.split(‘-‘)[0].toLowerCase();

  return RTL_LANGUAGES.has(language) ? ‘rtl’ : ‘ltr’;
}
```

Example document configuration:

```html
<html lang=“en” dir=“ltr”>
```

Update `lang` and `dir` dynamically when the user changes language.

Use CSS logical properties:

```css
.card {
  padding-inline: 1rem;
  margin-inline-start: 0.5rem;
  text-align: start;
}
```

Avoid relying exclusively on `left` and `right` for layout direction.

## 17. Fonts and Script Rendering

The application must use fonts that support the selected scripts.

Requirements:

- Verify glyph coverage.
- Support regional scripts.
- Avoid broken fallback characters.
- Test font weight availability.
- Maintain readable line height.
- Support larger accessibility text.
- Optimize font file sizes.

Do not assume one font supports every language.

Font assets must be licensed for application distribution.

## 18. Translation of Educational and Admission Content

Educational information requires additional review.

### Content requirements

- Preserve official course names where appropriate.
- Retain official institution names.
- Maintain correct academic terminology.
- Preserve eligibility conditions.
- Preserve fee values.
- Preserve dates and deadlines.
- Identify the original information source.
- Display the academic session.
- Identify the last-updated date.

### Translation review

Important admission information should receive human review before publication.

Machine translation must not independently determine:

- Eligibility.
- Reservation category rules.
- Counselling rules.
- Admission deadlines.
- Seat allocation.
- Legal requirements.
- Official fee obligations.

Where an official source is available in a particular language, prioritize that source.

## 19. Dynamic Backend Content

The backend should distinguish structured data from display-ready translations.

Recommended response structure:

```json id=“3q8v0a”
{
  “id”: “COURSE-001”,
  “translations”: {
    “en”: {
      “name”: “Bachelor of Medicine and Bachelor of Surgery”
    },
    “hi”: {
      “name”: “बैचलर ऑफ मेडिसिन एंड बैचलर ऑफ सर्जरी”
    }
  },
  “defaultLocale”: “en”
}
```

The mobile application should:

1. Request the selected locale where supported.
2. Use the backend’s default locale when a translation is missing.
3. Preserve original official terminology when required.
4. Identify unavailable translations clearly.

Translation availability must not be inferred from the presence of a locale code.

## 20. Localization of Errors and Validation

All user-facing validation and error messages must use translation keys.

Example:

```json id=“c2f9h6”
{
  “validation”: {
    “required”: “This field is required.”,
    “invalidEmail”: “Enter a valid email address.”,
    “invalidMobile”: “Enter a valid mobile number.”,
    “fileTooLarge”: “The selected file is too large.”,
    “unsupportedFile”: “This file format is not supported.”
  }
}
```

Backend error codes should map to localized messages.

Do not depend on translating raw backend exception messages.

## 21. Accessibility and Localization

Localization must work together with accessibility.

Requirements:

- Correct language metadata.
- Screen-reader pronunciation support.
- Native script labels.
- Logical focus order.
- Correct RTL reading order.
- Scalable typography.
- Accessible language selector.
- Localized validation announcements.
- Accessible date and number descriptions.

Test each major language family using actual devices and screen readers.

## 22. Translation Management

Recommended translation workflow:

```text id=“y3ql5a”
Feature Development
        |
        ▼
Translation Keys Defined
        |
        ▼
English Source Dictionary
        |
        ▼
Translation Extraction
        |
        ▼
Professional Translation
        |
        ▼
Native Language Review
        |
        ▼
Automated Validation
        |
        ▼
Application Release
```

Translation changes should be version-controlled.

Do not modify existing translation keys without reviewing all modules that depend on them.

## 23. Translation Quality Checks

Automated checks should detect:

- Missing keys.
- Duplicate keys.
- Invalid JSON.
- Unused translations.
- Placeholder mismatches.
- Unsupported locale identifiers.
- Missing required dictionaries.
- Unexpected empty strings.
- Invalid plural structures.

Recommended placeholder example:

```text
English: Welcome, {{name}}
Hindi: नमस्ते, {{name}}
```

The placeholder must remain consistent across translations.

## 24. Performance and Loading

Localization must not unnecessarily increase application startup time.

Recommendations:

- Load the default language immediately.
- Lazy-load additional dictionaries.
- Cache approved translation files.
- Avoid repeatedly parsing dictionaries.
- Keep translation bundles modular.
- Preload likely language resources when appropriate.
- Handle missing language files gracefully.

Do not load every translation dictionary at startup unless the application requires it.

## 25. Privacy and Language Preferences

Language preference is a user setting.

Requirements:

- Store only the selected locale.
- Avoid collecting unnecessary language analytics.
- Allow users to change preferences.
- Do not infer sensitive personal characteristics from language selection.
- Synchronize preferences with the backend only when required.
- Avoid overwriting explicit user preferences automatically.

## 26. Testing Requirements

### Unit tests

- Locale resolution.
- Language fallback.
- Translation lookup.
- Missing-key handling.
- Date formatting.
- Number formatting.
- Currency formatting.
- Pluralization.
- RTL detection.

### Integration tests

- Language switching.
- Dictionary loading.
- Backend translated content.
- Application restart.
- Saved preference restoration.
- Dynamic route content.
- Error message localization.

### Visual tests

- Text overflow.
- Long translations.
- Small screens.
- Large accessibility fonts.
- RTL layouts.
- Mixed-script content.
- Form labels.
- Navigation alignment.

### Native tests

- Android language behavior.
- iOS language behavior.
- Native permission dialogs.
- Native date and file selection controls.
- Screen reader pronunciation.

## 27. Implementation Roadmap

### Phase 1 — Foundation

- Define locale registry.
- Establish English source dictionary.
- Implement translation resolver.
- Implement language selection.
- Implement fallback behavior.

### Phase 2 — Indian Languages

- Add Hindi.
- Add Bengali.
- Add Assamese.
- Add Nepali.
- Add Marathi.
- Add Gujarati.
- Add Punjabi.
- Add Odia.

### Phase 3 — RTL Support

- Add Urdu.
- Add Arabic.
- Add Persian.
- Add Pashto.
- Implement directional layout handling.
- Complete RTL accessibility testing.

### Phase 4 — International Languages

- Add French.
- Add German.
- Add Spanish.
- Add Chinese.
- Add Russian.
- Add Georgian.
- Add Kazakh.
- Add Uzbek.
- Add Kyrgyz.

### Phase 5 — Advanced Localization

- Implement pluralization.
- Implement dynamic translated content.
- Add translation quality checks.
- Add professional review workflows.
- Complete device-level language testing.

## 28. Localization Configuration

Recommended example:

```json id=“n8r7jk”
{
  “localization”: {
    “enabled”: true,
    “defaultLocale”: “en-IN”,
    “fallbackLocale”: “en”,
    “detectDeviceLocale”: true,
    “allowUserSelection”: true,
    “persistUserPreference”: true,
    “loadDictionariesOnDemand”: true,
    “enableRtl”: true,
    “supportedLocales”: [
      “en”,
      “hi”,
      “bn”,
      “as”,
      “ne”,
      “mr”,
      “gu”,
      “pa”,
      “ur”,
      “or”,
      “ps”,
      “fa”,
      “fr”,
      “de”,
      “es”,
      “zh”,
      “ar”,
      “ru”,
      “ka”,
      “kk”,
      “uz”,
      “ky”
    ]
  }
}
```

This is an architectural configuration example. It is not automatically loaded by the current application.

## 29. Localization Checklist

### Foundation

- [ ] Locale registry defined.
- [ ] Translation key convention established.
- [ ] English dictionary completed.
- [ ] Translation resolver implemented.
- [ ] Fallback mechanism tested.

### Language Support

- [ ] Hindi reviewed.
- [ ] Bengali reviewed.
- [ ] Assamese reviewed.
- [ ] Other Indian languages reviewed.
- [ ] International languages reviewed.
- [ ] RTL languages reviewed.

### Formatting

- [ ] Date formatting tested.
- [ ] Timezone behavior verified.
- [ ] Number formatting tested.
- [ ] Currency formatting tested.
- [ ] Pluralization tested.

### Accessibility

- [ ] Screen-reader language metadata verified.
- [ ] RTL reading order verified.
- [ ] Text scaling verified.
- [ ] Font coverage verified.
- [ ] Long translations tested.

### Quality

- [ ] Missing-key validation implemented.
- [ ] Placeholder validation implemented.
- [ ] Translation review completed.
- [ ] Official admission terminology reviewed.
- [ ] Android and iOS testing completed.

## 30. Current Implementation Status

| Capability | Status |
|—|—|
| Language catalogue | Defined |
| Translation architecture | Defined |
| English dictionary | Requires implementation |
| Translation resolver | Example specified |
| Language selector | Pending |
| Locale persistence | Pending |
| Date and number formatting | Example specified |
| Currency formatting | Example specified |
| Pluralization | Pending |
| RTL layout | Architecture defined |
| Translation quality checks | Pending |
| Backend localized content | Requires API support |
| Native language testing | Pending |

## 31. Governance

All localization changes must:

1. Use stable translation keys.
2. Preserve placeholder consistency.
3. Follow approved language codes.
4. Support fallback behavior.
5. Maintain accessibility.
6. Preserve official admission terminology.
7. Receive appropriate human translation review.
8. Avoid changing official facts during translation.
9. Include localization tests.
10. Update supported-language documentation.

—

**Document Owner:** MedOrbits Global Engineering  
**Document:** Localization and Internationalization Architecture  
**Version:** 3.2.2  
**Status:** Architecture specification  
**Security Classification:** Internal
