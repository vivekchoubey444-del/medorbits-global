# MedOrbits Global — Web Application

**Version:** 3.2.2  
**Package:** `@medorbits/web`  
**Application:** MedOrbits Global  
**Type:** Frontend Web Application  
**Runtime:** Node.js >=22  
**Package Manager:** npm >=10.8  
**Build System:** Vite 7  
**Framework:** React 19  
**Language:** TypeScript 5.9+

—

## 1. Overview

The MedOrbits Web Application is the frontend platform for MedOrbits Global.

It provides a unified digital interface for:

- Medical education and admission guidance.
- NEET UG and postgraduate admission information.
- MBBS, BDS, BAMS, BUMS and allied courses.
- Medical college and university directories.
- Admission counselling and application management.
- Scholarships and financial assistance information.
- Student dashboards and document management.
- Career guidance and employment services.
- Internship and recruitment opportunities.
- Notifications, support and communication.

The application communicates with the MedOrbits backend through REST APIs.

—

## 2. Technology Stack

| Technology | Purpose |
|—|—|
| React | User interface |
| TypeScript | Static type checking |
| Vite | Development and production builds |
| React Router | Client-side routing |
| Axios | HTTP communication |
| Zod | Data validation |
| Lucide React | Interface icons |
| ESLint | Code quality |
| npm | Package management |

—

## 3. Directory Structure

```text
apps/web/
│
├── .env.example
├── .gitignore
├── eslint.config.js
├── index.html
├── package.json
├── README.md
├── tsconfig.json
├── tsconfig.app.json
├── tsconfig.node.json
├── vite.config.ts
│
├── public/
│   ├── favicon.png
│   ├── apple-touch-icon.png
│   ├── manifest.webmanifest
│   ├── robots.txt
│   └── assets/
│
├── src/
│   ├── app/
│   │   ├── App.tsx
│   │   ├── providers/
│   │   └── boundaries/
│   │
│   ├── assets/
│   │   ├── images/
│   │   ├── icons/
│   │   └── fonts/
│   │
│   ├── components/
│   │   ├── common/
│   │   ├── forms/
│   │   ├── navigation/
│   │   ├── feedback/
│   │   └── ui/
│   │
│   ├── config/
│   │   ├── env.ts
│   │   ├── api.ts
│   │   └── app.ts
│   │
│   ├── features/
│   │   ├── admissions/
│   │   ├── education/
│   │   ├── colleges/
│   │   ├── courses/
│   │   ├── scholarships/
│   │   ├── applications/
│   │   ├── students/
│   │   ├── careers/
│   │   ├── internships/
│   │   ├── recruitment/
│   │   ├── documents/
│   │   ├── notifications/
│   │   └── support/
│   │
│   ├── hooks/
│   ├── layouts/
│   ├── pages/
│   ├── routes/
│   ├── services/
│   ├── styles/
│   ├── types/
│   ├── utils/
│   │
│   ├── App.tsx
│   └── main.tsx
│
└── tests/
    ├── unit/
    ├── integration/
    └── e2e/
```

This structure is the recommended logical architecture. Create directories as their corresponding modules are implemented.

—

## 4. Prerequisites

Install:

- Node.js 22 or later.
- npm 10.8 or later.
- Git.
- Visual Studio Code (recommended).

Verify:

```bash
node —version
npm —version
git —version
```

—

## 5. Installation

Run commands from the repository root.

Install dependencies:

```bash
npm install
```

Install the frontend workspace:

```bash
npm install —workspace @medorbits/web
```

—

## 6. Environment Configuration

Copy the example environment file.

Linux/macOS:

```bash
cp apps/web/.env.example apps/web/.env.development
```

Windows PowerShell:

```powershell
Copy-Item apps/web/.env.example apps/web/.env.development
```

Configure the backend API:

```dotenv
VITE_APP_NAME=MedOrbits
VITE_APP_VERSION=3.2.2
VITE_APP_ENV=development

VITE_API_BASE_URL=http://localhost:5000/api
VITE_API_TIMEOUT=30000

VITE_DEFAULT_LANGUAGE=en
VITE_ENABLE_NOTIFICATIONS=true
```

### Environment security

Never expose the following in frontend environment variables:

- DATABASE_URL
- JWT_SECRET
- ADMIN_TOKEN
- SESSION_SECRET
- Private API keys
- Payment gateway secret keys
- Database passwords

All `VITE_` variables are potentially visible to browser users.

—

## 7. Development

Start the frontend development server:

```bash
npm run dev —workspace @medorbits/web
```

Default development URL:

```text
http://localhost:5173
```

The backend API is expected at:

```text
http://localhost:5000/api
```

Vite proxies `/api` requests to the configured backend target.

—

## 8. Available Commands

Run these commands from the repository root.

| Command | Description |
|—|—|
| `npm run dev —workspace @medorbits/web` | Start development |
| `npm run build —workspace @medorbits/web` | Production build |
| `npm run preview —workspace @medorbits/web` | Preview production build |
| `npm run lint —workspace @medorbits/web` | Run ESLint |
| `npm run lint:fix —workspace @medorbits/web` | Automatically fix supported lint issues |
| `npm run typecheck —workspace @medorbits/web` | Check TypeScript |
| `npm run clean —workspace @medorbits/web` | Remove build output |

—

## 9. Production Build

Generate production assets:

```bash
npm run build —workspace @medorbits/web
```

Output:

```text
apps/web/dist/
```

Preview:

```bash
npm run preview —workspace @medorbits/web
```

