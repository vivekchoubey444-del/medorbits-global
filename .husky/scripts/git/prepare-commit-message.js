/* =============================================================================
 * MEDORBITS GLOBAL
 * File: /.husky/scripts/git/prepare-commit-message.js
 * Version: 1.0.0
 *
 * Purpose:
 *   Prepare and validate Git commit messages.
 *
 * Runtime:
 *   Node.js >= 22
 *
 * Features:
 *   - Validate commit message file.
 *   - Identify Git commit message source.
 *   - Preserve merge and squash messages.
 *   - Validate Conventional Commit format.
 *   - Enforce configured header length.
 *   - Detect placeholder messages.
 *   - Detect malformed message content.
 *   - Avoid overwriting user-authored messages.
 *
 * Security:
 *   - No shell interpolation.
 *   - No external network requests.
 *   - No automatic commit creation.
 *   - No credential output.
 * ============================================================================= */

import {
  existsSync,
  readFileSync,
  writeFileSync
} from 'node:fs';

import path from 'node:path';


/* =============================================================================
 * 01. CONSTANTS
 * ============================================================================= */

const SCRIPT_VERSION = '1.0.0';

const MAX_MESSAGE_BYTES = 1024 * 1024;

const MAX_HEADER_LENGTH = 100;

const ALLOWED_TYPES = Object.freeze([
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
]);

