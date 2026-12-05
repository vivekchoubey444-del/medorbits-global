
#!/usr/bin/env python3
"""
MEDORBITS AUTO BUILDER
Unified repository generator, repair scaffold, and integration starter.

Python: 3.10+
Default: preserves existing files.
--overwrite: backs up and replaces generated/managed files.
--dry-run: previews changes without writing.
--install: runs npm install after generation.
"""

from pathlib import Path
from datetime import datetime
import argparse
import json
import shutil
import subprocess
import sys
import os

VERSION = "2.0.0"

EXCLUDED = {
    ".git", "node_modules", ".venv", "venv",
    "__pycache__", "dist", "build", "coverage"
}

PAGES = [
    "about", "services", "contact", "help-centre",
    "request-guidance", "brochures", "sitemap",
    "404", "offline"
]

EDUCATION = [
    "courses", "colleges", "universities", "mbbs",
    "bds", "bams", "study-abroad", "admissions",
    "scholarships", "hostels", "entrance-exams"
]

CAREER = [
    "jobs", "internships", "employers",
    "recruitment", "resume-builder",
    "interview-preparation", "career-guidance"
]

ACCOUNT = [
    "login", "register", "forgot-password",
    "profile", "dashboard", "applications",
    "documents", "notifications"
]

ADMIN = [
    "dashboard", "users", "applications",
    "courses", "colleges", "jobs",
    "documents", "audit-logs", "settings"
]

LEGAL = [
    "privacy-policy", "terms", "refund-policy",
    "disclaimer", "cookie-policy", "grievance"
]

DATA_FILES = [
    "countries", "courses", "colleges", "universities",
    "scholarships", "hostels", "fees",
    "admission-process", "entrance-exams",
    "documents", "career-options", "jobs",
    "faqs", "news", "notifications",
    "testimonials", "services"
]

DIRECTORIES = [
    ".github/workflows",
    ".github/ISSUE_TEMPLATE",
    "pages", "account", "education",
    "career", "admin", "legal",
    "assets/css", "assets/js", "assets/data",
    "assets/images", "assets/icons", "assets/fonts",
    "assets/documents/admission-guides",
    "assets/documents/career-resources",
    "assets/documents/checklists",
    "assets/documents/fee-guides",
    "assets/documents/study-abroad",
    "public", "database/migrations",
    "database/seeds", "database/fixtures",
    "storage/private", "storage/temp", "storage/logs",
    "src/config", "src/routes",
    "src/controllers", "src/middleware",
    "src/services", "src/models",
    "src/repositories", "src/validators",
    "src/policies", "src/utils",
    "src/integrations", "src/templates",
    "src/workers", "src/jobs",
    "infrastructure/backup",
    "infrastructure/monitoring",
    "infrastructure/deployment",
    "scripts", "tests/unit", "tests/integration",
    "tests/api", "tests/security",
    "tests/fixtures", "docs/api",
    "docs/architecture", "docs/database",
    "docs/deployment", "docs/security",
    "java/src/main/java/in/medorbits/core",
    "java/src/test/java/in/medorbits/core"
]

def json_text(value):
    return json.dumps(value, indent=2, ensure_ascii=False) + "\n"


