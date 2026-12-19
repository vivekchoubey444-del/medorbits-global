/* =============================================================================
 * MEDORBITS GLOBAL
 * File: /.husky/scripts/git/validate-commit-message.js
 * Version: 1.0.0
 *
 * Purpose:
 *   Enforce repository-wide Git commit message standards.
 *
 * Runtime:
 *   Node.js >= 22
 *
 * Features:
 *   - Conventional Commits validation.
 *   - Configurable commit types.
 *   - Header length enforcement.
 *   - Optional scope enforcement.
 *   - Breaking-change validation.
 *   - Placeholder message rejection.
 *   - Commit message file validation.
 *   - Clear, non-sensitive diagnostics.
 *
 * Compatible hooks:
 *   - .husky/commit-msg
 *   - .husky/applypatch-msg
 *
 * Security:
 *   - No shell execution.
 *   - No external network requests.
 *   - No credential output.
 *   - No automatic commit modification.
 * ============================================================================= */

import {
  existsSync,
  readFileSync
} from 'node:fs';

import path from 'node:path';


/* =============================================================================
 * 01. CONSTANTS
 * ============================================================================= */

const VERSION = '1.0.0';

const MAX_MESSAGE_BYTES = 1024 * 1024;

const DEFAULT_RULES = Object.freeze({
  types: [
    'feat',
    'fix',
    'docs',
    'style',
    'refactor',
    'perf',
    'test',
    'build',
    'ci',
    'chore',
    'revert',
    'security'
  ],

  maxHeaderLength: 100,

  requireScope: false,

  requireBody: false,

  allowBreakingChanges: true,

  rejectPlaceholderMessages: true,

  requireLowercaseType: true,

  requireDescription: true
});

const PLACEHOLDER_PATTERNS = Object.freeze([
  /^initial commit$/i,
  /^update$/i,
  /^updates$/i,
  /^changes$/i,
  /^test$/i,
  /^testing$/i,
  /^temp(orary)?$/i,
  /^wip$/i,
  /^fix stuff$/i,
  /^todo$/i,
  /^asdf+$/i,
  /^xxx+$/i,
  /^no message$/i,
  /^commit$/i
]);


/* =============================================================================
 * 02. OUTPUT HELPERS
 * ============================================================================= */

function log(message) {
  process.stdout.write(`[MEDORBITS] ${message}\n`);
}

function warn(message) {
  process.stderr.write(`[MEDORBITS WARNING] ${message}\n`);
}

function fail(message) {
  process.stderr.write(`[MEDORBITS ERROR] ${message}\n`);
  process.exitCode = 1;
}


/* =============================================================================
 * 03. ARGUMENT PARSER
 * ============================================================================= */

function parseArguments(argv) {
  const args = {};

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];

    if (!argument.startsWith('--')) {
      continue;
    }

    const key = argument.slice(2);
    const value = argv[index + 1];

    if (!value || value.startsWith('--')) {
      throw new Error(`Missing value for argument: ${argument}`);
    }

    args[key] = value;
    index += 1;
  }

  return args;
}


/* =============================================================================
 * 04. MESSAGE FILE VALIDATION
 * ============================================================================= */

function resolveMessageFile(filePath) {
  if (!filePath) {
    throw new Error('Commit message file argument is required.');
  }

  const absolutePath = path.resolve(filePath);

  if (!existsSync(absolutePath)) {
    throw new Error('Commit message file does not exist.');
  }

  return absolutePath;
}

function readCommitMessage(filePath) {
  const buffer = readFileSync(filePath);

  if (buffer.length === 0) {
    throw new Error('Commit message file is empty.');
  }

  if (buffer.length > MAX_MESSAGE_BYTES) {
    throw new Error('Commit message exceeds the maximum allowed size.');
  }

  const message = buffer.toString('utf8');

  if (message.includes('\0')) {
    throw new Error('Commit message contains a null byte.');
  }

  return message.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
}


/* =============================================================================
 * 05. CONFIGURATION LOADING
 * ============================================================================= */

function normalizeCommitTypes(value) {
  if (!Array.isArray(value)) {
    return [...DEFAULT_RULES.types];
  }

  const types = value
    .map((item) => {
      if (typeof item === 'string') {
        return item;
      }

      if (item && typeof item.type === 'string') {
        return item.type;
      }

      return null;
    })
    .filter((item) => (
      typeof item === 'string' &&
      /^[a-z][a-z0-9-]*$/.test(item)
    ));

  return types.length > 0
    ? [...new Set(types)]
    : [...DEFAULT_RULES.types];
}

