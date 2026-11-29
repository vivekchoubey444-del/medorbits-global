
'use strict';

/**
 * MedOrbits Local Agent -- Automated Tests
 * File: /local-agent/src/tests/agent.test.js
 * Version: 1.1.0
 *
 * Runtime: Node.js 20+
 * Dependencies: Node.js built-in test runner only
 *
 * Run from repository root:
 *   node --test local-agent/src/tests/agent.test.js
 *
 * Coverage:
 * - Configuration validation
 * - Logger sanitization and file integration
 * - Repository metadata
 * - Filesystem path confinement
 * - Task registration and execution
 * - JSON validation
 * - Backup scope validation
 * - Task failure handling
 * - Task concurrency
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  AgentError,
  loadConfiguration,
  resolveInsideRoot,
  getRepositoryMetadata,
  TaskRunner,
  createAgent
} = require('../index');

const {
  createLogger,
  sanitizeString,
  sanitizeValue,
  isSensitiveKey
} = require('../utils/logger');

/* -------------------------------------------------------------------------- */
/* Test helpers                                                               */
/* -------------------------------------------------------------------------- */

function createTempDirectory() {
  return fs.mkdtempSync(
    path.join(os.tmpdir(), 'medorbits-agent-test-')
  );
}

function removeTempDirectory(directory) {
  if (!directory || !fs.existsSync(directory)) {
    return;
  }

  fs.rmSync(directory, {
    recursive: true,
    force: true,
    maxRetries: 3,
    retryDelay: 100
  });
}

function createTestConfig(root, overrides = {}) {
  return Object.freeze({
    repositoryRoot: fs.realpathSync(root),
    logLevel: 'silent',
    taskTimeoutMs: 2000,
    maxConcurrentTasks: 2,
    continueOnIndependentFailure: true,
    backupScript: 'local-agent/agent-backup/agent-backup.sh',
    allowExternalPaths: false,
    ...overrides
  });
}

function createSilentLogger() {
  return Object.freeze({
    debug() {},
    info() {},
    warn() {},
    error() {},
    fatal() {},
    child() {
      return this;
    },
    async close() {}
  });
}

function waitFor(condition, timeoutMs = 1500) {
  const deadline = Date.now() + timeoutMs;

  return new Promise((resolve, reject) => {
    function check() {
      let matched = false;

      try {
        matched = condition();
      } catch (error) {
        reject(error);
        return;
      }

      if (matched) {
        resolve(true);
        return;
      }

      if (Date.now() >= deadline) {
        reject(new Error('Timed out waiting for test condition.'));
        return;
      }

      setImmediate(check);
    }

    check();
  });
}

function canCreateSymlinks(error) {
  return [
    'EPERM',
    'EACCES',
    'ENOTSUP',
    'ENOSYS'
  ].includes(error.code);
}

/* -------------------------------------------------------------------------- */
/* Configuration tests                                                        */
/* -------------------------------------------------------------------------- */

test('configuration resolves a valid repository root', (t) => {
  const root = createTempDirectory();
  t.after(() => removeTempDirectory(root));

  const config = loadConfiguration({
    MEDORBITS_REPO_ROOT: root,
    MEDORBITS_AGENT_LOG_LEVEL: 'info',
    MEDORBITS_AGENT_TIMEOUT_MS: '5000',
    MEDORBITS_AGENT_MAX_CONCURRENCY: '3'
  });

  assert.equal(config.repositoryRoot, fs.realpathSync(root));
  assert.equal(config.logLevel, 'info');
  assert.equal(config.taskTimeoutMs, 5000);
  assert.equal(config.maxConcurrentTasks, 3);
});

test('configuration rejects an unsupported log level', (t) => {
  const root = createTempDirectory();
  t.after(() => removeTempDirectory(root));

  assert.throws(
    () => loadConfiguration({
      MEDORBITS_REPO_ROOT: root,
      MEDORBITS_AGENT_LOG_LEVEL: 'verbose'
    }),
    (error) => {
      assert.equal(error.code, 'INVALID_CONFIGURATION');
      return true;
    }
  );
});

