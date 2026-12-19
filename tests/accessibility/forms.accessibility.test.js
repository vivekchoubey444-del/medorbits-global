/**
 * MedOrbits -- Form Accessibility Tests
 *
 * File: tests/accessibility/forms.accessibility.test.js
 * Runtime: Node.js >= 22.19
 * Test runner: Node.js built-in test runner
 * Module format: ES Modules
 *
 * Static checks:
 *   node --test tests/accessibility/forms.accessibility.test.js
 *
 * Optional browser checks:
 *   npm install --save-dev playwright
 *   npx playwright install chromium
 *
 * Example:
 *   ACCESSIBILITY_BASE_URL=http://127.0.0.1:3000 \
 *   ACCESSIBILITY_ROUTES=/,/contact,/login,/register \
 *   ACCESSIBILITY_REQUIRE_BROWSER=true \
 *   node --test tests/accessibility/forms.accessibility.test.js
 *
 * Optional:
 *   ACCESSIBILITY_HTML_DIR=.
 *
 * Validates:
 *   - Form control accessible names.
 *   - Label associations.
 *   - Duplicate HTML IDs.
 *   - ARIA reference integrity.
 *   - Required-field semantics.
 *   - Input type validity.
 *   - Submit controls.
 *   - Error and help descriptions.
 *   - Fieldset and legend relationships.
 *
 * Limitations:
 *   - Static HTML analysis is heuristic, not a complete HTML parser.
 *   - Browser checks inspect selected form semantics, not every WCAG
 *     2.2 criterion or assistive-technology behavior.
 *   - Dynamic forms and custom widgets require additional testing.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ROOT_DIR = path.resolve(__dirname, '../..');

const TIMEOUT_MS = 20_000;

const IGNORE_DIRS = new Set([
  '.git',
  'node_modules',
  'coverage',
  'dist',
  'build',
  '.next',
  '.cache',
  'vendor',
  'tests',
]);

const HTML_EXTENSIONS = new Set([
  '.html',
  '.htm',
]);

const VALID_INPUT_TYPES = new Set([
  'text',
  'search',
  'email',
  'url',
  'tel',
  'password',
  'date',
  'datetime-local',
  'month',
  'week',
  'time',
  'number',
  'range',
  'color',
  'checkbox',
  'radio',
  'file',
  'submit',
  'image',
  'reset',
  'button',
  'hidden',
]);

/**
 * Resolve an environment-supplied directory safely.
 *
 * @param {string} value
 * @param {string} label
 * @returns {string}
 */
function resolveInsideRoot(value, label) {
  const resolved = path.resolve(ROOT_DIR, value);
  const relative = path.relative(ROOT_DIR, resolved);

  if (
    relative === '..' ||
    relative.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relative)
  ) {
    throw new Error(
      `${label} must be inside the repository root.`,
    );
  }

  return resolved;
}

const HTML_DIR = resolveInsideRoot(
  process.env.ACCESSIBILITY_HTML_DIR || '.',
  'ACCESSIBILITY_HTML_DIR',
);

const BASE_URL = (
  process.env.ACCESSIBILITY_BASE_URL || ''
).replace(/\/+$/, '');

const ROUTES = (
  process.env.ACCESSIBILITY_ROUTES || '/'
)
  .split(',')
  .map((route) => route.trim())
  .filter(Boolean);

const REQUIRE_BROWSER =
  process.env.ACCESSIBILITY_REQUIRE_BROWSER === 'true';

/**
 * Recursively discover HTML files.
 *
 * Symbolic links are intentionally not followed.
 *
 * @param {string} directory
 * @param {string[]} results
 * @returns {string[]}
 */
