
'use strict';

/**
 * MedOrbits Local Agent
 * File: /local-agent/src/commands/routes.js
 * Version: 1.1.0
 *
 * Purpose:
 *   Central command registry and dispatcher.
 *
 * Registered commands:
 *   audit  - Repository security and structure audit.
 *   check  - Repository health and syntax checks.
 *
 * Security:
 *   - Explicit command allowlist.
 *   - No user-controlled module loading.
 *   - No shell execution.
 *   - Module paths confined to the command directory.
 *   - Argument and context validation.
 *   - Timeout and cancellation signals.
 *   - Read-only commands by default.
 *
 * Runtime: Node.js 20+
 * Dependencies: Node.js built-ins and local command modules.
 */

const fs = require('node:fs');
const path = require('node:path');

const ROUTES_VERSION = '1.1.0';

const DEFAULT_TIMEOUT_MS = 60_000;
const MAX_TIMEOUT_MS = 600_000;
const MAX_ARGUMENTS = 100;
const MAX_ARGUMENT_LENGTH = 4096;
const MAX_REQUEST_ID_LENGTH = 128;

class RouteError extends Error {
  constructor(message, code = 'ROUTE_ERROR', options = {}) {
    super(
      message,
      options.cause ? { cause: options.cause } : undefined
    );

    this.name = 'RouteError';
    this.code = code;
  }
}

const ROUTE_DEFINITIONS = Object.freeze({
  audit: Object.freeze({
    description: 'Audit repository structure, references, and common security risks.',
    module: './audit',
    exportName: 'runAuditCommand',
    readOnly: true,
    aliases: Object.freeze(['inspect'])
  }),

  check: Object.freeze({
    description: 'Check repository health, configuration, and source syntax.',
    module: './check',
    exportName: 'runCheckCommand',
    readOnly: true,
    aliases: Object.freeze(['health', 'validate'])
  })
});

function isPlainObject(value) {
  if (value === null || typeof value !== 'object') {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);

  return (
    prototype === Object.prototype ||
    prototype === null
  );
}

function normalizeCommandName(value) {
  if (typeof value !== 'string') {
    throw new RouteError(
      'Command name must be a string.',
      'INVALID_COMMAND'
    );
  }

  const name = value.trim().toLowerCase();

  if (!name || name.length > 64) {
    throw new RouteError(
      'Command name is empty or too long.',
      'INVALID_COMMAND'
    );
  }

  if (!/^[a-z][a-z0-9-]*$/.test(name)) {
    throw new RouteError(
      'Command name may contain only letters, numbers, and hyphens.',
      'INVALID_COMMAND'
    );
  }

  return name;
}

function validateArguments(args) {
  if (args === undefined) return [];

  if (!Array.isArray(args)) {
    throw new RouteError(
      'Command arguments must be an array.',
      'INVALID_ARGUMENTS'
    );
  }

  if (args.length > MAX_ARGUMENTS) {
    throw new RouteError(
      `A maximum of ${MAX_ARGUMENTS} arguments is permitted.`,
      'TOO_MANY_ARGUMENTS'
    );
  }

  return args.map((arg, index) => {
    if (typeof arg !== 'string') {
      throw new RouteError(
        `Argument ${index + 1} must be a string.`,
        'INVALID_ARGUMENT'
      );
    }

    if (arg.length > MAX_ARGUMENT_LENGTH) {
      throw new RouteError(
        `Argument ${index + 1} exceeds the maximum length.`,
        'ARGUMENT_TOO_LONG'
      );
    }

    if (/[\0\r\n]/.test(arg)) {
      throw new RouteError(
        `Argument ${index + 1} contains prohibited control characters.`,
        'INVALID_ARGUMENT'
      );
    }

    return arg;
  });
}

/**
 * Registry module paths must be simple relative module paths.
 * User input is never used as a module path.
 */
