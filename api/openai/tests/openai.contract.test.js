'use strict';

/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: /api/openai/tests/openai.contract.test.js
 * Version: 4.0.0
 * Policy: MO-OPENAI-CONTRACT-001
 *
 * PURPOSE
 *   - Validate the OpenAI integration contract.
 *   - Verify essential OpenAPI specification elements.
 *   - Verify required API endpoint definitions.
 *   - Validate JSON configuration files.
 *   - Check authentication and security declarations.
 *   - Detect accidental credential exposure.
 *
 * REQUIREMENTS
 *   - Node.js >= 20
 *   - No mandatory third-party dependencies.
 *
 * EXECUTION
 *   node --test api/openai/tests/openai.contract.test.js
 *
 * =============================================================================
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const OPENAI_ROOT = path.resolve(__dirname, '..');

const FILES = Object.freeze({
  specification: path.join(OPENAI_ROOT, 'openai.yaml'),
  models: path.join(OPENAI_ROOT, 'config', 'models.config.json'),
  security: path.join(OPENAI_ROOT, 'config', 'security.config.json'),
  responses: path.join(OPENAI_ROOT, 'schemas', 'responses.schema.json'),
  readme: path.join(OPENAI_ROOT, 'README.md'),
});

const REQUIRED_ENDPOINTS = Object.freeze([
  '/v1/responses',
  '/v1/chat/completions',
  '/v1/models',
]);

const HTTP_METHODS = Object.freeze([
  'get',
  'post',
  'put',
  'patch',
  'delete',
]);

const SECRET_PATTERNS = Object.freeze([
  /sk-[A-Za-z0-9_-]{20,}/,
  /OPENAI_API_KEY\s*[:=]\s*["']sk-[^"']+["']/i,
]);

/**
 * Read a required file.
 */
function readRequiredFile(filePath, label) {
  assert.ok(
    fs.existsSync(filePath),
    `${label} is missing: ${path.relative(OPENAI_ROOT, filePath)}`
  );

  assert.ok(
    fs.statSync(filePath).isFile(),
    `${label} is not a regular file.`
  );

  return fs.readFileSync(filePath, 'utf8');
}

/**
 * Parse a JSON configuration file.
 */
function readJsonFile(filePath, label) {
  const content = readRequiredFile(filePath, label);

  let parsed;

  try {
    parsed = JSON.parse(content);
  } catch (error) {
    assert.fail(
      `${label} contains invalid JSON: ${error.message}`
    );
  }

  assert.ok(
    parsed && typeof parsed === 'object' && !Array.isArray(parsed),
    `${label} must contain a JSON object.`
  );

  return parsed;
}

/**
 * Check whether a YAML document declares a path.
 *
 * This intentionally performs lightweight textual validation.
 * Full YAML/OpenAPI validation should also run in CI using
 * a dedicated OpenAPI validator.
 */
function hasOpenApiPath(yaml, endpoint) {
  const escaped = endpoint.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  const expression = new RegExp(
    `^\\s{2}${escaped}:\\s*(?:#.*)?$`,
    'm'
  );

  return expression.test(yaml);
}

/**
 * Check whether a path contains a supported HTTP method.
 */
function hasHttpMethod(yaml, endpoint, method) {
  const escaped = endpoint.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  const expression = new RegExp(
    `^\\s{2}${escaped}:([\\s\\S]*?)(?=^\\s{2}\\/|^components:|$(?![\\s\\S]))`,
    'm'
  );

  const match = yaml.match(expression);

  if (!match) {
    return false;
  }

  const methodExpression = new RegExp(
    `^\\s{4}${method}:\\s*(?:#.*)?$`,
    'm'
  );

  return methodExpression.test(match[1]);
}

/**
 * Validate that an object does not contain obvious secret values.
 */
function assertNoExposedSecrets(value, label) {
  const serialized = JSON.stringify(value);

  for (const pattern of SECRET_PATTERNS) {
    assert.equal(
      pattern.test(serialized),
      false,
      `${label} appears to contain an exposed credential.`
    );
  }
}

/**
 * =============================================================================
 * 1. DIRECTORY AND FILE CONTRACT
 * =============================================================================
 */

test('OpenAI integration directory contains required files', () => {
  for (const [name, filePath] of Object.entries(FILES)) {
    assert.ok(
      fs.existsSync(filePath),
      `Missing required ${name} file: ${filePath}`
    );
  }
});

/**
 * =============================================================================
 * 2. OPENAPI SPECIFICATION
 * =============================================================================
 */

test('OpenAPI specification declares version 3.1.0', () => {
  const yaml = readRequiredFile(
    FILES.specification,
    'OpenAPI specification'
  );

  assert.match(
    yaml,
    /^openapi:\s*3\.1\.0\s*$/m,
    'OpenAPI specification must use version 3.1.0.'
  );
});

test('OpenAPI specification includes required metadata', () => {
  const yaml = readRequiredFile(
    FILES.specification,
    'OpenAPI specification'
  );

  assert.match(yaml, /^info:\s*$/m);
  assert.match(yaml, /^\s+title:\s*.+$/m);
  assert.match(yaml, /^\s+version:\s*.+$/m);
});

test('OpenAPI specification defines the required API paths', () => {
  const yaml = readRequiredFile(
    FILES.specification,
    'OpenAPI specification'
  );

  for (const endpoint of REQUIRED_ENDPOINTS) {
    assert.ok(
      hasOpenApiPath(yaml, endpoint),
      `Missing OpenAPI endpoint: ${endpoint}`
    );
  }
});