function walkHtmlFiles(directory, results = []) {
  if (!fs.existsSync(directory)) {
    return results;
  }

  let entries;

  try {
    entries = fs.readdirSync(directory, {
      withFileTypes: true,
    });
  } catch (error) {
    throw new Error(
      `Unable to inspect HTML directory "${directory}": ${error.message}`,
    );
  }

  for (const entry of entries) {
    if (entry.isSymbolicLink()) {
      continue;
    }

    const fullPath = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      if (!IGNORE_DIRS.has(entry.name)) {
        walkHtmlFiles(fullPath, results);
      }

      continue;
    }

    if (
      entry.isFile() &&
      HTML_EXTENSIONS.has(
        path.extname(entry.name).toLowerCase(),
      )
    ) {
      results.push(fullPath);
    }
  }

  return results;
}

/**
 * Return discovered HTML files.
 *
 * @returns {string[]}
 */
function getFiles() {
  return walkHtmlFiles(HTML_DIR).sort();
}

/**
 * Convert a filesystem path to a repository-relative path.
 *
 * @param {string} filePath
 * @returns {string}
 */
function relativePath(filePath) {
  return path
    .relative(ROOT_DIR, filePath)
    .split(path.sep)
    .join('/');
}

/**
 * Decode common HTML entities.
 *
 * This is a limited decoder, not a complete HTML entity parser.
 *
 * @param {string} value
 * @returns {string}
 */
function decodeHtmlEntities(value) {
  const namedEntities = {
    amp: '&',
    apos: "'",
    gt: '>',
    lt: '<',
    nbsp: '\u00a0',
    quot: '"',
  };

  return value.replace(
    /&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,
    (entity, reference) => {
      if (
        reference.startsWith('#x') ||
        reference.startsWith('#X')
      ) {
        const codePoint = Number.parseInt(
          reference.slice(2),
          16,
        );

        if (
          Number.isInteger(codePoint) &&
          codePoint >= 0 &&
          codePoint <= 0x10ffff &&
          !(codePoint >= 0xd800 && codePoint <= 0xdfff)
        ) {
          return String.fromCodePoint(codePoint);
        }

        return '\uFFFD';
      }

      if (reference.startsWith('#')) {
        const codePoint = Number.parseInt(
          reference.slice(1),
          10,
        );

        if (
          Number.isInteger(codePoint) &&
          codePoint >= 0 &&
          codePoint <= 0x10ffff &&
          !(codePoint >= 0xd800 && codePoint <= 0xdfff)
        ) {
          return String.fromCodePoint(codePoint);
        }

        return '\uFFFD';
      }

      return (
        namedEntities[reference.toLowerCase()] ?? entity
      );
    },
  );
}

/**
 * Remove comments and raw-text elements before static scanning.
 *
 * @param {string} html
 * @returns {string}
 */
function prepareHtml(html) {
  return html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(
      /<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,
      '',
    );
}

/**
 * Parse HTML attributes.
 *
 * Supports double-quoted, single-quoted, and unquoted values.
 *
 * @param {string} attributeText
 * @returns {Map<string,string>}
 */
function parseAttributes(attributeText) {
  const attributes = new Map();

  const pattern =
    /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

  let match;

  while ((match = pattern.exec(attributeText)) !== null) {
    const name = match[1].toLowerCase();

    const value = decodeHtmlEntities(
      match[2] ?? match[3] ?? match[4] ?? '',
    );

    if (!attributes.has(name)) {
      attributes.set(name, value);
    }
  }

  return attributes;
}

/**
 * Extract simple paired HTML elements.
 *
 * This scanner does not support arbitrary nested instances of
 * the same tag and must not be treated as a full HTML parser.
 *
 * @param {string} html
 * @param {string} tagName
 * @returns {Array<object>}
 */
function extractElements(html, tagName) {
  const results = [];

  const safeTag = tagName.replace(
    /[.*+?^${}()|[\]\\]/g,
    '\\$&',
  );

  const pattern = new RegExp(
    `<${safeTag}\\b([^>]*?)(?:\\/\\s*>|>([\\s\\S]*?)<\\/${safeTag}\\s*>)`,
    'gi',
  );

  let match;

  while ((match = pattern.exec(html)) !== null) {
    results.push({
      attributes: parseAttributes(match[1] ?? ''),
      innerHtml: match[2] ?? '',
      source: match[0],
    });
  }

  return results;
}