function validateModulePath(modulePath, commandName) {
  if (
    typeof modulePath !== 'string' ||
    !modulePath.startsWith('./') ||
    modulePath.length > 200 ||
    modulePath.includes('\\') ||
    modulePath.includes('\0')
  ) {
    throw new RouteError(
      `Command "${commandName}" has an invalid module path.`,
      'INVALID_REGISTRY'
    );
  }

  const segments = modulePath.slice(2).split('/');

  if (
    segments.length === 0 ||
    segments.some((segment) =>
      !segment ||
      segment === '.' ||
      segment === '..' ||
      !/^[A-Za-z0-9_-]+$/.test(segment)
    )
  ) {
    throw new RouteError(
      `Command "${commandName}" has an unsafe module path.`,
      'INVALID_REGISTRY'
    );
  }

  return modulePath;
}

function validateDefinition(canonicalName, definition) {
  if (!/^[a-z][a-z0-9-]*$/.test(canonicalName)) {
    throw new RouteError(
      `Invalid canonical command name: ${canonicalName}`,
      'INVALID_REGISTRY'
    );
  }

  if (!isPlainObject(definition)) {
    throw new RouteError(
      `Invalid definition for command "${canonicalName}".`,
      'INVALID_REGISTRY'
    );
  }

  validateModulePath(definition.module, canonicalName);

  if (
    typeof definition.exportName !== 'string' ||
    !/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(definition.exportName)
  ) {
    throw new RouteError(
      `Command "${canonicalName}" has an invalid export name.`,
      'INVALID_REGISTRY'
    );
  }

  if (
    definition.aliases !== undefined &&
    (
      !Array.isArray(definition.aliases) ||
      definition.aliases.some((alias) => typeof alias !== 'string')
    )
  ) {
    throw new RouteError(
      `Command "${canonicalName}" has invalid aliases.`,
      'INVALID_REGISTRY'
    );
  }

  if (
    definition.readOnly !== undefined &&
    typeof definition.readOnly !== 'boolean'
  ) {
    throw new RouteError(
      `Command "${canonicalName}" has an invalid readOnly setting.`,
      'INVALID_REGISTRY'
    );
  }

  if (
    definition.description !== undefined &&
    typeof definition.description !== 'string'
  ) {
    throw new RouteError(
      `Command "${canonicalName}" has an invalid description.`,
      'INVALID_REGISTRY'
    );
  }

  return true;
}

function buildRouteIndex(definitions = ROUTE_DEFINITIONS) {
  if (!isPlainObject(definitions)) {
    throw new RouteError(
      'Route definitions must be a plain object.',
      'INVALID_REGISTRY'
    );
  }

  const index = new Map();

  for (const [canonicalName, definition] of Object.entries(definitions)) {
    validateDefinition(canonicalName, definition);

    const names = [
      canonicalName,
      ...(definition.aliases || [])
    ];

    for (const item of names) {
      const normalized = normalizeCommandName(item);

      if (index.has(normalized)) {
        throw new RouteError(
          `Duplicate command or alias: "${normalized}".`,
          'DUPLICATE_ROUTE'
        );
      }

      index.set(normalized, canonicalName);
    }
  }

  return index;
}

function validateRouterOptions(options) {
  if (!isPlainObject(options)) {
    throw new RouteError(
      'Router options must be a plain object.',
      'INVALID_OPTIONS'
    );
  }

  const timeoutMs = options.timeoutMs === undefined
    ? DEFAULT_TIMEOUT_MS
    : options.timeoutMs;

  if (
    !Number.isSafeInteger(timeoutMs) ||
    timeoutMs < 1 ||
    timeoutMs > MAX_TIMEOUT_MS
  ) {
    throw new RouteError(
      `timeoutMs must be between 1 and ${MAX_TIMEOUT_MS}.`,
      'INVALID_TIMEOUT'
    );
  }

  if (
    options.baseDirectory !== undefined &&
    (
      typeof options.baseDirectory !== 'string' ||
      !options.baseDirectory.trim()
    )
  ) {
    throw new RouteError(
      'baseDirectory must be a non-empty string.',
      'INVALID_OPTIONS'
    );
  }

  if (
    options.logger !== undefined &&
    (
      !options.logger ||
      typeof options.logger.log !== 'function'
    )
  ) {
    // Command-specific loggers may provide info instead of log.
    if (
      !options.logger ||
      !['info', 'log'].some(
        (method) => typeof options.logger[method] === 'function'
      )
    ) {
      throw new RouteError(
        'Logger must provide log() or info().',
        'INVALID_OPTIONS'
      );
    }
  }

  if (
    options.loader !== undefined &&
    typeof options.loader !== 'function'
  ) {
    throw new RouteError(
      'loader must be a function.',
      'INVALID_OPTIONS'
    );
  }

  return {
    timeoutMs,
    definitions: options.definitions || ROUTE_DEFINITIONS,
    baseDirectory: options.baseDirectory || __dirname,
    loader: options.loader || require,
    logger: options.logger || console
  };
}