def build_files():
    files = {}

    files["package.json"] = json_text({
        "name": "medorbits",
        "version": "2.0.0",
        "private": True,
        "description": "MedOrbits education, admissions, career and recruitment platform",
        "engines": {"node": ">=20"},
        "main": "server.js",
        "scripts": {
            "start": "node server.js",
            "dev": "node --watch server.js",
            "test": "node --test",
            "check": "node --check server.js",
            "security": "npm audit",
            "format": "prettier --write ."
        },
        "dependencies": {
            "cors": "^2.8.5",
            "dotenv": "^16.4.7",
            "express": "^4.21.2",
            "express-rate-limit": "^7.5.0",
            "helmet": "^8.0.0",
            "mysql2": "^3.12.0"
        },
        "devDependencies": {
            "prettier": "^3.4.2"
        }
    })

    files[".nvmrc"] = "20\n"

    files[".gitignore"] = """
node_modules/
.env
.env.*
!.env.example
storage/private/*
storage/temp/*
storage/logs/*
!storage/private/.gitkeep
!storage/temp/.gitkeep
!storage/logs/.gitkeep
coverage/
dist/
build/
*.log
.DS_Store
.idea/
.vscode/
"""

    files[".dockerignore"] = """
.git
node_modules
.env
storage/private
storage/logs
coverage
"""

    files[".env.example"] = """
NODE_ENV=development
PORT=3000
APP_NAME=MedOrbits
APP_URL=http://localhost:3000
CORS_ORIGIN=http://localhost:3000

DB_HOST=127.0.0.1
DB_PORT=3306
DB_NAME=medorbits
DB_USER=medorbits_app
DB_PASSWORD=CHANGE_ME
DB_CONNECTION_LIMIT=10
"""

    files[".editorconfig"] = """
root = true

[*]
charset = utf-8
end_of_line = lf
insert_final_newline = true
indent_style = space
indent_size = 2

[*.py]
indent_size = 4
"""

    files[".prettierrc.json"] = json_text({
        "semi": True,
        "singleQuote": True,
        "trailingComma": "all",
        "printWidth": 100
    })

    files["server.js"] = """
'use strict';

require('dotenv').config();

const app = require('./src/app');

const PORT = Number(process.env.PORT || 3000);

const server = app.listen(PORT, () => {
  console.log(`MedOrbits running on port ${PORT}`);
});

function shutdown(signal) {
  console.log(`${signal} received. Shutting down.`);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 10000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
"""

    files["src/app.js"] = """
'use strict';

const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const path = require('node:path');

const healthRoutes = require('./routes/health.routes');

const app = express();

app.disable('x-powered-by');
app.use(helmet());

const allowedOrigins = (process.env.CORS_ORIGIN || '')
  .split(',')
  .map(value => value.trim())
  .filter(Boolean);

app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.length === 0 ||
        allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(new Error('Origin not allowed'));
  }
}));

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false, limit: '1mb' }));

app.use('/api', rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 200,
  standardHeaders: 'draft-7',
  legacyHeaders: false
}));

app.use('/api/health', healthRoutes);

app.use(express.static(path.join(__dirname, '..', 'public')));

app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: 'Resource not found'
  });
});

app.use((err, req, res, next) => {
  console.error(err.message);
  res.status(err.status || 500).json({
    success: false,
    error: process.env.NODE_ENV === 'production'
      ? 'Internal server error'
      : err.message
  });
});

module.exports = app;
"""

    files["src/routes/health.routes.js"] = """
'use strict';

const router = require('express').Router();

router.get('/', (req, res) => {
  res.json({
    success: true,
    application: 'MedOrbits',
    status: 'operational',
    timestamp: new Date().toISOString()
  });
});

module.exports = router;
"""

    files["src/config/database.js"] = """
'use strict';

const mysql = require('mysql2/promise');

let pool;

function getPool() {
  if (!pool) {
    pool = mysql.createPool({
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT || 3306),
      database: process.env.DB_NAME,
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      waitForConnections: true,
      connectionLimit: Number(process.env.DB_CONNECTION_LIMIT || 10),
      charset: 'utf8mb4'
    });
  }
  return pool;
}

async function checkDatabase() {
  const connection = await getPool().getConnection();
  try {
    await connection.ping();
  } finally {
    connection.release();
  }
}

async function closeDatabase() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}

module.exports = { getPool, checkDatabase, closeDatabase };
"""

    files["src/controllers/base.controller.js"] = """
'use strict';

function health(req, res) {
  res.json({ success: true });
}

module.exports = { health };
"""

    files["src/services/base.service.js"] = """
'use strict';

// Put business rules here. Keep HTTP request/response handling in controllers.

async function exampleService() {
  return { status: 'ready' };
}

module.exports = { exampleService };
"""

    files["src/repositories/base.repository.js"] = """
'use strict';

const { getPool } = require('../config/database');

// Parameterized SQL only. Never concatenate user input into SQL statements.
async function selectOne(sql, parameters = []) {
  const [rows] = await getPool().execute(sql, parameters);
  return rows[0] || null;
}

module.exports = { selectOne };
"""

    files["src/middleware/not-found.js"] = """
'use strict';

module.exports = function notFound(req, res) {
  res.status(404).json({
    success: false,
    error: 'Endpoint not found'
  });
};
"""

    files["src/validators/common.js"] = """
'use strict';

function requiredString(value, fieldName) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new TypeError(`${fieldName} is required`);
  }
  return value.trim();
}

module.exports = { requiredString };
"""

    files["src/policies/authorization.js"] = """
'use strict';

// Replace with verified session/token-based authorization.
// Never trust role or user IDs supplied directly by the browser.

function denyByDefault(req, res) {
  return res.status(403).json({
    success: false,
    error: 'Authorization policy is not configured'
  });
}

module.exports = { denyByDefault };
"""

    files["src/utils/logger.js"] = """
'use strict';

function info(message, metadata = {}) {
  console.log(JSON.stringify({
    level: 'info',
    message,
    timestamp: new Date().toISOString(),
    ...metadata
  }));
}

function error(message) {
  console.error(JSON.stringify({
    level: 'error',
    message,
    timestamp: new Date().toISOString()
  }));
}

module.exports = { info, error };
"""

    files["assets/css/design-system.css"] = """
:root {
  color-scheme: light;
  --mo-burgundy: #40172b;
  --mo-burgundy-dark: #24101f;
  --mo-champagne: #d8bd8a;
  --mo-cream: #f4eee7;
  --mo-sand: #e9dfd2;
  --mo-sage: #dce5dc;
  --mo-ink: #28232a;
  --mo-muted: #716975;
  --mo-border: rgba(64, 23, 43, .14);
  --mo-radius: 18px;
  --mo-shadow: 0 12px 36px rgba(36, 16, 31, .09);
  font-family: Inter, system-ui, sans-serif;
}

* { box-sizing: border-box; }

body {
  margin: 0;
  color: var(--mo-ink);
  background: linear-gradient(135deg, var(--mo-cream), var(--mo-sand));
  line-height: 1.6;
}

a { color: var(--mo-burgundy); }

button, input, select, textarea {
  font: inherit;
}

.container {
  width: min(1160px, calc(100% - 32px));
  margin-inline: auto;
}

.site-header {
  background: var(--mo-burgundy-dark);
  color: #fff3e6;
  padding: 18px 0;
}

.brand {
  color: var(--mo-champagne);
  font-weight: 800;
  letter-spacing: .08em;
}

.card {
  padding: 24px;
  border: 1px solid var(--mo-border);
  border-radius: var(--mo-radius);
  background: #f1e9e1;
  box-shadow: var(--mo-shadow);
}

.button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 12px 20px;
  border: 0;
  border-radius: 999px;
  background: var(--mo-burgundy);
  color: white;
  text-decoration: none;
  cursor: pointer;
}

:focus-visible {
  outline: 3px solid var(--mo-champagne);
  outline-offset: 3px;
}

@media (max-width: 700px) {
  .container { width: min(100% - 24px, 1160px); }
  .card { padding: 18px; }
}
"""

    files["assets/js/app.js"] = """
'use strict';

document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('[data-current-year]').forEach(element => {
    element.textContent = String(new Date().getFullYear());
  });
});
"""

    files["assets/js/api.js"] = """
'use strict';

const API_BASE = '/api';

async function apiRequest(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers
    }
  });

  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(payload.error || `HTTP ${response.status}`);
  }

  return payload;
}

window.MedOrbitsAPI = { apiRequest };
"""

    files["index.html"] = html_page(
        "MedOrbits",
        "Education, admissions, careers and recruitment guidance."
    )

    for folder, names in [
        ("pages", PAGES),
        ("education", EDUCATION),
        ("career", CAREER),
        ("account", ACCOUNT),
        ("admin", ADMIN),
        ("legal", LEGAL)
    ]:
        for name in names:
            files[f"{folder}/{name}.html"] = html_page(
                name.replace("-", " ").title(),
                f"MedOrbits {name.replace('-', ' ')} information and services."
            )

    for name in DATA_FILES:
        files[f"assets/data/{name}.json"] = json_text({
            "version": "1.0.0",
            "updatedAt": None,
            "source": None,
            "items": []
        })

    files["assets/data/schema.json"] = json_text({
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "$id": "https://medorbits.in/schemas/catalog.schema.json",
        "title": "MedOrbits Catalogue",
        "type": "object",
        "required": ["version", "items"],
        "properties": {
            "version": {"type": "string"},
            "updatedAt": {"type": ["string", "null"], "format": "date-time"},
            "source": {"type": ["string", "null"]},
            "items": {"type": "array", "items": {"type": "object"}}
        },
        "additionalProperties": False
    })

    files["database/schema.sql"] = """
CREATE DATABASE IF NOT EXISTS medorbits
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE medorbits;

CREATE TABLE IF NOT EXISTS users (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(254) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  status ENUM('pending','active','suspended') NOT NULL DEFAULT 'pending',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS courses (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(160) NOT NULL UNIQUE,
  title VARCHAR(255) NOT NULL,
  category VARCHAR(100),
  description TEXT,
  status ENUM('draft','published','archived') NOT NULL DEFAULT 'draft',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS applications (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  reference_code VARCHAR(64) NOT NULL UNIQUE,
  application_type VARCHAR(100) NOT NULL,
  status ENUM('draft','submitted','under_review','approved','rejected')
    NOT NULL DEFAULT 'draft',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_applications_user
    FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  actor_user_id BIGINT UNSIGNED NULL,
  action VARCHAR(120) NOT NULL,
  resource_type VARCHAR(120),
  resource_id VARCHAR(120),
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_audit_created (created_at),
  CONSTRAINT fk_audit_actor
    FOREIGN KEY (actor_user_id) REFERENCES users(id)
);
"""

    files["java/pom.xml"] = """<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0"
 xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
 xsi:schemaLocation="http://maven.apache.org/POM/4.0.0
 https://maven.apache.org/xsd/maven-4.0.0.xsd">
  <modelVersion>4.0.0</modelVersion>
  <groupId>in.medorbits</groupId>
  <artifactId>medorbits-core</artifactId>
  <version>1.0.0</version>
  <properties>
    <maven.compiler.release>17</maven.compiler.release>
    <project.build.sourceEncoding>UTF-8</project.build.sourceEncoding>
  </properties>
</project>
"""

    files["java/src/main/java/in/medorbits/core/PlatformInfo.java"] = """
package in.medorbits.core;

public final class PlatformInfo {
    private PlatformInfo() {}

    public static String applicationName() {
        return "MedOrbits";
    }

    public static String version() {
        return "1.0.0";
    }

    public static void main(String[] args) {
        System.out.println(applicationName() + " " + version());
    }
}
"""

    files["public/robots.txt"] = """
User-agent: *
Allow: /
Disallow: /admin/
Disallow: /account/
"""

    files["public/manifest.json"] = json_text({
        "name": "MedOrbits",
        "short_name": "MedOrbits",
        "start_url": "/",
        "display": "standalone",
        "background_color": "#f4eee7",
        "theme_color": "#40172b"
    })

    files["public/security.txt"] = """
Contact: mailto:security@medorbits.in
Preferred-Languages: en, hi
"""

    files["README.md"] = """
# MedOrbits

Education · Admissions · Careers · Recruitment

## Technology

- Frontend: HTML, CSS and JavaScript
- Backend: Node.js and Express
- Database: MySQL
- Additional module: Java 17
- Public data: JSON with JSON Schema
- Automation: GitHub Actions

## Setup

1. Install Node.js 20 or later.
2. Copy `.env.example` to `.env`.
3. Configure database credentials.
4. Create the MySQL database and apply `database/schema.sql`.
5. Run `npm install`.
6. Run `npm start`.

## API

Health endpoint: `/api/health`

## Important

The generated project is a starter implementation. Authentication,
payments, private document workflows, authorization, email delivery,
and production integrations must be implemented and tested before use.

Never commit `.env`, private applicant documents, passwords, or API keys.
"""

    files["docs/ARCHITECTURE.md"] = """
# Architecture

Browser → HTML/CSS/JavaScript → Express API → Controllers
→ Services → Repositories → MySQL.

Public catalogues are stored in assets/data.
Private user documents belong in protected storage, never public assets.

Java is scaffolded as a separate module and is not automatically
connected to the Node.js application.
"""

    files["SECURITY.md"] = """
# Security policy

- Never commit secrets or real environment files.
- Use parameterized database queries.
- Require server-side authentication and authorization for private records.
- Verify payment webhooks before processing payments.
- Validate file type, size and ownership on uploads.
- Keep private applicant documents outside the public web root.
- Review dependency audit results before deployment.
- Do not deploy scaffolded authentication or payment placeholders as production features.
"""

    files[".github/workflows/ci.yml"] = """
name: MedOrbits CI

on:
  push:
  pull_request:

jobs:
  validate:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: npm
      - run: npm install --ignore-scripts
      - run: npm run check
      - run: npm test
"""

    files["Dockerfile"] = """
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev
COPY . .
ENV NODE_ENV=production
EXPOSE 3000
CMD ["node", "server.js"]
"""

    files["docker-compose.yml"] = """
services:
  app:
    build: .
    ports:
      - "3000:3000"
    env_file:
      - .env
    depends_on:
      - db

  db:
    image: mysql:8.4
    restart: unless-stopped
    environment:
      MYSQL_DATABASE: ${DB_NAME:-medorbits}
      MYSQL_USER: ${DB_USER:-medorbits_app}
      MYSQL_PASSWORD: ${DB_PASSWORD:?Set DB_PASSWORD in .env}
      MYSQL_ROOT_PASSWORD: ${DB_ROOT_PASSWORD:?Set DB_ROOT_PASSWORD in .env}
    volumes:
      - medorbits_mysql:/var/lib/mysql

volumes:
  medorbits_mysql:
"""

    files["tests/unit/project.test.js"] = """
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

test('MedOrbits application identity is defined', () => {
  assert.equal(typeof process.env.NODE_ENV, 'string');
});
"""

    files[".gitkeep"] = ""

    return files