test('configuration rejects invalid task timeouts', (t) => {
  const root = createTempDirectory();
  t.after(() => removeTempDirectory(root));

  for (const timeout of ['0', '-1', 'abc', '3600001']) {
    assert.throws(
      () => loadConfiguration({
        MEDORBITS_REPO_ROOT: root,
        MEDORBITS_AGENT_TIMEOUT_MS: timeout
      }),
      (error) => error.code === 'INVALID_CONFIGURATION'
    );
  }
});

test('configuration rejects invalid concurrency limits', (t) => {
  const root = createTempDirectory();
  t.after(() => removeTempDirectory(root));

  for (const concurrency of ['0', '-2', 'abc', '17']) {
    assert.throws(
      () => loadConfiguration({
        MEDORBITS_REPO_ROOT: root,
        MEDORBITS_AGENT_MAX_CONCURRENCY: concurrency
      }),
      (error) => error.code === 'INVALID_CONFIGURATION'
    );
  }
});

test('configuration rejects nonexistent repository roots', () => {
  const missingRoot = path.join(
    os.tmpdir(),
    `medorbits-missing-${Date.now()}-${Math.random()}`
  );

  assert.throws(
    () => loadConfiguration({
      MEDORBITS_REPO_ROOT: missingRoot
    }),
    (error) => error.code === 'REPOSITORY_NOT_FOUND'
  );
});

/* -------------------------------------------------------------------------- */
/* Path confinement tests                                                     */
/* -------------------------------------------------------------------------- */

test('resolveInsideRoot accepts a valid relative path', (t) => {
  const root = createTempDirectory();
  t.after(() => removeTempDirectory(root));

  const resolved = resolveInsideRoot(root, 'src/example.js');

  assert.equal(
    resolved,
    path.join(fs.realpathSync(root), 'src', 'example.js')
  );
});

test('resolveInsideRoot rejects absolute paths', (t) => {
  const root = createTempDirectory();
  t.after(() => removeTempDirectory(root));

  assert.throws(
    () => resolveInsideRoot(
      root,
      path.join(os.tmpdir(), 'example.js')
    ),
    (error) => error.code === 'PATH_NOT_ALLOWED'
  );
});

test('resolveInsideRoot rejects parent traversal', (t) => {
  const root = createTempDirectory();
  t.after(() => removeTempDirectory(root));

  assert.throws(
    () => resolveInsideRoot(root, '../outside.txt'),
    (error) => error.code === 'PATH_NOT_ALLOWED'
  );
});

test('resolveInsideRoot rejects empty and non-string paths', (t) => {
  const root = createTempDirectory();
  t.after(() => removeTempDirectory(root));

  for (const candidate of ['', '  ', null, undefined, 42]) {
    assert.throws(
      () => resolveInsideRoot(root, candidate),
      (error) => error.code === 'INVALID_PATH'
    );
  }
});

test('resolveInsideRoot rejects symlink escapes where supported', (t) => {
  const root = createTempDirectory();
  const outside = createTempDirectory();

  t.after(() => removeTempDirectory(root));
  t.after(() => removeTempDirectory(outside));

  fs.writeFileSync(
    path.join(outside, 'outside.txt'),
    'external'
  );

  const linkPath = path.join(root, 'external-link');

  try {
    fs.symlinkSync(outside, linkPath, 'dir');
  } catch (error) {
    if (canCreateSymlinks(error)) {
      t.skip(`Symlink creation unavailable: ${error.code}`);
      return;
    }

    throw error;
  }

  assert.throws(
    () => resolveInsideRoot(
      root,
      'external-link/outside.txt'
    ),
    (error) => error.code === 'PATH_NOT_ALLOWED'
  );
});

/* -------------------------------------------------------------------------- */
/* Repository metadata tests                                                  */
/* -------------------------------------------------------------------------- */

test('repository metadata reads valid package.json', (t) => {
  const root = createTempDirectory();
  t.after(() => removeTempDirectory(root));

  fs.writeFileSync(
    path.join(root, 'package.json'),
    JSON.stringify({
      name: 'medorbits-test',
      version: '1.2.3'
    })
  );

  const metadata = getRepositoryMetadata(createTestConfig(root));

  assert.equal(metadata.packageName, 'medorbits-test');
  assert.equal(metadata.packageVersion, '1.2.3');
  assert.equal(metadata.packageJsonFound, true);
});