function loadRules(rulesPath) {
  if (!rulesPath) {
    return { ...DEFAULT_RULES };
  }

  const absolutePath = path.resolve(rulesPath);

  if (!existsSync(absolutePath)) {
    throw new Error('Commit rules configuration file not found.');
  }

  let configuration;

  try {
    configuration = JSON.parse(
      readFileSync(absolutePath, 'utf8')
    );
  } catch {
    throw new Error('Commit rules configuration contains invalid JSON.');
  }

  const configuredTypes =
    configuration.types ??
    configuration.commitTypes;

  const maxHeaderLength =
    configuration.maxHeaderLength ??
    configuration.header?.maxLength ??
    DEFAULT_RULES.maxHeaderLength;

  if (
    !Number.isInteger(maxHeaderLength) ||
    maxHeaderLength < 20 ||
    maxHeaderLength > 500
  ) {
    throw new Error('Invalid maxHeaderLength in commit rules.');
  }

  return {
    types: normalizeCommitTypes(configuredTypes),

    maxHeaderLength,

    requireScope:
      configuration.requireScope ??
      configuration.scope?.required ??
      DEFAULT_RULES.requireScope,

    requireBody:
      configuration.requireBody ??
      configuration.body?.required ??
      DEFAULT_RULES.requireBody,

    allowBreakingChanges:
      configuration.allowBreakingChanges ??
      configuration.breakingChanges?.enabled ??
      DEFAULT_RULES.allowBreakingChanges,

    rejectPlaceholderMessages:
      configuration.rejectPlaceholderMessages ??
      configuration.security?.rejectPlaceholderMessages ??
      DEFAULT_RULES.rejectPlaceholderMessages,

    requireLowercaseType:
      configuration.requireLowercaseType ??
      DEFAULT_RULES.requireLowercaseType,

    requireDescription:
      configuration.requireDescription ??
      DEFAULT_RULES.requireDescription
  };
}


/* =============================================================================
 * 06. MESSAGE LINE PROCESSING
 * ============================================================================= */

function getMeaningfulLines(message) {
  return message
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => (
      line.length > 0 &&
      !line.startsWith('#')
    ));
}

function getHeader(message) {
  return getMeaningfulLines(message)[0] || '';
}

function getBodyLines(message) {
  return getMeaningfulLines(message).slice(1);
}


/* =============================================================================
 * 07. CONVENTIONAL COMMIT HEADER
 * ============================================================================= */

function parseHeader(header) {
  const expression =
    /^([a-zA-Z][a-zA-Z0-9-]*)(?:\(([^()\r\n]+)\))?(!)?:\s+(.+)$/;

  const match = header.match(expression);

  if (!match) {
    return null;
  }

  return {
    type: match[1],
    scope: match[2] || null,
    breaking: match[3] === '!',
    description: match[4].trim()
  };
}

function validateHeader(header, rules) {
  const errors = [];

  if (!header) {
    return ['Commit message header is missing.'];
  }

  if (header.length > rules.maxHeaderLength) {
    errors.push(
      `Header exceeds ${rules.maxHeaderLength} characters ` +
      `(${header.length} characters provided).`
    );
  }

  const parsed = parseHeader(header);

  if (!parsed) {
    errors.push(
      'Invalid Conventional Commit header. Expected: ' +
      'type(scope): description'
    );

    return errors;
  }

  if (
    rules.requireLowercaseType &&
    parsed.type !== parsed.type.toLowerCase()
  ) {
    errors.push('Commit type must use lowercase letters.');
  }

  if (!rules.types.includes(parsed.type.toLowerCase())) {
    errors.push(
      `Unsupported commit type: ${parsed.type}. ` +
      `Allowed types: ${rules.types.join(', ')}`
    );
  }

  if (rules.requireScope && !parsed.scope) {
    errors.push('Commit scope is required.');
  }

  if (parsed.scope && !parsed.scope.trim()) {
    errors.push('Commit scope cannot be empty.');
  }

  if (rules.requireDescription && !parsed.description) {
    errors.push('Commit description is required.');
  }

  if (/^[A-Z]/.test(parsed.description)) {
    warn('Consider starting the commit description with lowercase text.');
  }

  if (/[.!]$/.test(parsed.description)) {
    warn('Consider omitting the final period from the commit description.');
  }

  if (parsed.breaking && !rules.allowBreakingChanges) {
    errors.push('Breaking-change markers are not permitted.');
  }

  return errors;
}


/* =============================================================================
 * 08. PLACEHOLDER VALIDATION
 * ============================================================================= */

function validatePlaceholder(header, enabled) {
  if (!enabled) {
    return [];
  }

  const parsed = parseHeader(header);

  if (!parsed) {
    return [];
  }

  if (
    PLACEHOLDER_PATTERNS.some((pattern) =>
      pattern.test(parsed.description)
    )
  ) {
    return ['Placeholder commit descriptions are not permitted.'];
  }

  return [];
}