test('OpenAI endpoints declare their expected HTTP methods', () => {
  const yaml = readRequiredFile(
    FILES.specification,
    'OpenAPI specification'
  );

  const expectedMethods = {
    '/v1/responses': 'post',
    '/v1/chat/completions': 'post',
    '/v1/models': 'get',
  };

  for (const [endpoint, method] of Object.entries(expectedMethods)) {
    assert.ok(
      hasHttpMethod(yaml, endpoint, method),
      `${endpoint} must declare the ${method.toUpperCase()} method.`
    );
  }
});

test('OpenAPI specification declares Bearer authentication', () => {
  const yaml = readRequiredFile(
    FILES.specification,
    'OpenAPI specification'
  );

  assert.match(
    yaml,
    /^\s+type:\s*http\s*$/m,
    'HTTP authentication scheme is missing.'
  );

  assert.match(
    yaml,
    /^\s+scheme:\s*bearer\s*$/m,
    'Bearer authentication scheme is missing.'
  );
});

test('OpenAPI specification includes server configuration', () => {
  const yaml = readRequiredFile(
    FILES.specification,
    'OpenAPI specification'
  );

  assert.match(
    yaml,
    /^servers:\s*$/m,
    'OpenAPI servers declaration is missing.'
  );

  assert.match(
    yaml,
    /https:\/\/api\.openai\.com\/v1/,
    'Official OpenAI API base URL is missing.'
  );
});

/**
 * =============================================================================
 * 3. CONFIGURATION CONTRACT
 * =============================================================================
 */

test('Model configuration is valid JSON', () => {
  const models = readJsonFile(
    FILES.models,
    'Model configuration'
  );

  assertNoExposedSecrets(models, 'Model configuration');
});

test('Security configuration is valid JSON', () => {
  const security = readJsonFile(
    FILES.security,
    'Security configuration'
  );

  assertNoExposedSecrets(security, 'Security configuration');
});

test('Response schema is valid JSON Schema content', () => {
  const schema = readJsonFile(
    FILES.responses,
    'Response schema'
  );

  assert.ok(
    typeof schema.$schema === 'string',
    'Response schema must declare $schema.'
  );

  assert.ok(
    typeof schema.type === 'string' ||
    typeof schema.$ref === 'string' ||
    Array.isArray(schema.oneOf) ||
    Array.isArray(schema.anyOf),
    'Response schema must declare a valid schema structure.'
  );

  assertNoExposedSecrets(schema, 'Response schema');
});

/**
 * =============================================================================
 * 4. DOCUMENTATION CONTRACT
 * =============================================================================
 */

test('README documents the essential integration endpoints', () => {
  const readme = readRequiredFile(
    FILES.readme,
    'OpenAI README'
  );

  for (const endpoint of REQUIRED_ENDPOINTS) {
    assert.ok(
      readme.includes(endpoint),
      `README does not document ${endpoint}.`
    );
  }
});

test('README documents the required environment variables', () => {
  const readme = readRequiredFile(
    FILES.readme,
    'OpenAI README'
  );

  const requiredVariables = [
    'OPENAI_API_KEY',
    'OPENAI_MODEL',
    'OPENAI_BASE_URL',
    'OPENAI_TIMEOUT_MS',
  ];

  for (const variable of requiredVariables) {
    assert.ok(
      readme.includes(variable),
      `README does not document ${variable}.`
    );
  }
});

/**
 * =============================================================================
 * 5. SECURITY CONTRACT
 * =============================================================================
 */

test('OpenAPI specification does not contain exposed API credentials', () => {
  const yaml = readRequiredFile(
    FILES.specification,
    'OpenAPI specification'
  );

  for (const pattern of SECRET_PATTERNS) {
    assert.equal(
      pattern.test(yaml),
      false,
      'OpenAPI specification contains a possible exposed API credential.'
    );
  }
});

test('Configuration files do not contain exposed API credentials', () => {
  for (const [name, filePath] of Object.entries(FILES)) {
    if (!['models', 'security', 'responses'].includes(name)) {
      continue;
    }

    const content = readRequiredFile(filePath, name);

    for (const pattern of SECRET_PATTERNS) {
      assert.equal(
        pattern.test(content),
        false,
        `${name} configuration contains a possible exposed API credential.`
      );
    }
  }
});

test('README does not contain a real-looking OpenAI secret key', () => {
  const readme = readRequiredFile(
    FILES.readme,
    'OpenAI README'
  );

  for (const pattern of SECRET_PATTERNS) {
    assert.equal(
      pattern.test(readme),
      false,
      'README appears to contain an exposed API credential.'
    );
  }
});

/**
 * =============================================================================
 * 6. FILE INTEGRITY
 * =============================================================================
 */

test('Essential integration files are not empty', () => {
  for (const [name, filePath] of Object.entries(FILES)) {
    const content = readRequiredFile(filePath, name);

    assert.ok(
      content.trim().length > 0,
      `${name} file must not be empty.`
    );
  }
});

test('Integration files use UTF-8-compatible text without null bytes', () => {
  for (const [name, filePath] of Object.entries(FILES)) {
    const buffer = fs.readFileSync(filePath);

    assert.equal(
      buffer.includes(0),
      false,
      `${name} contains a null byte.`
    );
  }
});

/**
 * =============================================================================
 * 7. TEST SUITE COMPLETION
 * =============================================================================
 */

test('OpenAI contract test suite has valid test configuration', () => {
  assert.ok(
    Array.isArray(REQUIRED_ENDPOINTS),
    'Required endpoint configuration must be an array.'
  );

  assert.ok(
    REQUIRED_ENDPOINTS.length >= 3,
    'At least three essential endpoints must be configured.'
  );

  assert.ok(
    HTTP_METHODS.includes('get') &&
    HTTP_METHODS.includes('post'),
    'Expected HTTP methods are not configured.'
  );
});