test('repository metadata rejects malformed package.json', (t) => {
  const root = createTempDirectory();
  t.after(() => removeTempDirectory(root));

  fs.writeFileSync(
    path.join(root, 'package.json'),
    '{invalid-json'
  );

  assert.throws(
    () => getRepositoryMetadata(createTestConfig(root)),
    (error) => error.code === 'INVALID_PACKAGE_METADATA'
  );
});

/* -------------------------------------------------------------------------- */
/* Task runner tests                                                          */
/* -------------------------------------------------------------------------- */

test('task runner executes a registered task', async () => {
  const runner = new TaskRunner(
    createTestConfig(os.tmpdir()),
    createSilentLogger()
  );

  runner.register('test.success', async ({ parameters }) => ({
    value: parameters.value
  }));

  const result = await runner.run('test.success', {
    value: 42
  });

  assert.equal(result.status, 'succeeded');
  assert.equal(result.data.value, 42);
  assert.ok(result.taskId);
  assert.ok(result.startedAt);
  assert.ok(result.finishedAt);
});

test('task runner rejects unknown task types', async () => {
  const runner = new TaskRunner(
    createTestConfig(os.tmpdir()),
    createSilentLogger()
  );

  const result = await runner.run('unknown.task');

  assert.equal(result.status, 'failed');
  assert.equal(result.error.code, 'UNKNOWN_TASK_TYPE');
});

test('task runner rejects invalid parameters', async () => {
  const runner = new TaskRunner(
    createTestConfig(os.tmpdir()),
    createSilentLogger()
  );

  runner.register(
    'test.parameters',
    async () => ({ ok: true })
  );

  for (const parameters of [null, [], 'invalid', 12]) {
    const result = await runner.run(
      'test.parameters',
      parameters
    );

    assert.equal(result.status, 'failed');
    assert.equal(
      result.error.code,
      'INVALID_TASK_PARAMETERS'
    );
  }
});

test('task runner rejects duplicate task registrations', () => {
  const runner = new TaskRunner(
    createTestConfig(os.tmpdir()),
    createSilentLogger()
  );

  runner.register(
    'test.duplicate',
    async () => null
  );

  assert.throws(
    () => runner.register(
      'test.duplicate',
      async () => null
    ),
    (error) => error.code === 'DUPLICATE_TASK_HANDLER'
  );
});

test('task runner records handler failures', async () => {
  const runner = new TaskRunner(
    createTestConfig(os.tmpdir()),
    createSilentLogger()
  );

  runner.register('test.failure', async () => {
    throw new AgentError(
      'Expected failure',
      'EXPECTED_FAILURE'
    );
  });

  const result = await runner.run('test.failure');

  assert.equal(result.status, 'failed');
  assert.equal(result.error.code, 'EXPECTED_FAILURE');
});

test('task runner times out a non-cooperative handler', async () => {
  const runner = new TaskRunner(
    createTestConfig(os.tmpdir(), {
      taskTimeoutMs: 50
    }),
    createSilentLogger()
  );

  runner.register(
    'test.timeout',
    async () => new Promise(() => {})
  );

  const result = await runner.run('test.timeout');

  assert.equal(result.status, 'timed_out');
  assert.equal(result.error.code, 'TASK_TIMEOUT');
});

test('task runner limits concurrent registered tasks', async () => {
  const runner = new TaskRunner(
    createTestConfig(os.tmpdir(), {
      maxConcurrentTasks: 1,
      taskTimeoutMs: 3000
    }),
    createSilentLogger()
  );

  let releaseTask;

  runner.register('test.wait', async () =>
    new Promise((resolve) => {
      releaseTask = resolve;
    })
  );

  const firstPromise = runner.run('test.wait');

  try {
    await waitFor(
      () => runner.getStatus().activeTasks.length === 1
    );

    const secondResult = await runner.run('test.wait');

    assert.equal(secondResult.status, 'skipped');
    assert.equal(
      secondResult.error.code,
      'CONCURRENCY_LIMIT'
    );
  } finally {
    // Always release the first task to prevent a hanging test.
    if (typeof releaseTask === 'function') {
      releaseTask({ done: true });
    }
  }

  const firstResult = await firstPromise;

  assert.equal(firstResult.status, 'succeeded');
});