/**
 * Extract input elements.
 *
 * @param {string} html
 * @returns {Array<object>}
 */
function extractInputs(html) {
  const results = [];

  const pattern = /<input\b([^>]*)>/gi;

  let match;

  while ((match = pattern.exec(html)) !== null) {
    results.push({
      attributes: parseAttributes(match[1]),
      source: match[0],
    });
  }

  return results;
}

/**
 * Extract readable text from a limited HTML fragment.
 *
 * @param {string} html
 * @returns {string}
 */
function extractText(html) {
  return decodeHtmlEntities(
    html
      .replace(
        /<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,
        '',
      )
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim(),
  );
}

/**
 * Count HTML IDs.
 *
 * @param {string} html
 * @returns {Map<string,number>}
 */
function getIdCounts(html) {
  const counts = new Map();

  const pattern =
    /\bid\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;

  let match;

  while ((match = pattern.exec(html)) !== null) {
    const id = decodeHtmlEntities(
      match[1] ?? match[2] ?? match[3] ?? '',
    );

    if (!id) {
      continue;
    }

    counts.set(id, (counts.get(id) || 0) + 1);
  }

  return counts;
}

/**
 * Extract label information.
 *
 * @param {string} html
 * @returns {Array<object>}
 */
function getLabelTargets(html) {
  return extractElements(html, 'label').map((label) => ({
    target: label.attributes.get('for'),
    text: extractText(label.innerHtml),
    attributes: label.attributes,
    innerHtml: label.innerHtml,
  }));
}

/**
 * Determine whether a control has an explicitly associated label.
 *
 * @param {Map<string,string>} attributes
 * @param {Array<object>} labels
 * @returns {boolean}
 */
function hasAssociatedExplicitLabel(attributes, labels) {
  const id = attributes.get('id');

  return Boolean(
    id &&
    labels.some(
      (label) =>
        label.target === id &&
        label.text.trim(),
    ),
  );
}

/**
 * Validate ARIA ID references.
 *
 * @param {string} value
 * @param {Set<string>} ids
 * @returns {{valid:boolean,missing:string[]}}
 */
function validateIdReferences(value, ids) {
  const references = (value || '')
    .split(/\s+/)
    .filter(Boolean);

  if (references.length === 0) {
    return {
      valid: false,
      missing: [],
    };
  }

  const missing = references.filter(
    (id) => !ids.has(id),
  );

  return {
    valid: missing.length === 0,
    missing,
  };
}

/**
 * Check for an accessible name.
 *
 * @param {Map<string,string>} attributes
 * @param {Array<object>} labels
 * @param {Set<string>} ids
 * @returns {boolean}
 */
function hasAccessibleName(attributes, labels, ids) {
  if (
    attributes.get('aria-label')?.trim()
  ) {
    return true;
  }

  const labelledBy = validateIdReferences(
    attributes.get('aria-labelledby'),
    ids,
  );

  if (
    attributes.has('aria-labelledby') &&
    labelledBy.valid
  ) {
    return true;
  }

  if (
    hasAssociatedExplicitLabel(attributes, labels)
  ) {
    return true;
  }

  return Boolean(attributes.get('title')?.trim());
}

/**
 * Check disabled state.
 *
 * @param {Map<string,string>} attributes
 * @returns {boolean}
 */
function isDisabled(attributes) {
  return (
    attributes.has('disabled') ||
    attributes.get('aria-disabled') === 'true'
  );
}

/**
 * Determine whether an input type requires an accessible name.
 *
 * @param {Map<string,string>} attributes
 * @returns {boolean}
 */