def html_page(title, description):
    safe_title = title.replace("&", "&amp;").replace("<", "&lt;")
    safe_description = description.replace("&", "&amp;").replace("<", "&lt;")

    return f"""<!doctype html>
<html lang="en-IN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="description" content="{safe_description}">
  <meta name="theme-color" content="#24101f">
  <title>{safe_title} | MedOrbits</title>
  <link rel="stylesheet" href="/assets/css/design-system.css">
  <script defer src="/assets/js/app.js"></script>
</head>
<body>
  <header class="site-header">
    <div class="container">
      <a class="brand" href="/">MEDORBITS</a>
    </div>
  </header>
  <main class="container" style="padding-block:48px">
    <section class="card">
      <p class="brand">MEDORBITS · EDUCATION · CAREERS</p>
      <h1>{safe_title}</h1>
      <p>{safe_description}</p>
      <a class="button" href="/">Explore MedOrbits</a>
    </section>
  </main>
  <footer class="container" style="padding-block:24px">
    <small>© <span data-current-year></span> MedOrbits</small>
  </footer>
</body>
</html>
"""


def safe_destination(root, relative):
    path = (root / relative).resolve()

    if path != root and root not in path.parents:
        raise ValueError(f"Unsafe path: {relative}")

    return path


def backup_file(root, source, backup_root):
    relative = source.relative_to(root)
    destination = backup_root / relative
    destination.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(source, destination)