test('task runner removes completed tasks from active status', async () => {
  const runner = new TaskRunner(
    createTestConfig(os.tmpdir()),
    createSilentLogger()
  );

  runner.register(
    'test.cleanup',
    async () => 'done'
  );

  const result = await runner.run('test.cleanup');

  assert.equal(result.status, 'succeeded');
  assert.equal(
    runner.getStatus().activeTasks.length,
    0
  );
});

/* -------------------------------------------------------------------------- */
/* Agent integration tests                                                    */
/* -------------------------------------------------------------------------- */

test('agent validates JSON files successfully', async (t) => {
  const root = createTempDirectory();
  t.after(() => removeTempDirectory(root));

  fs.writeFileSync(
    path.join(root, 'valid.json'),
    JSON.stringify({ enabled: true })
  );

  const agent = createAgent({
    config: createTestConfig(root),
    logger: createSilentLogger()
  });

  const result = await agent.execute(
    'repository.validate-json',
    {
      paths: ['valid.json']
    }
  );

  assert.equal(result.status, 'succeeded');
  assert.equal(result.data.status, 'passed');
  assert.equal(result.data.passed, 1);
  assert.equal(result.data.failed, 0);
});

test('agent reports malformed JSON without crashing the batch', async (t) => {
  const root = createTempDirectory();
  t.after(() => removeTempDirectory(root));

  fs.writeFileSync(
    path.join(root, 'valid.json'),
    '{"ok":true}'
  );

  fs.writeFileSync(
    path.join(root, 'invalid.json'),
    '{bad'
  );

  const agent = createAgent({
    config: createTestConfig(root),
    logger: createSilentLogger()
  });

  const result = await agent.execute(
    'repository.validate-json',
    {
      paths: ['valid.json', 'invalid.json']
    }
  );

  assert.equal(result.status, 'succeeded');
  assert.equal(result.data.status, 'failed');
  assert.equal(result.data.passed, 1);
  assert.equal(result.data.failed, 1);
});

test('agent rejects invalid JSON validation batches', async (t) => {
  const root = createTempDirectory();
  t.after(() => removeTempDirectory(root));

  const agent = createAgent({
    config: createTestConfig(root),
    logger: createSilentLogger()
  });

  for (const paths of [
    [],
    'file.json',
    Array(101).fill('a.json')
  ]) {
    const result = await agent.execute(
      'repository.validate-json',
      { paths }
    );

    assert.equal(result.status, 'failed');
    assert.equal(result.error.code, 'INVALID_PARAMETERS');
  }
});

test('agent refuses to inspect symlinked files', async (t) => {
  const root = createTempDirectory();
  const outside = createTempDirectory();

  t.after(() => removeTempDirectory(root));
  t.after(() => removeTempDirectory(outside));

  fs.writeFileSync(
    path.join(outside, 'secret.txt'),
    'private'
  );

  try {
    fs.symlinkSync(
      path.join(outside, 'secret.txt'),
      path.join(root, 'link.txt')
    );
  } catch (error) {
    if (canCreateSymlinks(error)) {
      t.skip(`Symlink creation unavailable: ${error.code}`);
      return;
    }

    throw error;
  }

  const agent = createAgent({
    config: createTestConfig(root),
    logger: createSilentLogger()
  });

  const result = await agent.execute(
    'repository.inspect-file',
    {
      path: 'link.txt'
    }
  );

  assert.equal(result.status, 'failed');

  assert.ok([
    'UNSAFE_FILE',
    'PATH_NOT_ALLOWED'
  ].includes(result.error.code));
});

test('backup task rejects unsupported scopes', async (t) => {
  const root = createTempDirectory();
  t.after(() => removeTempDirectory(root));

  const agent = createAgent({
    config: createTestConfig(root),
    logger: createSilentLogger()
  });

  const result = await agent.execute(
    'backup.create',
    {
      scope: 'external'
    }
  );

  assert.equal(result.status, 'failed');
  assert.equal(
    result.error.code,
    'INVALID_BACKUP_SCOPE'
  );
});

/* -------------------------------------------------------------------------- */
/* Logger sanitization tests                                                  */
/* -------------------------------------------------------------------------- */

test('logger identifies sensitive metadata keys', () => {
  assert.equal(isSensitiveKey('apiToken'), true);
  assert.equal(isSensitiveKey('password'), true);
  assert.equal(isSensitiveKey('privateKey'), true);
  assert.equal(isSensitiveKey('requestId'), false);
});