function isLabelableInput(attributes) {
  const type = (
    attributes.get('type') || 'text'
  ).toLowerCase();

  return ![
    'hidden',
    'submit',
    'reset',
    'button',
    'image',
  ].includes(type);
}

/**
 * Extract form controls from a limited HTML fragment.
 *
 * @param {string} formHtml
 * @returns {Array<object>}
 */
function getFormControls(formHtml) {
  const controls = [];

  const pattern =
    /<(input|select|textarea|button)\b([^>]*)>/gi;

  let match;

  while ((match = pattern.exec(formHtml)) !== null) {
    controls.push({
      tag: match[1].toLowerCase(),
      attributes: parseAttributes(match[2]),
    });
  }

  return controls;
}

/**
 * Return a human-readable control identifier.
 *
 * @param {Map<string,string>} attributes
 * @returns {string}
 */
function getControlName(attributes) {
  return (
    attributes.get('name') ||
    attributes.get('id') ||
    '(unnamed)'
  );
}

/**
 * Determine required state.
 *
 * @param {Map<string,string>} attributes
 * @returns {boolean}
 */
function isRequired(attributes) {
  return (
    attributes.has('required') ||
    attributes.get('aria-required') === 'true'
  );
}

/**
 * Run static HTML form accessibility checks.
 *
 * @returns {string[]}
 */
function getSourceIssues() {
  const violations = [];

  for (const file of getFiles()) {
    const original = fs.readFileSync(file, 'utf8');
    const html = prepareHtml(original);

    const relative = relativePath(file);
    const idCounts = getIdCounts(html);
    const ids = new Set(idCounts.keys());
    const labels = getLabelTargets(html);

    // Duplicate IDs.
    for (const [id, count] of idCounts.entries()) {
      if (count > 1) {
        violations.push(
          `${relative}: ID "${id}" appears ${count} times`,
        );
      }
    }

    // Label associations.
    for (const label of labels) {
      if (!label.target) {
        const nestedControl =
          /<(input|select|textarea)\b/i.test(
            label.innerHtml,
          );

        if (!nestedControl) {
          violations.push(
            `${relative}: label is not associated with a form control`,
          );
        }

        if (
          !label.text.trim() &&
          !nestedControl
        ) {
          violations.push(
            `${relative}: label has no detectable text`,
          );
        }

        continue;
      }

      if (!ids.has(label.target)) {
        violations.push(
          `${relative}: label for="${label.target}" references no existing ID`,
        );
      }

      if (!label.text.trim()) {
        violations.push(
          `${relative}: label for="${label.target}" has no detectable text`,
        );
      }
    }

    const controls = [
      ...extractInputs(html).map((item) => ({
        tag: 'input',
        attributes: item.attributes,
      })),

      ...extractElements(html, 'select').map((item) => ({
        tag: 'select',
        attributes: item.attributes,
      })),

      ...extractElements(html, 'textarea').map((item) => ({
        tag: 'textarea',
        attributes: item.attributes,
      })),
    ];

    for (const control of controls) {
      const { tag, attributes } = control;

      if (
        (
          tag === 'input' &&
          !isLabelableInput(attributes)
        ) ||
        isDisabled(attributes)
      ) {
        continue;
      }

      if (!hasAccessibleName(attributes, labels, ids)) {
        violations.push(
          `${relative}: ${tag} "${getControlName(attributes)}" has no detectable accessible name`,
        );
      }

      if (
        attributes.has('required') &&
        attributes.get('aria-required') === 'false'
      ) {
        violations.push(
          `${relative}: required ${tag} "${getControlName(attributes)}" contradicts aria-required="false"`,
        );
      }

      const describedBy = attributes.get(
        'aria-describedby',
      );

      if (describedBy) {
        const result = validateIdReferences(
          describedBy,
          ids,
        );

        for (const id of result.missing) {
          violations.push(
            `${relative}: aria-describedby on "${getControlName(attributes)}" references missing ID "${id}"`,
          );
        }
      }

      const labelledBy = attributes.get(
        'aria-labelledby',
      );

      if (labelledBy) {
        const result = validateIdReferences(
          labelledBy,
          ids,
        );

        for (const id of result.missing) {
          violations.push(
            `${relative}: aria-labelledby on "${getControlName(attributes)}" references missing ID "${id}"`,
          );
        }
      }

      if (
        attributes.get('aria-invalid') === 'true' &&
        !describedBy
      ) {
        violations.push(
          `${relative}: invalid field "${getControlName(attributes)}" has no aria-describedby error/help reference`,
        );
      }
    }

    // Input type validation.
    for (const input of extractInputs(html)) {
      const type = (
        input.attributes.get('type') || 'text'
      ).toLowerCase();

      if (!VALID_INPUT_TYPES.has(type)) {
        violations.push(
          `${relative}: input "${getControlName(input.attributes)}" has unsupported type "${type}"`,
        );
      }
    }

    // Submit controls.
    for (const form of extractElements(html, 'form')) {
      const formControls = getFormControls(
        form.innerHtml,
      );

      const hasSubmit = formControls.some(
        ({ tag, attributes }) => {
          const type = (
            attributes.get('type') || ''
          ).toLowerCase();

          if (tag === 'button') {
            return !type || type === 'submit';
          }

          return (
            tag === 'input' &&
            (
              type === 'submit' ||
              type === 'image'
            )
          );
        },
      );

      if (!hasSubmit) {
        violations.push(
          `${relative}: form has no detectable submit control`,
        );
      }
    }
  }

  return violations;
}

