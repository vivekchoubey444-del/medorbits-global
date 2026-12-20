#!/usr/bin/env node
'use strict';

// =============================================================================
// MEDORBITS GLOBAL
// =============================================================================
//
// File: scripts/run-ci-tests.js
// Version: 1.0.0
//
// PURPOSE:
//   Centralized CI test and validation runner.
//
// FEATURES:
//   - Sequential test execution.
//   - Configurable task list.
//   - Execution timeout.
//   - Structured result reporting.
//   - Non-zero exit code on failure.
//   - No shell command execution.
//   - Graceful interruption handling.
//
// REQUIREMENTS:
//   - Node.js >= 22.0.0
//
// =============================================================================

import { spawn } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(SCRIPT_DIR, '..');

const CONFIG = Object.freeze({
  timeoutMs: 120_000,
  outputLimit: 100_000,
  nodeExecutable: process.execPath,
  stopOnFailure: true,
  tasks: [
    {
      name: 'JavaScript syntax validation',
      command: process.execPath,
      args: [
        '--check',
        'server.js'
      ],
      optional: true
    },
    {
      name: 'Node.js environment check',
      command: process.execPath,
      args: [
        '--version'
      ],
      optional: false
    },
    {
      name: 'NPM environment check',
      command: 'npm',
      args: [
        '--version'
      ],
      optional: false
    }
  ]
});

const state = {
  running: false,
  interrupted: false,
  activeChild: null,
  results: []
};

function log(level, message) {
  const timestamp = new Date().toISOString();

  process.stdout.write(
    `[${timestamp}] [${level.toUpperCase()}] ${message}\n`
  );
}

function truncateOutput(value, limit = CONFIG.outputLimit) {
  if (value.length <= limit) {
    return value;
  }

  return `${value.slice(0, limit)}\n[Output truncated]`;
}

function createResult(task, status, durationMs, details = {}) {
  return {
    name: task.name,
    status,
    durationMs: Number(durationMs.toFixed(2)),
    ...details
  };
}

function validateTask(task) {
  if (!task || typeof task !== 'object') {
    throw new TypeError('Task must be an object.');
  }

  if (
    typeof task.name !== 'string' ||
    !task.name.trim()
  ) {
    throw new TypeError('Task name is required.');
  }

  if (
    typeof task.command !== 'string' ||
    !task.command.trim()
  ) {
    throw new TypeError(`Command missing for task: ${task.name}`);
  }

  if (
    !Array.isArray(task.args) ||
    !task.args.every((arg) => typeof arg === 'string')
  ) {
    throw new TypeError(`Invalid arguments for task: ${task.name}`);
  }

  if (task.cwd && typeof task.cwd !== 'string') {
    throw new TypeError(`Invalid working directory: ${task.name}`);
  }
}

function runTask(task) {
  return new Promise((resolve) => {
    const startedAt = performance.now();
    let stdout = '';
    let stderr = '';
    let settled = false;
    let timedOut = false;

    try {
      validateTask(task);
    } catch (error) {
      resolve(
        createResult(task, 'failed', 0, {
          error: error.message
        })
      );
      return;
    }

    log('info', `Starting: ${task.name}`);

    const child = spawn(
      task.command,
      task.args,
      {
        cwd: task.cwd
          ? path.resolve(PROJECT_ROOT, task.cwd)
          : PROJECT_ROOT,
        env: {
          ...process.env,
          CI: 'true',
          FORCE_COLOR: '0'
        },
        shell: false,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe']
      }
    );

    state.activeChild = child;

    const timer = setTimeout(() => {
      timedOut = true;

      log(
        'error',
        `Timeout reached: ${task.name}`
      );

      child.kill('SIGTERM');

      const forceKill = setTimeout(() => {
        if (!child.killed) {
          child.kill('SIGKILL');
        }
      }, 5000);

      forceKill.unref();
    }, CONFIG.timeoutMs);

    function appendOutput(current, chunk) {
      return truncateOutput(
        current + chunk.toString()
      );
    }

    child.stdout.on('data', (chunk) => {
      stdout = appendOutput(stdout, chunk);
    });

    child.stderr.on('data', (chunk) => {
      stderr = appendOutput(stderr, chunk);
    });

    function finish(status, details = {}) {
      if (settled) {
        return;
      }

      settled = true;
      clearTimeout(timer);

      if (state.activeChild === child) {
        state.activeChild = null;
      }

      const durationMs =
        performance.now() - startedAt;

      const result = createResult(
        task,
        status,
        durationMs,
        {
          stdout,
          stderr,
          ...details
        }
      );

      state.results.push(result);

      log(
        status === 'passed' ? 'success' : 'error',
        `${task.name}: ${status} (${durationMs.toFixed(0)} ms)`
      );

      resolve(result);
    }

    child.on('error', (error) => {
      finish('failed', {
        error: error.message
      });
    });

    child.on('close', (code, signal) => {
      if (state.interrupted) {
        finish('interrupted', {
          exitCode: code,
          signal
        });
        return;
      }

      if (timedOut) {
        finish('timeout', {
          exitCode: code,
          signal
        });
        return;
      }

      finish(code === 0 ? 'passed' : 'failed', {
        exitCode: code,
        signal
      });
    });
  });
}

function printSummary() {
  const passed = state.results.filter(
    (item) => item.status === 'passed'
  ).length;

  const failed = state.results.filter(
    (item) => item.status === 'failed'
  ).length;

  const timedOut = state.results.filter(
    (item) => item.status === 'timeout'
  ).length;

  const interrupted = state.results.filter(
    (item) => item.status === 'interrupted'
  ).length;

  const total = state.results.length;

  log('info', '========================================');
  log('info', 'MEDORBITS CI TEST SUMMARY');
  log('info', '========================================');
  log('info', `Total:       ${total}`);
  log('info', `Passed:      ${passed}`);
  log('info', `Failed:      ${failed}`);
  log('info', `Timed out:   ${timedOut}`);
  log('info', `Interrupted: ${interrupted}`);

  for (const result of state.results) {
    log(
      'info',
      `${result.status.toUpperCase()} - ${result.name}`
    );
  }

  log('info', '========================================');
}

function handleInterruption(signal) {
  if (state.interrupted) {
    return;
  }

  state.interrupted = true;

  log('warning', `Received ${signal}. Stopping CI runner.`);

  if (state.activeChild) {
    state.activeChild.kill('SIGTERM');
  }
}

async function main() {
  if (state.running) {
    throw new Error('CI runner is already running.');
  }

  state.running = true;

  log('info', 'MedOrbits Global CI runner started.');
  log('info', `Project root: ${PROJECT_ROOT}`);

  for (const task of CONFIG.tasks) {
    if (state.interrupted) {
      break;
    }

    const result = await runTask(task);

    if (
      result.status !== 'passed' &&
      CONFIG.stopOnFailure
    ) {
      if (task.optional && result.status === 'failed') {
        log(
          'warning',
          `Optional task failed: ${task.name}`
        );
        continue;
      }

      break;
    }
  }

  printSummary();

  const hasFailure = state.results.some(
    (result) =>
      result.status === 'failed' ||
      result.status === 'timeout' ||
      result.status === 'interrupted'
  );

  if (state.interrupted) {
    process.exitCode = 130;
  } else if (hasFailure) {
    process.exitCode = 1;
  } else {
    process.exitCode = 0;
    log('success', 'CI runner completed successfully.');
  }
}

process.on('SIGINT', () => handleInterruption('SIGINT'));
process.on('SIGTERM', () => handleInterruption('SIGTERM'));

main().catch((error) => {
  log('error', error.stack || error.message);
  process.exitCode = 1;
});
