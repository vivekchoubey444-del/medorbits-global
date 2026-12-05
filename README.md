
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
[Contribute](#-contribution-guidelines)

</div>

—

## 🌟 Welcome to MedOrbits

**MedOrbits** is an education and career guidance platform designed to help learners explore academic pathways, discover institutions, understand admission processes and pursue career opportunities in India and abroad.

From medical education and international study options to professional development and recruitment resources, MedOrbits aims to make educational and career information easier to discover, understand and navigate.

> 🎯 **Our mission:** Make educational information, career resources and opportunities more accessible through a reliable, transparent and user-focused digital platform.

## 🚦 Current release architecture

The current release architecture separates the public web gateway from the application API.

<badge color=“success”>Architecture decision</badge>

| Component | Architecture |
|—|—|
| Public web gateway | Express 5 |
| Gateway entry point | `server.js` |
| Application API | Express 4 |
| API entry point | `api/app.js` |
| API module format | CommonJS |
| Gateway module format | ES modules, subject to package configuration |
| Public API access | Same-origin `/api/*` requests |
| Database | PostgreSQL 14+ |
| Active migrations | `database/postgresql/migrations/` |
| Legacy database code | `database/legacy/` |

### Request flow

```text
                    USER / BROWSER
                          |
                          v
                 PUBLIC WEB GATEWAY
                    server.js
                    Express 5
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
             |                    Express 4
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

The public gateway is responsible for serving explicitly allowlisted public resources and forwarding same-origin API requests to the dedicated API service.

The API owns application endpoints, request processing and database-facing operations.

**Important:** The gateway and API are separate application components. Do not merge their runtime configurations or assume they share the same Express version or JavaScript module system.

### Database policy

PostgreSQL is the canonical application database.

- Active migrations belong under `database/postgresql/migrations/`.
- Legacy MySQL code is retained under `database/legacy/`.
- New application database work must target PostgreSQL.
- Do not run legacy MySQL migrations against the active database.
- Database schema changes must be reviewed and backed up before application.

For the authoritative decisions and current implementation status, consult:

- `README-CORRECTED.md`
- `docs/DATABASE-DECISION.md`
- `docs/IMPLEMENTATION-STATUS.md`
- `reports/VALIDATION-RESULTS.md`

These files should be checked in the repository before relying on their contents.

## 🧭 Explore Our World

| Area | What you can explore |
|—|—|
| 🎓 **Education** | Courses, colleges, universities and academic pathways. |
| 🩺 **Medical Admissions** | MBBS, BDS, nursing, pharmacy and allied health education. |
| 🌍 **Study Abroad** | International education destinations and admission requirements. |
| 💼 **Careers & Recruitment** | Jobs, internships, apprenticeships and professional development resources. |
| 📚 **Learning Resources** | Educational information, application resources and documentation guidance. |
| 🤝 **Guidance & Support** | Assistance navigating admissions, career planning and opportunities. |

## 💎 What We Stand For

- 🎯 **Student First** — Put learners’ needs at the centre of the experience.
- 🔍 **Transparency** — Present information clearly and distinguish verified facts from guidance.
- 🛡️ **Security Conscious** — Follow responsible development practices and protect sensitive information.
- 🌐 **Global Perspective** — Help users explore opportunities across regions and countries.
- ♿ **Accessibility** — Build intuitive, responsive experiences for diverse users and devices.
- 🚀 **Continuous Improvement** — Improve usability, reliability, performance and maintainability.

## 🏗️ Repository Structure

The following is an architectural overview. It is not a guarantee that every listed directory or feature is currently implemented.

```text
MedOrbits/
│
├── .github/
│   └── workflows/                 # CI, security and automation
│
├── api/
│   ├── app.js                     # Express 4 API entry point
│   ├── controllers/               # Request handlers
│   ├── middleware/                # Authentication and request controls
│   ├── routes/                    # API endpoints
│   ├── schemas/                   # Input and data validation
│   ├── services/                  # Application services
│   └── tests/                     # API tests
│
├── assets/
│   ├── css/                       # Shared styles and design system
│   ├── js/                        # Frontend functionality
│   ├── images/                    # Visual assets
│   └── data/                      # Structured datasets
│
├── database/
│   ├── postgresql/
│   │   └── migrations/            # Active PostgreSQL migrations
│   └── legacy/                    # Archived legacy database code
│
├── docs/
│   ├── DATABASE-DECISION.md
│   └── IMPLEMENTATION-STATUS.md
│
├── education/
│   ├── india/                     # Indian education pathways
│   └── abroad/                    # International education pathways
│
├── reports/
│   └── VALIDATION-RESULTS.md
│
├── tests/                         # Repository and integration tests
├── tools/                         # Repository utilities
│
├── server.js                      # Express 5 public gateway
├── README.md
├── README-CORRECTED.md
├── SECURITY.md
├── CONTRIBUTING.md
├── package.json
├── package-lock.json
├── requirements.txt
├── requirements-dev.txt
└── ruff.toml
```

Actual directory names and files may differ. Confirm the current checkout before creating, deleting or moving repository components.

## 🛠️ Technology Stack

| Technology | Purpose |
|—|—|
| HTML5 | Web page structure |
| CSS3 | Responsive styling and design system |
| JavaScript | Frontend functionality |
| Node.js 22+ | Server-side JavaScript runtime |
| Express 5 | Public web gateway |
| Express 4 | Dedicated application API |
| PostgreSQL 14+ | Canonical relational database |
| Python 3.12+ | Repository utilities and validation |
| Ruff | Python linting and formatting |
| Pytest | Python automated testing |
| GitHub Actions | Continuous integration and automation |

The technology table describes the intended release architecture. Confirm actual installed versions and package dependencies in the relevant package files.

## 🔐 Security & Quality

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

### Security documentation

- [Security Policy](SECURITY.md)
- [Contribution Guidelines](CONTRIBUTING.md)
- [Database Decision](docs/DATABASE-DECISION.md)
- [Implementation Status](docs/IMPLEMENTATION-STATUS.md)

If a referenced document is missing from the checkout, treat that as a documentation gap rather than assuming the policy is implemented.

## 🚀 Getting Started

### Prerequisites

| Requirement | Version |
|—|—|
| Node.js | 22+ |
| npm | 10.8.2+ |
| Python | 3.12+ |
| PostgreSQL | 14+ |
| Git | Current supported version |

The gateway and API may have different runtime configuration requirements. Review the actual package manifests and environment templates before starting either service.

### 1. Clone the repository

```bash
git clone https://github.com/vivekchoubey366-dot/MedOrbits-global.git

cd MedOrbits-global
```

### 2. Install Node.js dependencies

If the repository contains a valid, synchronized `package-lock.json`:

```bash
npm ci
```

Otherwise, review the dependency configuration before using:

```bash
npm install
```

### 3. Configure environment variables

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

### 4. Configure PostgreSQL

Create or select the approved PostgreSQL database and configure its connection string.

Example format:

```text
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/DATABASE
```

This is an example format, not a production credential.

Before running migrations:

1. Review the active migration directory.
2. Confirm the target database.
3. Back up existing data.
4. Check migration ordering.
5. Use the migration command documented by the project.

Do not execute legacy MySQL migrations against PostgreSQL.

### 5. Prepare Python development tools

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

### 6. Start the applications

Use the actual package scripts and service-specific startup instructions in the current checkout.

The intended runtime arrangement is:

```text
Public gateway:
    server.js
    Express 5

Application API:
    api/app.js
    Express 4
```

Do not assume that a single `npm start` command launches both services unless the repository explicitly configures it.

## 🧪 Quality Checks

Run the checks supported by the current checkout.

### Node.js

```bash
node —check server.js
```

For the CommonJS API entry point:

```bash
node —check api/app.js
```

### Project quality scripts

```bash
npm run
```

Review the available scripts before executing them.

If configured:

```bash
npm run check
npm run check:quality
npm run check:strict
```

### Python tests and linting

```bash
python -m pytest
python -m ruff check .
python -m ruff format —check .
```

### Additional security checks

Run these only if their tools and configurations are present:

```bash
python -m mypy
python -m bandit -r python -x python/tests
python -m pip_audit
```

A successful syntax check does not establish that the application starts, that database integration works or that all user-facing features are functional.

## 🤝 Contribution Guidelines

We welcome responsible contributions that improve educational accessibility, platform reliability and user experience.

### Contribution workflow

1. Fork the repository.
2. Create a dedicated feature branch.
3. Make focused and maintainable changes.
4. Run applicable tests and quality checks.
5. Review the complete diff.
6. Open a pull request with a clear description.

### Development principles

- Follow the existing project architecture.
- Keep the gateway and API responsibilities separate.
- Respect the Express 5 gateway and Express 4 API boundary.
- Preserve the CommonJS API module format unless an approved migration is planned.
- Avoid unnecessary dependencies.
- Use PostgreSQL for new active database development.
- Never commit credentials, API keys or private documents.
- Preserve existing functionality unless a change is intentional.
- Document important configuration and API changes.
- Include tests for new functionality where practical.

Read [CONTRIBUTING.md](CONTRIBUTING.md) before submitting changes, if it is present.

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

## ⚖️ Important Information

MedOrbits provides educational and career information for general guidance.

Admission rules, eligibility requirements, counselling procedures, fees, deadlines and institutional policies can change. Users should verify critical information with the relevant official authorities and institutions before making decisions.

MedOrbits does not guarantee admission, employment, scholarships, visas or any other outcome.

## 📬 Contact & Links

| Resource | Link |
|—|—|
| 🌐 Official Website | [medorbits.in](https://medorbits.in) |
| 💻 GitHub Repository | [MedOrbits-global](https://github.com/vivekchoubey366-dot/MedOrbits-global) |
| 🐛 Issue Tracker | [Report an issue](https://github.com/vivekchoubey366-dot/MedOrbits-global/issues) |
| 🔐 Security Policy | [SECURITY.md](SECURITY.md) |
| 🤝 Contribution Guide | [CONTRIBUTING.md](CONTRIBUTING.md) |

## 📄 License

Please refer to the repository’s `LICENSE` file for applicable licensing terms.

—

<div align=“center”>

### ✨ MedOrbits

**Learn · Explore · Grow · Succeed**

*Building pathways to education, careers and global opportunities.*

[Visit MedOrbits](https://medorbits.in)

</div>
