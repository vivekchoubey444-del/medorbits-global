# MedOrbits — VS Code Snippets

**Directory:** `.vscode/snippets/`  
**Project:** MedOrbits  
**Documentation Version:** 1.0.0  
**Status:** Maintained

—

## 1. Purpose

This directory contains reusable Visual Studio Code snippets designed to improve development speed, consistency, and code quality across the MedOrbits repository.

Snippets provide predefined code templates for frequently used structures, including:

- JavaScript and TypeScript
- HTML and CSS
- JSON and YAML
- Node.js and API development
- React and frontend components
- Python scripts
- Testing and validation
- GitHub Actions and CI/CD
- Documentation and configuration

The snippets are intended to reduce repetitive typing while maintaining consistent project conventions.

## 2. Directory Structure

Organize snippet files by language or development purpose.

```text
.vscode/
└── snippets/
    ├── README.md
    ├── javascript.json
    ├── javascriptreact.json
    ├── typescript.json
    ├── typescriptreact.json
    ├── html.json
    ├── css.json
    ├── scss.json
    ├── json.json
    ├── jsonc.json
    ├── yaml.json
    ├── python.json
    ├── markdown.json
    ├── shellscript.json
    └── snippets.code-snippets
```

Only add snippet files when they provide useful, maintained templates.

## 3. How to Use Snippets

1. Open the MedOrbits repository in Visual Studio Code.
2. Open a file matching the snippet language.
3. Start typing a snippet’s prefix.
4. Select the suggested snippet from IntelliSense.
5. Press `Tab` to move through editable placeholders.
6. Replace placeholder values with the appropriate implementation.

You can also open the Command Palette:

`Ctrl + Shift + P` (Windows/Linux)

`Cmd + Shift + P` (macOS)

Search for:

`Insert Snippet`

Select the snippet you want to insert.

## 4. Snippet File Format

VS Code snippets use JSON or JSONC definitions.

Example:

```json
{
  “MedOrbits JavaScript Module”: {
    “prefix”: “mo-module”,
    “body”: [
      “/**”,
      “ * MedOrbits — ${1:Module Name}”,
      “ * File: ${2:filename.js}”,
      “ * Purpose: ${3:Describe the module purpose}”,
      “ */“,
      “”,
      “export function ${4:functionName}() {“,
      “  ${0:// Implementation}”,
      “}”
    ],
    “description”: “Create a documented MedOrbits JavaScript module”
  }
}
```

### Supported fields

| Field | Purpose |
|—|—|
| `prefix` | Text used to trigger the snippet |
| `body` | Code inserted by the snippet |
| `description` | Explains the snippet |
| `scope` | Restricts the snippet to specified languages |

## 5. Placeholder Standards

Use numbered placeholders for editable values.

| Syntax | Meaning |
|—|—|
| `${1:name}` | First editable placeholder |
| `${2:value}` | Second editable placeholder |
| `${0}` | Final cursor position |
| `$TM_FILENAME` | Current filename |
| `$TM_FILENAME_BASE` | Filename without extension |
| `$CURRENT_YEAR` | Current year |
| `$CURRENT_MONTH` | Current month |
| `$CURRENT_DATE` | Current date |
| `$CURRENT_LINE` | Current line |

Keep placeholder names descriptive and meaningful.

## 6. Naming Conventions

Use consistent prefixes to make snippets discoverable.

| Prefix | Category |
|—|—|
| `mo-` | General MedOrbits snippets |
| `mo-api-` | API and backend |
| `mo-ui-` | Frontend and UI |
| `mo-auth-` | Authentication |
| `mo-db-` | Database |
| `mo-test-` | Testing |
| `mo-sec-` | Security |
| `mo-ci-` | CI/CD |
| `mo-doc-` | Documentation |
| `mo-config-` | Configuration |

Avoid duplicate prefixes and unclear snippet names.

## 7. Development Standards

Every new snippet should follow these requirements:

- Use valid JSON or JSONC syntax.
- Include a meaningful description.
- Use a short, unique prefix.
- Use numbered placeholders where customization is expected.
- Follow the relevant language’s formatting conventions.
- Prefer secure and maintainable implementation patterns.
- Avoid deprecated APIs and unsafe defaults.
- Do not include hardcoded credentials, tokens, passwords, or private keys.
- Avoid unnecessary dependencies.
- Keep snippets compatible with the repository’s supported runtimes.

## 8. Security Requirements

Snippets are templates, not a substitute for application-level security review.

Never include:

- Real API keys or access tokens.
- Database passwords.
- Private certificates or signing keys.
- Production user information.
- Session secrets.
- Hardcoded administrative credentials.

For environment variables, use placeholders and reference the project’s environment configuration.

Example:

```javascript
const apiKey = process.env.API_KEY;

if (!apiKey) {
  throw new Error(“API_KEY is not configured.”);
}
```

## 9. Validation

Before committing a snippet file:

1. Confirm that its JSON or JSONC syntax is valid.
2. Check that snippet prefixes are unique within the relevant scope.
3. Confirm that placeholders work correctly in VS Code.
4. Test insertion in the intended language.
5. Review the generated code for security and correctness.

Example JSON validation:

```bash
node -e “
const fs = require(‘node:fs’);
const file = process.argv[1];
JSON.parse(fs.readFileSync(file, ‘utf8’));
console.log(‘Snippet JSON is valid:’, file);
“ .vscode/snippets/javascript.json
```

Note: JSONC files may contain comments and trailing commas, so use a JSONC-aware validator rather than `JSON.parse()`.

## 10. Contribution Guidelines

When adding or updating snippets:

1. Identify the correct language or category file.
2. Follow the established prefix convention.
3. Provide a descriptive snippet name.
4. Include a useful description.
5. Validate syntax and test insertion.
6. Update this README if the directory structure or conventions change.
7. Submit changes through the normal repository review process.

Do not add snippets that duplicate existing functionality without a clear reason.

## 11. Maintenance

Review snippets periodically for:

- Deprecated language features.
- Outdated framework conventions.
- Security weaknesses.
- Duplicate definitions.
- Invalid placeholders.
- Inconsistent formatting.
- Compatibility with supported VS Code versions.

Remove obsolete snippets only after checking repository usage and developer requirements.

## 12. Scope and Limitations

VS Code snippets:

- Generate predefined text and code templates.
- Do not execute application logic automatically.
- Do not validate generated code at runtime.
- Do not replace linting, testing, or security scanning.
- Do not guarantee compatibility with every framework version.

All inserted code remains subject to normal code review and validation.

—

## 13. Ownership

**Repository:** MedOrbits  
**Directory:** `.vscode/snippets/`  
**Documentation:** `README.md`

Maintain this directory as a reusable development resource for the MedOrbits engineering team.

—

*MedOrbits — Structured Development. Consistent Engineering. Reliable Delivery.*