/**
 * Validate browser routes.
 *
 * @param {string} route
 * @param {URL} configuredBase
 * @returns {URL}
 */
function resolveBrowserRoute(route, configuredBase) {
  const url = new URL(
    route,
    `${BASE_URL}/`,
  );

  if (url.origin !== configuredBase.origin) {
    throw new Error(
      `Route must remain on the configured origin: ${route}`,
    );
  }

  return url;
}

/**
 * Return the accessible name of a browser element.
 *
 * @param {Element} element
 * @returns {string}
 */
const BROWSER_ACCESSIBLE_NAME_SCRIPT = `
  (element) => {
    const ariaLabel = element.getAttribute('aria-label');

    if (ariaLabel && ariaLabel.trim()) {
      return ariaLabel.trim();
    }

    const labelledBy = element.getAttribute('aria-labelledby');

    if (labelledBy) {
      const text = labelledBy
        .split(/\\\\s+/)
        .map((id) => document.getElementById(id)?.textContent || '')
        .join(' ')
        .trim();

      if (text) return text;
    }

    if (element.labels?.length) {
      const text = [...element.labels]
        .map((label) => label.textContent || '')
        .join(' ')
        .trim();

      if (text) return text;
    }

    return element.getAttribute('title')?.trim() || '';
  }
`;

test(
  'HTML asset directory is available for static form checks',
  (t) => {
    if (!fs.existsSync(HTML_DIR)) {
      t.skip(
        `HTML directory not found: ${HTML_DIR}`,
      );

      return;
    }

    const files = getFiles();

    if (files.length === 0) {
      t.skip(
        `No HTML files found under ${HTML_DIR}`,
      );

      return;
    }

    assert.ok(files.length > 0);
  },
);

test(
  'static form accessibility checks pass',
  (t) => {
    if (!fs.existsSync(HTML_DIR)) {
      t.skip('HTML directory is unavailable.');
      return;
    }

    const files = getFiles();

    if (files.length === 0) {
      t.skip('No HTML files found.');
      return;
    }

    const violations = getSourceIssues();

    assert.deepEqual(
      violations,
      [],
      `Static form accessibility issues:\n${violations.join('\n')}`,
    );
  },
);