test('logger redacts sensitive metadata keys recursively', () => {
  const sanitized = sanitizeValue({
    username: 'example',
    apiToken: 'sensitive-value',
    nested: {
      clientSecret: 'another-secret'
    }
  });

  assert.equal(sanitized.username, 'example');
  assert.equal(sanitized.apiToken, '[REDACTED]');
  assert.equal(
    sanitized.nested.clientSecret,
    '[REDACTED]'
  );
});

test('logger sanitizes known credential patterns in strings', () => {
  const value = sanitizeString(
    'Authorization: Bearer abcdefghijklmnopqrstuvwxyz123456'
  );

  assert.doesNotMatch(
    value,
    /Bearer abcdefghijklmnopqrstuvwxyz123456/
  );

  assert.match(value, /\[REDACTED\]/);
});

test('logger handles circular metadata safely', () => {
  const value = {};
  value.self = value;

  const sanitized = sanitizeValue(value);

  assert.equal(sanitized.self, '[Circular]');
});

test('logger handles oversized strings', () => {
  const sanitized = sanitizeString(
    'a'.repeat(5000),
    100
  );

  assert.ok(sanitized.length < 200);
  assert.match(sanitized, /\[TRUNCATED\]/);
});

test('logger serializes Error objects safely', () => {
  const error = new Error('Example failure');

  error.code = 'TEST_FAILURE';
  error.apiToken = 'must-not-be-exposed';

  const sanitized = sanitizeValue(error);

  assert.equal(sanitized.name, 'Error');
  assert.equal(sanitized.message, 'Example failure');
  assert.equal(sanitized.code, 'TEST_FAILURE');
});

/* -------------------------------------------------------------------------- */
/* Logger configuration tests                                                 */
/* -------------------------------------------------------------------------- */

test('logger rejects invalid output configuration', () => {
  assert.throws(
    () => createLogger({ level: 'trace' }),
    /Unsupported log level/
  );

  assert.throws(
    () => createLogger({ destination: 'file' }),
    /filePath is required/
  );

  assert.throws(
    () => createLogger({ format: 'xml' }),
    /Logger format must/
  );

  assert.throws(
    () => createLogger({ destination: 'network' }),
    /Logger destination must/
  );
});

test('logger supports silent severity level', () => {
  const logger = createLogger({
    level: 'silent',
    destination: 'console'
  });

  assert.equal(logger.level, 'silent');
  assert.equal(logger.isLevelEnabled('debug'), false);
  assert.equal(logger.isLevelEnabled('info'), false);
  assert.equal(logger.isLevelEnabled('fatal'), false);
  assert.equal(logger.isLevelEnabled('silent'), false);
});

test('logger rejects invalid numeric limits', () => {
  for (const property of [
    'maxFileBytes',
    'maxFiles',
    'maxDepth',
    'maxArrayItems',
    'maxStringLength',
    'maxMetadataKeys'
  ]) {
    assert.throws(
      () => createLogger({
        [property]: 0
      }),
      new RegExp(`${property} must be a positive integer`)
    );
  }
});

/* -------------------------------------------------------------------------- */
/* Logger file integration tests                                              */
/* -------------------------------------------------------------------------- */

test('logger writes valid JSON records to a file', async (t) => {
  const root = createTempDirectory();
  t.after(() => removeTempDirectory(root));

  const logPath = path.join(root, 'logs', 'agent.log');

  const logger = createLogger({
    service: 'medorbits-test',
    level: 'info',
    format: 'json',
    destination: 'file',
    filePath: logPath
  });

  try {
    assert.equal(
      logger.info('Agent started', {
        version: '1.1.0'
      }),
      true
    );

    await logger.close();

    const contents = fs.readFileSync(logPath, 'utf8').trim();
    const record = JSON.parse(contents);

    assert.equal(record.level, 'info');
    assert.equal(record.service, 'medorbits-test');
    assert.equal(record.message, 'Agent started');
    assert.equal(record.version, '1.1.0');
  } finally {
    await logger.close();
  }
});