function canonicalDirectory(directory) {
  let resolved;

  try {
    resolved = fs.realpathSync.native(
      path.resolve(directory)
    );
  } catch (error) {
    throw new RouteError(
      'Command directory does not exist or cannot be accessed.',
      'INVALID_COMMAND_DIRECTORY',
      { cause: error }
    );
  }

  if (!fs.statSync(resolved).isDirectory()) {
    throw new RouteError(
      'Command directory must be a directory.',
      'INVALID_COMMAND_DIRECTORY'
    );
  }

  return resolved;
}

function isInsideDirectory(root, target) {
  const relative = path.relative(root, target);

  return (
    relative === '' ||
    (
      !path.isAbsolute(relative) &&
      relative !== '..' &&
      !relative.startsWith(`..${path.sep}`)
    )
  );
}

function createCommandRouter(inputOptions = {}) {
  const options = validateRouterOptions(inputOptions);

  const definitions = options.definitions;
  const routeIndex = buildRouteIndex(definitions);
  const baseDirectory = canonicalDirectory(options.baseDirectory);
  const timeoutMs = options.timeoutMs;
  const loader = options.loader;
  const defaultLogger = options.logger;

  function getCanonicalName(command) {
    const normalized = normalizeCommandName(command);
    const canonicalName = routeIndex.get(normalized);

    if (!canonicalName) {
      throw new RouteError(
        `Unknown command "${normalized}". Use listCommands() to view available commands.`,
        'UNKNOWN_COMMAND'
      );
    }

    return canonicalName;
  }

  function loadHandler(canonicalName) {
    const definition = definitions[canonicalName];

    const unresolvedPath = path.resolve(
      baseDirectory,
      definition.module
    );

    if (!isInsideDirectory(baseDirectory, unresolvedPath)) {
      throw new RouteError(
        `Command "${canonicalName}" resolves outside the command directory.`,
        'MODULE_PATH_ESCAPE'
      );
    }

    let absoluteModulePath;

    try {
      absoluteModulePath = fs.realpathSync.native(
        unresolvedPath
      );
    } catch (error) {
      throw new RouteError(
        `Command module "${canonicalName}" does not exist or cannot be accessed.`,
        'COMMAND_MODULE_MISSING',
        { cause: error }
      );
    }

    if (!isInsideDirectory(baseDirectory, absoluteModulePath)) {
      throw new RouteError(
        `Command "${canonicalName}" resolves outside the command directory.`,
        'MODULE_PATH_ESCAPE'
      );
    }

    let commandModule;

    try {
      commandModule = loader(absoluteModulePath);
    } catch (error) {
      throw new RouteError(
        `Unable to load command "${canonicalName}".`,
        'COMMAND_LOAD_FAILED',
        { cause: error }
      );
    }

    const handler = commandModule &&
      commandModule[definition.exportName];

    if (typeof handler !== 'function') {
      throw new RouteError(
        `Command "${canonicalName}" does not export "${definition.exportName}".`,
        'COMMAND_HANDLER_MISSING'
      );
    }

    return handler;
  }

  function listCommands() {
    return Object.entries(definitions).map(
      ([name, definition]) => ({
        name,
        aliases: [...(definition.aliases || [])],
        description: definition.description || '',
        readOnly: definition.readOnly !== false
      })
    );
  }

  async function dispatch(command, rawArgs = [], context = {}) {
    const canonicalName = getCanonicalName(command);
    const args = validateArguments(rawArgs);

    if (!isPlainObject(context)) {
      throw new RouteError(
        'Command context must be a plain object.',
        'INVALID_CONTEXT'
      );
    }

    if (
      context.signal !== undefined &&
      (
        !context.signal ||
        typeof context.signal.aborted !== 'boolean' ||
        typeof context.signal.addEventListener !== 'function' ||
        typeof context.signal.removeEventListener !== 'function'
      )
    ) {
      throw new RouteError(
        'context.signal must be an AbortSignal.',
        'INVALID_CONTEXT'
      );
    }

    if (context.signal && context.signal.aborted) {
      throw new RouteError(
        'Command was cancelled before execution.',
        'CANCELLED'
      );
    }

    const definition = definitions[canonicalName];
    const handler = loadHandler(canonicalName);

    const logger = context.logger || defaultLogger;

    if (
      !logger ||
      !['log', 'info'].some(
        (method) => typeof logger[method] === 'function'
      )
    ) {
      throw new RouteError(
        'Command logger is invalid.',
        'INVALID_CONTEXT'
      );
    }

    const services = context.services === undefined
      ? Object.freeze({})
      : context.services;

    if (!isPlainObject(services)) {
      throw new RouteError(
        'Command services must be a plain object.',
        'INVALID_CONTEXT'
      );
    }

    const requestId = context.requestId === undefined
      ? undefined
      : typeof context.requestId === 'string'
        ? context.requestId.slice(0, MAX_REQUEST_ID_LENGTH)
        : undefined;

    const controller = new AbortController();

    let timeoutHandle;
    let abortListener;
    let settled = false;

    let rejectCancellation;

    const cancellationPromise = new Promise((_, reject) => {
      rejectCancellation = reject;
    });

    function cancel(code, message) {
      if (settled) return;

      controller.abort();

      rejectCancellation(
        new RouteError(message, code)
      );
    }

    if (context.signal) {
      abortListener = () => {
        cancel(
          'CANCELLED',
          `Command "${canonicalName}" was cancelled.`
        );
      };

      context.signal.addEventListener(
        'abort',
        abortListener,
        { once: true }
      );

      // Handle an abort occurring during listener registration.
      if (context.signal.aborted) {
        abortListener();
      }
    }

    const commandContext = Object.freeze({
      command: canonicalName,
      readOnly: definition.readOnly !== false,
      signal: controller.signal,
      requestId,
      logger,
      services
    });

    const commandDependencies = Object.freeze({
      logger,
      signal: controller.signal,
      requestId,
      services,
      context: commandContext
    });

    const timeoutPromise = new Promise((_, reject) => {
      timeoutHandle = setTimeout(() => {
        if (settled) return;

        controller.abort();

        reject(
          new RouteError(
            `Command "${canonicalName}" exceeded ${timeoutMs} ms.`,
            'COMMAND_TIMEOUT'
          )
        );
      }, timeoutMs);
    });

    const executionPromise = Promise.resolve().then(() => {
      if (controller.signal.aborted) {
        throw new RouteError(
          `Command "${canonicalName}" was cancelled.`,
          'CANCELLED'
        );
      }

      return handler(args, commandDependencies);
    });

    try {
      const result = await Promise.race([
        executionPromise,
        timeoutPromise,
        cancellationPromise
      ]);

      settled = true;

      return result;
    } catch (error) {
      settled = true;

      if (error instanceof RouteError) {
        throw error;
      }

      throw new RouteError(
        `Command "${canonicalName}" failed.`,
        'COMMAND_FAILED',
        { cause: error }
      );
    } finally {
      settled = true;

      clearTimeout(timeoutHandle);

      if (context.signal && abortListener) {
        context.signal.removeEventListener(
          'abort',
          abortListener
        );
      }
    }
  }

  return Object.freeze({
    version: ROUTES_VERSION,
    dispatch,
    listCommands,
    resolveCommand: getCanonicalName
  });
}