test(
  'password and account email fields are reviewed for autocomplete',
  (t) => {
    if (!fs.existsSync(HTML_DIR)) {
      t.skip('HTML directory is unavailable.');
      return;
    }

    const findings = [];

    for (const file of getFiles()) {
      const html = prepareHtml(
        fs.readFileSync(file, 'utf8'),
      );

      for (const input of extractInputs(html)) {
        const attributes = input.attributes;

        const type = (
          attributes.get('type') || 'text'
        ).toLowerCase();

        const autocomplete = (
          attributes.get('autocomplete') || ''
        ).toLowerCase();

        const identity = [
          file,
          attributes.get('name') || '',
          attributes.get('id') || '',
        ].join(' ');

        if (
          type === 'password' &&
          !autocomplete &&
          /login|sign.?in|register|signup|account|password/i.test(
            identity,
          )
        ) {
          findings.push(
            `${relativePath(file)}: password field "${getControlName(attributes)}" should be reviewed for an appropriate autocomplete token`,
          );
        }

        if (
          type === 'email' &&
          !autocomplete &&
          /login|sign.?in|register|signup|account|profile/i.test(
            identity,
          )
        ) {
          findings.push(
            `${relativePath(file)}: account email field "${getControlName(attributes)}" should be reviewed for autocomplete`,
          );
        }
      }
    }

    if (findings.length > 0) {
      t.diagnostic(
        `Autocomplete review findings:\n${findings.join('\n')}`,
      );
    }
  },
);