def main():
    parser = argparse.ArgumentParser(
        description="Build and expand the MedOrbits repository."
    )

    parser.add_argument(
        "--root",
        default=str(Path(__file__).resolve().parent),
        help="Repository root directory"
    )

    parser.add_argument(
        "--overwrite",
        action="store_true",
        help="Back up and replace generated files"
    )

    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Preview without writing files"
    )

    parser.add_argument(
        "--install",
        action="store_true",
        help="Run npm install after generating files"
    )

    args = parser.parse_args()

    root = Path(args.root).expanduser().resolve()
    root.mkdir(parents=True, exist_ok=True)

    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    backup_root = root / "ROOT_BACKUPS" / timestamp

    generated = build_files()
    for data_name in DATA_FILES:
        generated[f"assets/data/{data_name}.schema.json"] = json_text({
            "$schema": "https://json-schema.org/draft/2020-12/schema",
            "title": f"{data_name.title()} catalogue",
            "type": "object",
            "required": ["version", "items"],
            "properties": {
                "version": {"type": "string"},
                "updatedAt": {"type": ["string", "null"]},
                "source": {"type": ["string", "null"]},
                "items": {"type": "array", "items": {"type": "object"}}
            }
        })

    created = []
    skipped = []
    replaced = []
    errors = []

    print("\nMEDORBITS AUTO BUILDER", VERSION)
    print("ROOT:", root)
    print("MODE:", "DRY RUN" if args.dry_run else
          "OVERWRITE WITH BACKUP" if args.overwrite else "SAFE CREATE")
    print("-" * 55)

    for directory in DIRECTORIES:
        try:
            destination = safe_destination(root, directory)

            if args.dry_run:
                continue

            destination.mkdir(parents=True, exist_ok=True)

        except Exception as exc:
            errors.append(f"Directory {directory}: {exc}")

    for relative, content in generated.items():
        try:
            destination = safe_destination(root, relative)

            if destination.exists():
                if not args.overwrite:
                    skipped.append(relative)
                    continue

                if destination.is_symlink():
                    errors.append(f"Refusing to overwrite symlink: {relative}")
                    continue

                if args.dry_run:
                    replaced.append(relative)
                    continue

                backup_file(root, destination, backup_root)
                replaced.append(relative)

            elif args.dry_run:
                created.append(relative)
                continue
            else:
                created.append(relative)

            if not args.dry_run:
                destination.parent.mkdir(parents=True, exist_ok=True)
                destination.write_text(content, encoding="utf-8")

        except Exception as exc:
            errors.append(f"File {relative}: {exc}")

    if not args.dry_run:
        for directory in [
            "storage/private", "storage/temp", "storage/logs"
        ]:
            (root / directory / ".gitkeep").touch(exist_ok=True)

        report = {
            "builder_version": VERSION,
            "generated_at": datetime.now().isoformat(),
            "root": str(root),
            "created": created,
            "replaced": replaced,
            "skipped": skipped,
            "errors": errors
        }

        report_path = root / "ROOT_BUILD_REPORT.json"
        report_path.write_text(
            json.dumps(report, indent=2),
            encoding="utf-8"
        )

        if args.overwrite and replaced:
            print("Backups:", backup_root)

    print("\nBUILD SUMMARY")
    print("Created:", len(created))
    print("Replaced:", len(replaced))
    print("Preserved:", len(skipped))
    print("Errors:", len(errors))

    if errors:
        print("\nERROR DETAILS")
        for error in errors:
            print("-", error)

    if args.install and not args.dry_run:
        if not (root / "package.json").exists():
            print("Cannot install: package.json missing.")
        else:
            print("\nRunning npm install...")
            result = subprocess.run(
                ["npm", "install"],
                cwd=root,
                check=False
            )
            if result.returncode:
                print("npm install failed:", result.returncode)

    print("\nBuild report: ROOT_BUILD_REPORT.json")
    print("Next: inspect generated files, configure .env,")
    print("install dependencies and run tests.")

    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