function createDefaultRouter(options = {}) {
  if (!isPlainObject(options)) {
    throw new RouteError(
      'Router options must be a plain object.',
      'INVALID_OPTIONS'
    );
  }

  return createCommandRouter({
    ...options,
    definitions: options.definitions || ROUTE_DEFINITIONS,
    baseDirectory: options.baseDirectory || __dirname
  });
}

function printHelp() {
  const commandLines = [];

  for (const [name, definition] of Object.entries(ROUTE_DEFINITIONS)) {
    const aliases = definition.aliases.length
      ? ` (aliases: ${definition.aliases.join(', ')})`
      : '';

    commandLines.push(
      `  ${name.padEnd(12)} ${definition.description}${aliases}`
    );
  }

  return [
    'MedOrbits Local Agent Commands',
    '',
    'Usage:',
    '  node local-agent/src/commands/routes.js <command> [arguments]',
    '',
    'Available commands:',
    ...commandLines,
    '',
    'Examples:',
    '  node local-agent/src/commands/routes.js audit --root .',
    '  node local-agent/src/commands/routes.js check --root .',
    '  node local-agent/src/commands/routes.js check --root . --json',
    '  node local-agent/src/commands/routes.js inspect --root .',
    '',
    'Commands are read-only and do not execute repository application scripts.'
  ].join('\n');
}