test('child loggers preserve contextual metadata', async (t) => {
  const root = createTempDirectory();
  t.after(() => removeTempDirectory(root));

  const logPath = path.join(root, 'agent.log');

  const logger = createLogger({
    service: 'medorbits-test',
    destination: 'file',
    filePath: logPath
  });

  const child = logger.child({
    module: 'task-runner',
    taskId: 'TASK-001'
  });

  try {
    child.info('Task started');

    await logger.close();

    const records = fs.readFileSync(logPath, 'utf8')
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line));

    assert.equal(records.length, 1);
    assert.equal(records[0].module, 'task-runner');
    assert.equal(records[0].taskId, 'TASK-001');
    assert.equal(records[0].message, 'Task started');
  } finally {
    await logger.close();
  }
});

test('logger redacts secrets in file output', async (t) => {
  const root = createTempDirectory();
  t.after(() => removeTempDirectory(root));

  const logPath = path.join(root, 'agent.log');

  const logger = createLogger({
    destination: 'file',
    filePath: logPath
  });

  try {
    logger.info('Authentication event', {
      apiToken: 'sensitive-token',
      username: 'test-user'
    });

    await logger.close();

    const contents = fs.readFileSync(logPath, 'utf8');

    assert.doesNotMatch(contents, /sensitive-token/);
    assert.match(contents, /\[REDACTED\]/);
    assert.match(contents, /test-user/);
  } finally {
    await logger.close();
  }
});

test('logger prevents metadata from overwriting reserved fields', async (t) => {
  const root = createTempDirectory();
  t.after(() => removeTempDirectory(root));

  const logPath = path.join(root, 'agent.log');

  const logger = createLogger({
    service: 'medorbits-test',
    destination: 'file',
    filePath: logPath
  });

  try {
    logger.info('Original message', {
      level: 'fatal',
      service: 'attacker-service',
      message: 'Forged message'
    });

    await logger.close();

    const record = JSON.parse(
      fs.readFileSync(logPath, 'utf8').trim()
    );

    assert.equal(record.level, 'info');
    assert.equal(record.service, 'medorbits-test');
    assert.equal(record.message, 'Original message');

    assert.equal(record.metadata_level, 'fatal');
    assert.equal(record.metadata_service, 'attacker-service');
    assert.equal(record.metadata_message, 'Forged message');
  } finally {
    await logger.close();
  }
});

test('logger rotates files when the configured size is exceeded', async (t) => {
  const root = createTempDirectory();
  t.after(() => removeTempDirectory(root));

  const logPath = path.join(root, 'agent.log');

  const logger = createLogger({
    destination: 'file',
    filePath: logPath,
    maxFileBytes: 300,
    maxFiles: 2,
    maxStringLength: 100
  });

  try {
    for (let index = 0; index < 10; index += 1) {
      logger.info(`Rotation test record ${index}`, {
        data: 'x'.repeat(80)
      });
    }

    await logger.close();

    assert.equal(fs.existsSync(logPath), true);
    assert.equal(fs.existsSync(`${logPath}.1`), true);

    assert.ok(
      fs.statSync(logPath).size <= 300,
      'Current log file should remain within the configured size limit.'
    );
  } finally {
    await logger.close();
  }
});

test('logger rejects a symbolic-link log destination', (t) => {
  const root = createTempDirectory();
  const outside = createTempDirectory();

  t.after(() => removeTempDirectory(root));
  t.after(() => removeTempDirectory(outside));

  const outsideFile = path.join(outside, 'outside.log');
  const linkPath = path.join(root, 'linked.log');

  fs.writeFileSync(outsideFile, 'outside');

  try {
    fs.symlinkSync(outsideFile, linkPath, 'file');
  } catch (error) {
    if (canCreateSymlinks(error)) {
      t.skip(`Symlink creation unavailable: ${error.code}`);
      return;
    }

    throw error;
  }

  assert.throws(
    () => createLogger({
      destination: 'file',
      filePath: linkPath
    }),
    /Symbolic-link log destinations are not allowed/
  );
});

/* -------------------------------------------------------------------------- */
/* Request ID tests                                                           */
/* -------------------------------------------------------------------------- */

test('logger generates unique request IDs', () => {
  const { createRequestId } = require('../utils/logger');

  const first = createRequestId();
  const second = createRequestId();

  assert.equal(typeof first, 'string');
  assert.equal(typeof second, 'string');
  assert.ok(first.length > 0);
  assert.notEqual(first, second);
});