/* =============================================================================
 * 09. BREAKING CHANGE VALIDATION
 * ============================================================================= */

function validateBreakingChanges(message, parsedHeader, rules) {
  const errors = [];

  const lines = message.split('\n');

  const breakingFooters = lines.filter((line) =>
    /^BREAKING CHANGE:\s+\S/.test(line.trim())
  );

  const breakingMarker = parsedHeader?.breaking === true;
  const hasBreakingFooter = breakingFooters.length > 0;

  if (!rules.allowBreakingChanges && hasBreakingFooter) {
    errors.push('BREAKING CHANGE footers are not permitted.');
  }

  if (breakingMarker && !hasBreakingFooter) {
    warn(
      'Breaking-change marker found without a BREAKING CHANGE footer.'
    );
  }

  if (hasBreakingFooter && !breakingMarker) {
    warn(
      'BREAKING CHANGE footer found without ! in the commit header.'
    );
  }

  if (breakingFooters.length > 1) {
    errors.push('Only one BREAKING CHANGE footer is permitted.');
  }

  return errors;
}


/* =============================================================================
 * 10. BODY VALIDATION
 * ============================================================================= */

function validateBody(message, rules) {
  const errors = [];

  const bodyLines = getBodyLines(message);

  if (rules.requireBody && bodyLines.length === 0) {
    errors.push('Commit message body is required.');
  }

  return errors;
}


/* =============================================================================
 * 11. FOOTER VALIDATION
 * ============================================================================= */

function validateFooters(message) {
  const errors = [];

  const lines = message.split('\n');

  for (const line of lines) {
    const trimmed = line.trim();

    if (
      /^BREAKING CHANGE:\s*$/.test(trimmed) ||
      /^BREAKING-CHANGE:\s*$/.test(trimmed)
    ) {
      errors.push(
        'BREAKING CHANGE footer must include a description.'
      );
    }
  }

  return errors;
}


/* =============================================================================
 * 12. COMPLETE MESSAGE VALIDATION
 * ============================================================================= */

function validateCommitMessage(message, rules) {
  const errors = [];

  if (!message.trim()) {
    return ['Commit message cannot be empty.'];
  }

  const header = getHeader(message);

  const parsedHeader = parseHeader(header);

  errors.push(
    ...validateHeader(header, rules)
  );

  errors.push(
    ...validatePlaceholder(
      header,
      rules.rejectPlaceholderMessages
    )
  );

  errors.push(
    ...validateBreakingChanges(
      message,
      parsedHeader,
      rules
    )
  );

  errors.push(
    ...validateBody(message, rules)
  );

  errors.push(
    ...validateFooters(message)
  );

  return errors;
}


/* =============================================================================
 * 13. DIAGNOSTIC REPORT
 * ============================================================================= */

function reportSuccess(message, rules) {
  const header = getHeader(message);
  const parsed = parseHeader(header);

  log('============================================================');
  log('COMMIT MESSAGE VALIDATION');
  log('============================================================');

  log(`Version: ${VERSION}`);
  log(`Commit type: ${parsed?.type || 'Unknown'}`);
  log(`Scope: ${parsed?.scope || 'Not specified'}`);
  log(`Breaking change: ${parsed?.breaking ? 'Yes' : 'No'}`);
  log(`Header length: ${header.length}/${rules.maxHeaderLength}`);

  log('============================================================');
  log('COMMIT MESSAGE VALIDATION PASSED');
  log('============================================================');
}


/* =============================================================================
 * 14. MAIN EXECUTION
 * ============================================================================= */

function main() {
  try {
    const args = parseArguments(process.argv.slice(2));

    const messageFile = resolveMessageFile(
      args['message-file']
    );

    const rules = loadRules(args.rules);

    const message = readCommitMessage(messageFile);

    const errors = validateCommitMessage(
      message,
      rules
    );

    if (errors.length > 0) {
      for (const validationError of errors) {
        fail(validationError);
      }

      process.stderr.write(
        '\nExpected format:\n' +
        '  type(scope): concise description\n\n' +
        'Examples:\n' +
        '  feat(admissions): add NEET counselling workflow\n' +
        '  fix(auth): handle expired access tokens\n' +
        '  docs(api): update endpoint documentation\n'
      );

      return;
    }

    reportSuccess(message, rules);

  } catch (exception) {
    fail(
      exception.message ||
      'Commit message validation failed.'
    );
  }
}


/* =============================================================================
 * 15. ENTRY POINT
 * ============================================================================= */

main();

/* =============================================================================
 * END OF MEDORBITS COMMIT MESSAGE VALIDATOR
 * ============================================================================= */