—

## 10. TypeScript Standards

The application uses strict TypeScript configuration.

Requirements:

- Avoid implicit `any`.
- Prefer explicit interfaces and types.
- Use type-only imports when appropriate.
- Validate external API data.
- Avoid unnecessary type assertions.
- Keep shared types inside the `types/` directory.
- Keep feature-specific types close to their modules.

Example:

```typescript
export interface College {
  id: string;
  name: string;
  state: string;
  course: string;
  approved: boolean;
}
```

—

## 11. Import Aliases

The following aliases are configured:

```typescript
import { App } from ‘@/App’;

import Button from ‘@components/ui/Button’;

import { useAuth } from ‘@hooks/useAuth’;

import { api } from ‘@services/api’;

import { formatDate } from ‘@utils/date’;
```

Aliases must remain synchronized between:

- `tsconfig.app.json`
- `vite.config.ts`

—

## 12. Frontend Architecture

Use a feature-oriented architecture.

Each major feature should own its:

- Components.
- Hooks.
- API services.
- Types.
- Validation schemas.
- Tests.

Example:

```text
features/admissions/
├── components/
├── hooks/
├── services/
├── schemas/
├── types/
├── pages/
└── index.ts
```

Avoid putting all application logic inside `App.tsx`.

—

## 13. API Integration

Use a centralized API client.

Recommended location:

```text
src/services/api.ts
```

API communication should support:

- Request and response handling.
- Authentication.
- Consistent error handling.
- Request timeouts.
- Validation.
- Controlled retry policies.

Never trust browser-submitted data without backend validation.

—

## 14. Design System

MedOrbits follows a premium, responsive visual design system.

### Design requirements

- Avoid pure-white page and section backgrounds.
- Use premium light-tinted backgrounds.
- Support maroon, champagne, sand, sage, lavender and warm-grey palettes.
- Maintain readable text contrast.
- Use consistent spacing and typography.
- Avoid horizontal overflow.
- Support mobile, tablet and desktop layouts.
- Respect reduced-motion preferences.
- Maintain keyboard accessibility.

### Responsive requirements

The interface must support:

- Mobile phones.
- Tablets.
- Laptops.
- Desktop monitors.

—

## 15. Internationalization

The frontend should support the MedOrbits language architecture.

Initial language configuration:

```text
en
hi
bn
as
ne
mr
gu
pa
ur
or
fr
de
es
zh
ar
ru
```

Requirements:

- Keep translation strings outside components.
- Support Unicode content.
- Support right-to-left layouts where necessary.
- Persist user language preferences securely.
- Provide an English fallback.

—

## 16. Accessibility

Target WCAG 2.2 AA.

Requirements:

- Semantic HTML.
- Accessible form labels.
- Keyboard navigation.
- Visible focus indicators.
- Meaningful image alternative text.
- Correct ARIA attributes.
- Accessible validation messages.
- Sufficient color contrast.
- Reduced-motion support.

—

## 17. Security

Frontend security requirements:

1. Never store backend secrets in browser bundles.
2. Avoid unsafe HTML rendering.
3. Validate and sanitize untrusted input.
4. Use HTTPS in production.
5. Configure Content Security Policy at the hosting layer.
6. Avoid exposing sensitive student information.
7. Use secure authentication and session handling.
8. Enforce authorization on the backend.
9. Protect document access through server-side permissions.
10. Never rely on frontend role checks as authorization.

—

## 18. Testing and Quality Assurance

Before submitting changes, run:

```bash
npm run lint —workspace @medorbits/web

npm run typecheck —workspace @medorbits/web

npm run build —workspace @medorbits/web
```

Additional testing should cover:

- Component rendering.
- Form validation.
- API integration.
- Authentication flows.
- Admission workflows.
- Responsive behavior.
- Accessibility.
- Error and loading states.

—

## 19. Deployment

The frontend can be deployed using a static hosting provider or the existing MedOrbits deployment infrastructure.

Production build:

```bash
npm run build —workspace @medorbits/web
```

Publish directory:

```text
apps/web/dist
```

### Deployment requirements

- Configure production environment variables.
- Enable HTTPS.
- Configure SPA route fallback to `index.html`.
- Configure `/api` reverse proxy.
- Apply security headers.
- Verify asset paths.
- Test direct navigation to nested routes.

Do not expose the development server publicly as the production application.

—

## 20. Git Guidelines

Recommended commit format:

```text
feat(web): add admission dashboard
fix(web): resolve application form validation
refactor(web): improve API integration
style(web): update responsive navigation
test(web): add admission workflow tests
docs(web): update frontend documentation
```

Do not commit:

- `.env` files.
- `node_modules/`.
- `dist/`.
- Temporary build files.
- Private credentials.
- User-uploaded sensitive documents.

—

## 21. Development Principles

All frontend contributions should follow these principles:

1. Maintain modular architecture.
2. Prefer reusable components.
3. Use strict TypeScript.
4. Keep business logic outside presentation components.
5. Validate API responses.
6. Maintain accessibility.
7. Follow the MedOrbits design system.
8. Avoid unnecessary dependencies.
9. Preserve backward compatibility where practical.
10. Document significant architectural changes.

—

## 22. Project Information

**Project:** MedOrbits Global  
**Website:** https://medorbits.in  
**Workspace:** `@medorbits/web`  
**Version:** 3.2.2  
**Application:** Medical Education, Admissions and Career Guidance Platform

—

**Maintained as part of the MedOrbits Global platform.**
