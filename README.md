<div align=“center”>

# ✨ MedOrbits

### Your Gateway to Education, Careers & Global Opportunities

**Learn · Explore · Grow · Succeed**

<p>
  <img src=“https://img.shields.io/badge/Platform-Education%20%26%20Careers-153E75?style=for-the-badge&logo=google-scholar&logoColor=white” alt=“Education and careers platform”>
  <img src=“https://img.shields.io/badge/Security-Quality%20First-167D5A?style=for-the-badge&logo=github&logoColor=white” alt=“Security and quality first”>
  <img src=“https://img.shields.io/badge/Architecture-Modular%20Gateway-B7791F?style=for-the-badge&logo=nodedotjs&logoColor=white” alt=“Modular gateway architecture”>
</p>

**Empowering students, graduates and professionals to discover their next opportunity.**

[Explore MedOrbits](https://medorbits.in) ·
[Report an Issue](https://github.com/vivekchoubey366-dot/MedOrbits-global/issues) ·
[Contribution Guidelines](CONTRIBUTING.md)

</div>

—

## 🌟 Welcome to MedOrbits

**MedOrbits** is an education and career guidance platform designed to help learners explore academic pathways, discover institutions, understand admission processes and pursue career opportunities in India and abroad.

From medical education and international study options to professional development and recruitment resources, MedOrbits aims to make educational and career information easier to discover, understand and navigate.

> 🎯 **Our mission:** Make educational information, career resources and opportunities more accessible through a reliable, transparent and user-focused digital platform.

### What MedOrbits aims to provide

- Education and academic pathway discovery.
- Medical admission information and guidance.
- College and university information.
- Study-abroad resources.
- Career development and recruitment resources.
- Application and document-management workflows.
- Student support and guidance services.
- Accessible, multilingual educational resources.

Feature availability depends on the current application implementation and deployment status.

—

## 📌 Project Overview

| Property | Information |
|—|—|
| Project | MedOrbits |
| Project Version | 3.2.2 |
| Platform | Education, Admissions, Careers and Recruitment |
| Website | [https://medorbits.in](https://medorbits.in) |
| Repository | [MedOrbits-global](https://github.com/vivekchoubey366-dot/MedOrbits-global) |
| Primary License | MIT |
| Runtime | Node.js |
| Package Manager | npm |
| Backend Framework | Express |
| Database Direction | PostgreSQL |
| Python Tooling | Python 3.12+ |
| Status | Development and implementation verification required |

—

## 🚦 Application Architecture

MedOrbits is designed around a modular application architecture that separates public web delivery from application API responsibilities.

The intended deployment model is:

| Component | Intended responsibility |
|—|—|
| Public web gateway | Public website delivery and API forwarding |
| Gateway entry point | `server.js`, subject to repository verification |
| Application API | Application routes and business operations |
| API entry point | `api/app.js`, subject to repository verification |
| Frontend | HTML, CSS, JavaScript and static resources |
| Database | PostgreSQL, subject to active configuration verification |
| Active migrations | `database/postgresql/migrations/`, if present |
| Legacy database material | `database/legacy/`, if present |
| Background processing | Workers and scheduled jobs, where implemented |

### 1. Gateway and API separation

The intended request flow is:

```text
                    USER / BROWSER
                          |
                          v
                 PUBLIC WEB GATEWAY
                    server.js
                          |
             +————+————+
             |                         |
             v                         v
       Public static files       /api/* requests
             |                         |
             |                         v
             |                  API PROXY LAYER
             |                         |
             |                         v
             |                    API SERVER
             |                    api/app.js
             |                         |
             |             +————+————+
             |             |           |           |
             |             v           v           v
             |          Routes    Middleware   Services
             |             |           |           |
             |             +————+————+
             |                         |
             |                         v
             |                    PostgreSQL
             |                         |
             +-————————+
```

The public gateway is intended to:

- Serve explicitly allowlisted public resources.
- Forward same-origin API requests where configured.
- Apply appropriate public-facing security controls.
- Avoid exposing internal service ports unnecessarily.

The application API is intended to:

- Process application requests.
- Enforce authentication and authorization.
- Validate incoming data.
- Execute application business logic.
- Access the database through approved data-access components.
- Integrate with external services where enabled.

**Architecture verification:** The diagram represents the intended deployment model. Confirm the actual Express versions, entry points, module systems, proxy configuration and service boundaries against the current source code before relying on this architecture in production.

### 2. Runtime and module-system policy

The root project configuration uses ES modules.

If an API component uses CommonJS, its module boundary must be explicitly configured. For example, a nested `package.json` may declare `”type”: “commonjs”` for that application.

Do not assume that a `.js` file is CommonJS merely because it is located inside `api/`.

Verify:

- Express version used by each application.
- Root and nested `package.json` module settings.
- Entry-point startup commands.
- Import and export conventions.
- Gateway-to-API communication.
- Runtime compatibility.

A migration between Express versions or JavaScript module systems must be treated as an explicit engineering change.

### 3. Database policy

PostgreSQL is the intended canonical application database.

- New active application database work should target PostgreSQL.
- Active PostgreSQL migrations should be maintained in the designated migration directory.
- Legacy MySQL code should remain isolated from active PostgreSQL deployment.
- Never run MySQL migrations against a PostgreSQL database.
- Review and back up existing data before schema changes.
- Use a controlled migration process for production releases.

The actual database driver, connection configuration, schema and migration tooling must be verified in the current checkout.

### 4. Architecture documentation

Consult the following documents if they exist and are current:

- `README-PRODUCTION.md`
- `README-CORRECTED.md`
- `docs/DATABASE-DECISION.md`
- `docs/IMPLEMENTATION-STATUS.md`
- `reports/VALIDATION-RESULTS.md`

These documents are supporting records, not substitutes for inspecting the implementation.

—

## 🧭 Explore Our World

| Area | What you can explore |
|—|—|
| 🎓 **Education** | Courses, colleges, universities and academic pathways. |
| 🩺 **Medical Admissions** | MBBS, BDS, nursing, pharmacy and allied health education. |
| 🌍 **Study Abroad** | International education destinations and admission requirements. |
| 💼 **Careers & Recruitment** | Jobs, internships, apprenticeships and professional development resources. |
| 📚 **Learning Resources** | Educational information, application resources and documentation guidance. |
| 🤝 **Guidance & Support** | Assistance navigating admissions, career planning and opportunities. |

—

## 💎 What We Stand For

- 🎯 **Student First** — Put learners’ needs at the centre of the experience.
- 🔍 **Transparency** — Present information clearly and distinguish verified facts from guidance.
- 🛡️ **Security Conscious** — Follow responsible development practices and protect sensitive information.
- 🌐 **Global Perspective** — Help users explore opportunities across regions and countries.
- ♿ **Accessibility** — Build intuitive, responsive experiences for diverse users and devices.
- 🚀 **Continuous Improvement** — Improve usability, reliability, performance and maintainability.
- 📖 **Information Integrity** — Prefer official sources for important admission and education information.

—

## 🏗️ Repository Structure

The following is an architectural overview. It is not a guarantee that every listed directory or feature is currently implemented.

```text
MedOrbits/
│
├── .github/
│   └── workflows/                  # CI, security and automation
│
├── api/
│   ├── app.js                      # API application entry point, if active
│   ├── controllers/                # Request handlers
│   ├── middleware/                 # Authentication and request controls
│   ├── routes/                     # API endpoints
│   ├── schemas/                    # Input and data validation
│   ├── services/                   # Application services
│   └── tests/                      # API tests
│
├── apps/
│   └── web/                        # Frontend application, if active
│
├── assets/
│   ├── css/                        # Shared styles and design system
│   ├── js/                         # Frontend functionality
│   ├── images/                     # Visual assets
│   ├── icons/                      # Icon resources
│   ├── fonts/                      # Font resources
│   └── data/                       # Public structured datasets
│
├── config/                         # Application configuration
│
├── data/
│   ├── education/                  # Education datasets
│   ├── admissions/                 # Admission datasets
│   └── staging/                    # Non-production data
│
├── database/
│   ├── postgresql/
│   │   └── migrations/             # Active PostgreSQL migrations
│   └── legacy/                     # Legacy database material
│
├── docs/
│   ├── DATABASE-DECISION.md
│   ├── IMPLEMENTATION-STATUS.md
│   └── architecture/               # Architecture documentation
│
├── education/
│   ├── india/                      # Indian education pathways
│   └── abroad/                     # International education pathways
│
├── infrastructure/                 # Deployment and operations
│
├── reports/
│   └── VALIDATION-RESULTS.md       # Validation evidence, if maintained
│
├── scripts/                        # Development and operations scripts
├── src/                             # Application source modules
├── storage/                         # Runtime storage; private by default
├── tests/                           # Repository and integration tests
├── tools/                           # Repository utilities
│
├── server.js                        # Public gateway, if active
├── README.md
├── README-PRODUCTION.md
├── CHANGELOG.md
├── CONTRIBUTING.md
├── SECURITY.md
├── NOTICE
├── LICENSE
├── package.json
├── package-lock.json
├── requirements.txt
├── requirements-dev.txt
├── .nvmrc
└── ruff.toml
```

Actual directory names and files may differ. Confirm the current checkout before creating, deleting or moving repository components.

—

## 🛠️ Technology Stack

| Technology | Purpose |
|—|—|
| HTML5 | Web page structure |
| CSS3 | Responsive styling and design system |
| JavaScript | Frontend functionality |
| Node.js | Server-side JavaScript runtime |
| Express | HTTP server and application API |
| PostgreSQL | Intended relational database |
| Python 3.12+ | Repository utilities and validation |
| Ruff | Python linting and formatting |
| MyPy | Python static type checking, where configured |
| Pytest | Python automated testing |
| Git and GitHub | Version control and collaboration |
| GitHub Actions | Continuous integration and automation |
| Docker | Containerization, where configured |

### Runtime requirements

The previously supplied root package configuration declares:

| Requirement | Version |
|—|—|
| Node.js | `^22.19.0 || ^24.0.0 || >=26.0.0` |
| npm | `>=10.9.0` |
| Python | `>=3.12` |
| PostgreSQL | Verify the active deployment requirement |
| Git | Current supported version |

The technology table describes the intended project environment. Confirm actual installed versions and package dependencies in the relevant package files.

—

## 🔐 Security and Quality

Security and reliability are core development priorities.

The project should follow these practices:

- Secure handling of environment variables and credentials.
- Input validation and controlled request processing.
- Authentication and authorization on protected API endpoints.
- Rate limiting and appropriate request-size limits.
- Dependency vulnerability reviews.
- Automated testing and code quality checks.
- Secure handling of private documents and uploads.
- Payment verification and server-side transaction validation.
- Safe error handling and operational logging.
- Restricted access to administrative operations.
- Database backups and reviewed schema migrations.
- Appropriate session and cookie security.
- Controlled access to production infrastructure.
- Privacy-conscious data handling.

### Security documentation

| Document | Purpose |
|—|—|
| [`SECURITY.md`](SECURITY.md) | Vulnerability reporting and security policy |
| [`CONTRIBUTING.md`](CONTRIBUTING.md) | Contribution authorization and review |
| [`NOTICE`](NOTICE) | Copyright and third-party attribution |
| [`LICENSE`](LICENSE) | Primary software license |
| [`README-PRODUCTION.md`](README-PRODUCTION.md) | Production deployment and operations |
| [`CHANGELOG.md`](CHANGELOG.md) | Release and change history |

If a referenced document is missing from the checkout, treat that as a documentation gap rather than assuming the policy is implemented.

### Responsible security practices

- Never commit production credentials.
- Never publish private applicant documents.
- Do not bypass authentication or authorization controls.
- Do not disable security checks merely to obtain a passing build.
- Review dependencies before production deployment.
- Keep sensitive storage outside public static directories.
- Report vulnerabilities through the approved private reporting channel.

—

## 🚀 Getting Started

### Prerequisites

| Requirement | Version |
|—|—|
| Node.js | `^22.19.0 || ^24.0.0 || >=26.0.0` |
| npm | `>=10.9.0` |
| Python | `>=3.12` |
| PostgreSQL | As required by the verified deployment configuration |
| Git | Current supported version |

The gateway and API may have different runtime configuration requirements. Review the actual package manifests and environment templates before starting either service.

### 1. Clone the repository

```bash
git clone https://github.com/vivekchoubey366-dot/MedOrbits-global.git

cd MedOrbits-global
```

### 2. Verify the runtime

```bash
node —version
npm —version
```

Compare the installed versions with `.nvmrc` and `package.json`.

### 3. Install Node.js dependencies

If the repository contains a valid, synchronized `package-lock.json`:

```bash
npm ci
```

Otherwise, review the dependency configuration before using:

```bash
npm install
```

Use `npm ci` for reproducible CI and production dependency installation.

### 4. Configure environment variables

Create a local environment file using the project’s documented environment template.

```bash
cp .env.example .env
```

If `.env.example` does not exist, consult the actual configuration documentation before creating the file.

Never commit `.env` or production credentials.

Typical configuration categories may include:

- Gateway port and API upstream URL.
- API port and allowed origins.
- PostgreSQL connection settings.
- Session and authentication secrets.
- Email provider credentials.
- Payment provider credentials.
- Document storage configuration.
- Logging and monitoring settings.

Use only environment variable names supported by the actual application code.

### 5. Configure PostgreSQL

Create or select the approved PostgreSQL database and configure its connection string.

Example format:

```dotenv
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/DATABASE
```

This is an example format, not a production credential.

Before running migrations:

1. Review the active migration directory.
2. Confirm the target database.
3. Back up existing data.
4. Check migration ordering.
5. Use the migration command documented by the project.
6. Verify the migration result.

Do not execute legacy MySQL migrations against PostgreSQL.

### 6. Prepare Python development tools

**Linux / macOS**

```bash
python3.12 -m venv .venv
source .venv/bin/activate

python -m pip install —upgrade pip
python -m pip install -r requirements.txt
python -m pip install -r requirements-dev.txt
```

**Windows PowerShell**

```powershell
py -3.12 -m venv .venv

.venv\Scripts\Activate.ps1

python -m pip install —upgrade pip
python -m pip install -r requirements.txt
python -m pip install -r requirements-dev.txt
```

Install only dependencies declared by the project and permitted by your development environment.

### 7. Start the applications

Use the actual package scripts and service-specific startup instructions in the current checkout.

The intended runtime arrangement is:

```text
Public gateway:
    server.js

Application API:
    api/app.js
```

Do not assume that a single `npm start` command launches both services unless the repository explicitly configures it.

Review available scripts:

```bash
npm run
```

Start each required service using its documented command.

—

## 🧪 Quality Checks

Run the checks supported by the current checkout.

### 1. Node.js syntax checks

```bash
node —check server.js
```

For additional JavaScript files, check syntax using the module configuration that applies to each file.

If the API uses CommonJS inside an ES module project, verify its nested package configuration before selecting the appropriate syntax-check command.

### 2. Project quality scripts

```bash
npm run
```

Review the available scripts before executing them.

If configured:

```bash
npm test
npm run lint
npm run typecheck
```

### 3. Python tests and linting

```bash
python -m pytest
python -m ruff check .
python -m ruff format —check .
```

### 4. Additional security checks

Run these only if their tools and configurations are present:

```bash
python -m mypy
python -m bandit -r python
python -m pip_audit
```

Use the project’s configured paths and exclusions when running static analysis.

### 5. Repository checks

```bash
git status —short
git diff —check
```

Review all staged and unstaged changes before committing.

### Verification principles

A successful syntax check does not establish that:

- The application starts successfully.
- Database connectivity works.
- API routes are available.
- Authentication and authorization are secure.
- Private documents are protected.
- Payment processing is correctly verified.
- Production deployment is healthy.

Record actual test results rather than reporting unexecuted checks as successful.

—

## 🚢 Production Deployment

Production deployment must follow a controlled release process.

Before deploying:

- Verify the active production entry points.
- Confirm environment variables and secret configuration.
- Validate the production build.
- Review dependency and security findings.
- Test database migrations in staging.
- Confirm database and private-file backups.
- Identify a known-good rollback artifact.
- Verify health and readiness checks.
- Obtain deployment approval.

### Deployment documentation

See [`README-PRODUCTION.md`](README-PRODUCTION.md) for the detailed production deployment and operations runbook.

The production runbook covers:

- Environment configuration.
- Release preparation.
- Gateway and API deployment.
- Database migrations.
- Private document storage.
- Authentication and application security.
- Monitoring and logging.
- Backup and disaster recovery.
- Rollback and incident response.
- Production smoke tests.

Do not treat a successful build or deployment command as proof of production readiness.

—

## 🤝 Contribution Guidelines

We welcome responsible contributions that improve educational accessibility, platform reliability and user experience.

### Contribution authorization

MedOrbits follows a permission-first contribution process.

Before beginning work intended for submission, obtain the required authorization from the project owner or an authorized maintainer.

Read [`CONTRIBUTING.md`](CONTRIBUTING.md) before contributing.

### Contribution workflow

1. Review the contribution policy.
2. Obtain the required authorization.
3. Fork or clone the repository as permitted.
4. Create a dedicated feature branch.
5. Make focused and maintainable changes.
6. Run applicable tests and quality checks.
7. Review the complete diff.
8. Submit a pull request only when authorized.

### Development principles

- Follow the existing project architecture.
- Keep gateway and API responsibilities separate.
- Respect the verified Express versions and module boundaries.
- Avoid unnecessary dependencies.
- Use PostgreSQL for new active database development.
- Never commit credentials, API keys or private documents.
- Preserve existing functionality unless a change is intentional.
- Document important configuration and API changes.
- Include tests for new functionality where practical.
- Preserve required copyright and third-party notices.

—

## 🗺️ Project Roadmap

These are development directions, not claims that every feature is already live.

- [ ] Expand structured education and institution information.
- [ ] Improve medical admission guidance resources.
- [ ] Enhance international education information.
- [ ] Expand career guidance and recruitment resources.
- [ ] Improve student registration and authentication.
- [ ] Strengthen application and document workflows.
- [ ] Integrate and verify payment processing.
- [ ] Improve multilingual accessibility.
- [ ] Strengthen automated testing and security checks.
- [ ] Improve accessibility and responsive performance.
- [ ] Expand documentation and developer resources.
- [ ] Improve monitoring, backup and recovery automation.
- [ ] Strengthen API integration and service reliability.

Roadmap completion must be based on verified implementation and release evidence.

—

## ⚖️ Important Information

MedOrbits provides educational and career information for general guidance.

Admission rules, eligibility requirements, counselling procedures, fees, deadlines and institutional policies can change.

Users should verify critical information with the relevant official authorities and institutions before making decisions.

MedOrbits does not guarantee:

- Admission to an educational institution.
- Employment or recruitment outcomes.
- Scholarships or financial assistance.
- Visa or immigration approval.
- Loan approval.
- Any other educational, professional or financial outcome.

Information presented on the platform should distinguish official requirements, independently verified information, estimates and general guidance.

—

## 📬 Contact and Project Links

| Resource | Link |
|—|—|
| 🌐 Official Website | [medorbits.in](https://medorbits.in) |
| 💻 GitHub Repository | [MedOrbits-global](https://github.com/vivekchoubey366-dot/MedOrbits-global) |
| 🐛 Issue Tracker | [Report an issue](https://github.com/vivekchoubey366-dot/MedOrbits-global/issues) |
| 🔐 Security Policy | [SECURITY.md](SECURITY.md) |
| 🤝 Contribution Guide | [CONTRIBUTING.md](CONTRIBUTING.md) |
| 📋 Production Guide | [README-PRODUCTION.md](README-PRODUCTION.md) |
| 📜 Changelog | [CHANGELOG.md](CHANGELOG.md) |
| ⚖️ License | [LICENSE](LICENSE) |
| 📝 Copyright Notice | [NOTICE](NOTICE) |

For security-sensitive reports, use the private reporting procedure documented in `SECURITY.md`, rather than posting vulnerability details publicly.

—

## 📄 License

MedOrbits uses the MIT License for materials that the project owns or is authorized to distribute under that license.

Refer to the repository’s root [`LICENSE`](LICENSE) file for the applicable license terms.

Third-party libraries, assets, fonts, images, datasets, trademarks and external services may be governed by separate licenses, permissions or terms.

See [`NOTICE`](NOTICE) for supplementary copyright and third-party attribution information.

—

<div align=“center”>

### ✨ MEDORBITS

**Learn · Explore · Grow · Succeed**

*Building pathways to education, careers and global opportunities.*

**Education · Admissions · Careers · Recruitment**

[Visit MedOrbits](https://medorbits.in)

© 2026 MedOrbits. All rights reserved where applicable.

</div>