const ALLOWED_SOURCES = new Set([
  'message',
  'template',
  'merge',
  'squash',
  'commit',
  'unknown'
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
 * 04. SOURCE VALIDATION
 * ============================================================================= */

function normalizeSource(source) {
  if (!source) {
    return 'unknown';
  }

  const normalized = source.toLowerCase();

  return ALLOWED_SOURCES.has(normalized)
    ? normalized
    : 'unknown';
}


/* =============================================================================
 * 05. MESSAGE FILE VALIDATION
 * ============================================================================= */

function validateMessageFile(messageFile) {
  if (!messageFile) {
    throw new Error('Commit message file path is required.');
  }

  const absolutePath = path.resolve(messageFile);

  if (!existsSync(absolutePath)) {
    throw new Error('Commit message file does not exist.');
  }

  return absolutePath;
}

function readMessage(messageFile) {
  const buffer = readFileSync(messageFile);

  if (buffer.length > MAX_MESSAGE_BYTES) {
    throw new Error('Commit message exceeds the maximum allowed size.');
  }

  return buffer.toString('utf8');
}


/* =============================================================================
 * 06. COMMENT AND BLANK-LINE HANDLING
 * ============================================================================= */

function getMessageLines(message) {
  return message.replace(/\r\n/g, '\n').split('\n');
}

function getMeaningfulLines(message) {
  return getMessageLines(message)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'));
}

function getHeader(message) {
  return getMeaningfulLines(message)[0] || '';
}


/* =============================================================================
 * 07. COMMIT RULES CONFIGURATION
 * ============================================================================= */

function loadCommitRules(rulesFile) {
  if (!rulesFile) {
    return {
      types: ALLOWED_TYPES,
      maxHeaderLength: MAX_HEADER_LENGTH,
      requireScope: false,
      requireBody: false,
      allowBreakingChanges: true,
      rejectPlaceholderMessages: true
    };
  }

  const absolutePath = path.resolve(rulesFile);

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

  const configuredTypes = Array.isArray(configuration.types)
    ? configuration.types
    : Array.isArray(configuration.commitTypes)
      ? configuration.commitTypes
      : ALLOWED_TYPES;

  const types = configuredTypes
    .map((item) => {
      if (typeof item === 'string') {
        return item;
      }

      if (item && typeof item.type === 'string') {
        return item.type;
      }

      return null;
    })
    .filter(Boolean);

  return {
    types: types.length > 0 ? types : ALLOWED_TYPES,
    maxHeaderLength:
      Number.isInteger(configuration.maxHeaderLength)
        ? configuration.maxHeaderLength
        : MAX_HEADER_LENGTH,
    requireScope: configuration.requireScope === true,
    requireBody: configuration.requireBody === true,
    allowBreakingChanges:
      configuration.allowBreakingChanges !== false,
    rejectPlaceholderMessages:
      configuration.rejectPlaceholderMessages !== false
  };
}


/* =============================================================================
 * 08. CONVENTIONAL COMMIT VALIDATION
 * ============================================================================= */

function validateConventionalHeader(header, rules) {
  const errors = [];

  const expression =
    /^([a-z][a-z0-9-]*)(?:\(([^()\r\n]+)\))?(!)?:\s+(.+)$/;

  const match = header.match(expression);

  if (!match) {
    errors.push(
      'Commit header must follow Conventional Commits format.'
    );

    return errors;
  }

  const [, type, scope, breakingMarker, description] = match;

  if (!rules.types.includes(type)) {
    errors.push(`Unsupported commit type: ${type}`);
  }

  if (rules.requireScope && !scope) {
    errors.push('Commit scope is required.');
  }

  if (!description.trim()) {
    errors.push('Commit description cannot be empty.');
  }

  if (
    breakingMarker === '!' &&
    !rules.allowBreakingChanges
  ) {
    errors.push('Breaking-change markers are not permitted.');
  }

  if (header.length > rules.maxHeaderLength) {
    errors.push(
      `Commit header exceeds ${rules.maxHeaderLength} characters.`
    );
  }

  return errors;
}


/* =============================================================================
 * 09. PLACEHOLDER MESSAGE DETECTION
 * ============================================================================= */

function validatePlaceholderMessage(header, enabled) {
  if (!enabled) {
    return [];
  }

  const placeholders = [
    /^initial commit$/i,
    /^update$/i,
    /^changes$/i,
    /^test$/i,
    /^temp(orary)?$/i,
    /^wip$/i,
    /^fix stuff$/i,
    /^todo$/i,
    /^asdf+$/i,
    /^xxx+$/i
  ];

  if (placeholders.some((pattern) => pattern.test(header.trim()))) {
    return ['Placeholder commit messages are not permitted.'];
  }

  return [];
}


/* =============================================================================
 * 10. MESSAGE BODY VALIDATION
 * ============================================================================= */

function validateMessageBody(message, rules) {
  const errors = [];
  const lines = getMeaningfulLines(message);
  const header = lines[0] || '';
  const body = lines.slice(1);

  if (rules.requireBody && body.length === 0) {
    errors.push('Commit message body is required.');
  }

  const hasBreakingFooter = body.some((line) =>
    /^BREAKING CHANGE:\s+\S/.test(line)
  );

  const hasBreakingMarker = /!:/u.test(header);

  if (
    hasBreakingMarker &&
    !hasBreakingFooter &&
    rules.allowBreakingChanges
  ) {
    warn(
      'Breaking-change marker detected without a BREAKING CHANGE footer.'
    );
  }

  if (!rules.allowBreakingChanges && hasBreakingFooter) {
    errors.push('Breaking-change footers are not permitted.');
  }

  return errors;
}


/* =============================================================================
 * 11. MESSAGE VALIDATION
 * ============================================================================= */

function validateMessage(message, source, rules) {
  const errors = [];

  if (typeof message !== 'string' || !message.trim()) {
    return ['Commit message cannot be empty.'];
  }

  if (message.includes('\0')) {
    return ['Commit message contains a null byte.'];
  }

  const header = getHeader(message);

  if (!header) {
    return ['Commit message does not contain a valid header.'];
  }

  // Git-generated merge and squash messages are preserved.
  // They are not rewritten by this preparation script.
  if (source === 'merge' || source === 'squash') {
    return errors;
  }

  errors.push(
    ...validateConventionalHeader(header, rules)
  );

  errors.push(
    ...validatePlaceholderMessage(
      header,
      rules.rejectPlaceholderMessages
    )
  );

  errors.push(
    ...validateMessageBody(message, rules)
  );

  return errors;
}


/* =============================================================================
 * 12. SAFE MESSAGE NORMALIZATION
 * ============================================================================= */

function normalizeMessage(message) {
  return message
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n');
}


/* =============================================================================
 * 13. MAIN EXECUTION
 * ============================================================================= */

function main() {
  try {
    const args = parseArguments(process.argv.slice(2));

    if (!args['message-file']) {
      throw new Error(
        'Required argument missing: --message-file.'
      );
    }

    const messageFile = validateMessageFile(
      args['message-file']
    );

    const source = normalizeSource(args.source);

    const rules = loadCommitRules(args.rules);

    const originalMessage = readMessage(messageFile);

    const normalizedMessage = normalizeMessage(originalMessage);

    const errors = validateMessage(
      normalizedMessage,
      source,
      rules
    );

    if (errors.length > 0) {
      for (const error of errors) {
        fail(error);
      }

      return;
    }

    // Only normalize encoding and line endings.
    // Do not inject generated text or overwrite user-authored content.
    if (normalizedMessage !== originalMessage) {
      writeFileSync(messageFile, normalizedMessage, {
        encoding: 'utf8',
        mode: 0o600
      });
    }

    log(`Prepare-commit-message validation passed.`);
    log(`Version: ${SCRIPT_VERSION}`);
    log(`Source: ${source}`);
    log(`Header length: ${getHeader(normalizedMessage).length}`);

  } catch (error) {
    fail(
      error.message || 'Commit message preparation failed.'
    );
  }
}


/* =============================================================================
 * 14. ENTRY POINT
 * ============================================================================= */

main();

/* =============================================================================
 * END OF MEDORBITS PREPARE-COMMIT-MESSAGE
 * ============================================================================= */