test(
  'rendered forms expose accessible names, error descriptions, and submit controls',
  async (t) => {
    if (!BASE_URL) {
      if (REQUIRE_BROWSER) {
        assert.fail(
          'ACCESSIBILITY_REQUIRE_BROWSER=true requires ACCESSIBILITY_BASE_URL.',
        );
      }

      t.skip(
        'Set ACCESSIBILITY_BASE_URL to enable browser-based checks.',
      );

      return;
    }

    let configuredBase;

    try {
      configuredBase = new URL(BASE_URL);
    } catch {
      assert.fail(
        `ACCESSIBILITY_BASE_URL is not a valid URL: ${BASE_URL}`,
      );
    }

    if (
      !['http:', 'https:'].includes(
        configuredBase.protocol,
      )
    ) {
      assert.fail(
        'ACCESSIBILITY_BASE_URL must use HTTP or HTTPS.',
      );
    }

    if (ROUTES.length === 0) {
      assert.fail(
        'ACCESSIBILITY_ROUTES must contain at least one route.',
      );
    }

    let chromium;

    try {
      ({ chromium } = await import('playwright'));
    } catch (error) {
      if (REQUIRE_BROWSER) {
        assert.fail(
          'Playwright is required. Install it with ' +
          '`npm install --save-dev playwright` and ' +
          '`npx playwright install chromium`. ' +
          `Details: ${error.message}`,
        );
      }

      t.skip(
        'Playwright is not installed; static checks remain available.',
      );

      return;
    }

    const browser = await chromium.launch({
      headless: true,
    });

    try {
      for (const route of ROUTES) {
        await t.test(
          `form accessibility: ${route}`,
          async () => {
            const url = resolveBrowserRoute(
              route,
              configuredBase,
            );

            const page = await browser.newPage();

            try {
              const response = await page.goto(
                url.href,
                {
                  waitUntil: 'networkidle',
                  timeout: TIMEOUT_MS,
                },
              );

              assert.ok(
                response,
                `No navigation response received for ${route}`,
              );

              assert.ok(
                response.status() < 400,
                `HTTP ${response.status()} returned for ${route}`,
              );

              const results = await page.evaluate(
                (accessibleNameScript) => {
                  const accessibleName = new Function(
                    `return (${accessibleNameScript})`,
                  )();

                  const violations = [];

                  const forms = [
                    ...document.querySelectorAll('form'),
                  ];

                  for (const form of forms) {
                    const controls = [
                      ...form.querySelectorAll(
                        'input, select, textarea',
                      ),
                    ];

                    for (const control of controls) {
                      const type = (
                        control.getAttribute('type') ||
                        'text'
                      ).toLowerCase();

                      if (
                        [
                          'hidden',
                          'submit',
                          'reset',
                          'button',
                          'image',
                        ].includes(type) ||
                        control.disabled
                      ) {
                        continue;
                      }

                      if (!accessibleName(control)) {
                        violations.push({
                          type: 'missing-accessible-name',
                          tag: control.tagName,
                          inputType: type,
                          id: control.id || null,
                          name: control.getAttribute('name'),
                        });
                      }

                      if (
                        control.required &&
                        control.getAttribute('aria-required') === 'false'
                      ) {
                        violations.push({
                          type: 'contradictory-required-state',
                          id: control.id || null,
                          name: control.getAttribute('name'),
                        });
                      }

                      const describedBy = (
                        control.getAttribute('aria-describedby') || ''
                      )
                        .split(/\s+/)
                        .filter(Boolean);

                      const missingDescriptions =
                        describedBy.filter(
                          (id) =>
                            !document.getElementById(id),
                        );

                      if (
                        missingDescriptions.length > 0
                      ) {
                        violations.push({
                          type: 'broken-error-or-help-description',
                          id: control.id || null,
                          missingIds: missingDescriptions,
                        });
                      }

                      if (
                        control.getAttribute('aria-invalid') === 'true'
                      ) {
                        if (describedBy.length === 0) {
                          violations.push({
                            type: 'missing-error-description',
                            id: control.id || null,
                            name: control.getAttribute('name'),
                          });
                        } else {
                          const descriptionText =
                            describedBy
                              .map(
                                (id) =>
                                  document.getElementById(id)
                                    ?.textContent || '',
                              )
                              .join(' ')
                              .trim();

                          if (!descriptionText) {
                            violations.push({
                              type: 'empty-error-description',
                              id: control.id || null,
                              name: control.getAttribute('name'),
                            });
                          }
                        }
                      }
                    }

                    const submitButtons = [
                      ...form.querySelectorAll(
                        'button:not([type]), button[type="submit"], input[type="submit"], input[type="image"]',
                      ),
                    ];

                    if (submitButtons.length === 0) {
                      violations.push({
                        type: 'missing-submit-control',
                        formId: form.id || null,
                      });
                    }

                    for (const button of submitButtons) {
                      const type = (
                        button.getAttribute('type') ||
                        'submit'
                      ).toLowerCase();

                      if (type === 'image') {
                        if (
                          !button.getAttribute('alt')?.trim() &&
                          !button.getAttribute('aria-label')?.trim()
                        ) {
                          violations.push({
                            type: 'unnamed-image-submit',
                            formId: form.id || null,
                          });
                        }

                        continue;
                      }

                      const name =
                        accessibleName(button) ||
                        (
                          button.innerText ||
                          button.value ||
                          ''
                        ).trim();

                      if (!name) {
                        violations.push({
                          type: 'unnamed-submit-button',
                          formId: form.id || null,
                        });
                      }
                    }

                    for (
                      const fieldset of form.querySelectorAll(
                        'fieldset',
                      )
                    ) {
                      const legend = fieldset.querySelector(
                        ':scope > legend',
                      );

                      if (!legend?.textContent.trim()) {
                        violations.push({
                          type: 'fieldset-missing-legend',
                          formId: form.id || null,
                        });
                      }
                    }
                  }

                  return {
                    formCount: forms.length,
                    violations,
                  };
                },
                BROWSER_ACCESSIBLE_NAME_SCRIPT,
              );

              if (results.formCount === 0) {
                return;
              }

              assert.deepEqual(
                results.violations,
                [],
                `Form accessibility violations on ${route}:\n` +
                JSON.stringify(
                  results.violations,
                  null,
                  2,
                ),
              );
            } finally {
              await page.close();
            }
          },
        );
      }
    } finally {
      await browser.close();
    }
  },
);