async function runCli(argv = process.argv.slice(2), options = {}) {
  if (
    !Array.isArray(argv) ||
    argv.some((item) => typeof item !== 'string')
  ) {
    throw new RouteError(
      'CLI arguments must be strings.',
      'INVALID_ARGUMENTS'
    );
  }

  if (!isPlainObject(options)) {
    throw new RouteError(
      'CLI options must be a plain object.',
      'INVALID_OPTIONS'
    );
  }

  const logger = options.logger || console;

  if (
    !logger ||
    typeof logger.log !== 'function'
  ) {
    throw new RouteError(
      'CLI logger must provide log().',
      'INVALID_LOGGER'
    );
  }

  if (
    argv.length === 0 ||
    argv[0] === '--help' ||
    argv[0] === '-h'
  ) {
    logger.log(printHelp());

    return {
      exitCode: 0,
      help: true
    };
  }

  const [command, ...args] = argv;

  const routerOptions = {
    logger
  };

  if (options.timeoutMs !== undefined) {
    routerOptions.timeoutMs = options.timeoutMs;
  }

  if (options.definitions !== undefined) {
    routerOptions.definitions = options.definitions;
  }

  if (options.baseDirectory !== undefined) {
    routerOptions.baseDirectory = options.baseDirectory;
  }

  if (options.loader !== undefined) {
    routerOptions.loader = options.loader;
  }

  const router = createDefaultRouter(routerOptions);

  const result = await router.dispatch(
    command,
    args,
    {
      requestId: options.requestId,
      signal: options.signal,
      logger,
      services: options.services
    }
  );

  if (
    result &&
    typeof result === 'object' &&
    Number.isInteger(result.exitCode)
  ) {
    return result;
  }

  return {
    exitCode: 0,
    result
  };
}

if (require.main === module) {
  runCli().then((result) => {
    process.exitCode = result.exitCode;
  }).catch((error) => {
    console.error(
      `[routes] ${error.code || 'ERROR'}: ${error.message}`
    );

    process.exitCode =
      error.code === 'UNKNOWN_COMMAND' ||
      error.code === 'INVALID_ARGUMENTS'
        ? 2
        : 1;
  });
}

module.exports = {
  ROUTES_VERSION,
  ROUTE_DEFINITIONS,
  DEFAULT_TIMEOUT_MS,
  MAX_TIMEOUT_MS,
  RouteError,
  normalizeCommandName,
  validateArguments,
  validateModulePath,
  buildRouteIndex,
  createCommandRouter,
  createDefaultRouter,
  printHelp,
  runCli
};
