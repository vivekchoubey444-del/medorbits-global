
'use strict';

/**
 * MedOrbits Local Agent -- Ollama Chat Example
 * File: /local-agent/src/examples/ollama-chat.js
 * Version: 1.2.0
 *
 * Runtime: Node.js 20+
 *
 * Usage:
 *   node local-agent/src/examples/ollama-chat.js
 *
 * Environment:
 *   OLLAMA_HOST=http://127.0.0.1:11434
 *   OLLAMA_MODEL=llama3.2
 *   OLLAMA_TIMEOUT_MS=60000
 *   OLLAMA_SYSTEM_PROMPT="You are a coding assistant."
 *   OLLAMA_PROMPT="Explain repository syntax checking."
 */

const {
  createOllamaService
} = require('../services/ollama-services');

const DEFAULTS = Object.freeze({
  host: 'http://127.0.0.1:11434',
  model: 'llama3.2',
  timeoutMs: 60000,
  systemPrompt: 'You are a concise coding assistant.',
  prompt: 'Explain what a repository syntax check does.'
});

function getConfiguration(environment = process.env) {
  const timeoutMs = environment.OLLAMA_TIMEOUT_MS === undefined
    ? DEFAULTS.timeoutMs
    : Number(environment.OLLAMA_TIMEOUT_MS);

  if (
    !Number.isSafeInteger(timeoutMs) ||
    timeoutMs < 1000 ||
    timeoutMs > 3600000
  ) {
    throw new Error(
      'OLLAMA_TIMEOUT_MS must be between 1000 and 3600000.'
    );
  }

  const host = environment.OLLAMA_HOST || DEFAULTS.host;
  const model = environment.OLLAMA_MODEL || DEFAULTS.model;
  const systemPrompt =
    environment.OLLAMA_SYSTEM_PROMPT || DEFAULTS.systemPrompt;
  const prompt = environment.OLLAMA_PROMPT || DEFAULTS.prompt;

  for (const [name, value] of Object.entries({
    OLLAMA_HOST: host,
    OLLAMA_MODEL: model,
    OLLAMA_SYSTEM_PROMPT: systemPrompt,
    OLLAMA_PROMPT: prompt
  })) {
    if (typeof value !== 'string' || value.trim() === '') {
      throw new Error(`${name} must be a non-empty string.`);
    }
  }

  return Object.freeze({
    host: host.trim(),
    model: model.trim(),
    timeoutMs,
    systemPrompt: systemPrompt.trim(),
    prompt: prompt.trim()
  });
}

function validateNodeVersion() {
  const major = Number(process.versions.node.split('.')[0]);

  if (!Number.isInteger(major) || major < 20) {
    throw new Error(
      'MedOrbits Ollama integration requires Node.js 20 or newer.'
    );
  }
}

async function main(options = {}) {
  let service;

  try {
    validateNodeVersion();

    const config = getConfiguration(
      options.environment || process.env
    );

    const createService =
      options.createService || createOllamaService;

    service = createService({
      host: config.host,
      model: config.model,
      timeoutMs: config.timeoutMs
    });

    if (
      !service ||
      typeof service.health !== 'function' ||
      typeof service.chat !== 'function'
    ) {
      throw new Error(
        'Ollama service does not implement the required health() and chat() methods.'
      );
    }

    process.stdout.write('Connecting to Ollama...\n');

    const health = await service.health();

    if (!health || health.ok !== true) {
      const reason =
        health?.error?.message ||
        health?.message ||
        'Ollama did not report a healthy connection.';

      throw new Error(`Ollama is unavailable: ${reason}`);
    }

    process.stdout.write(
      `Connected. Model: ${config.model}\n\n`
    );

    const response = await service.chat({
      messages: [
        {
          role: 'system',
          content: config.systemPrompt
        },
        {
          role: 'user',
          content: config.prompt
        }
      ]
    });

    const answer = response?.message?.content;

    if (typeof answer !== 'string' || answer.trim() === '') {
      throw new Error(
        'Ollama returned an empty or invalid chat response.'
      );
    }

    process.stdout.write('Ollama response:\n\n');
    process.stdout.write(`${answer.trim()}\n`);

    return {
      status: 'succeeded',
      model: config.model,
      response: answer.trim()
    };
  } catch (error) {
    const message =
      error && typeof error.message === 'string'
        ? error.message
        : 'An unexpected Ollama error occurred.';

    process.stderr.write(
      `Ollama example failed: ${message}\n`
    );

    process.exitCode = 1;

    return {
      status: 'failed',
      error: message
    };
  } finally {
    if (service && typeof service.close === 'function') {
      try {
        await service.close();
      } catch (error) {
        process.stderr.write(
          `Ollama cleanup warning: ${error.message || 'Unable to close service.'}\n`
        );

        if (process.exitCode === undefined) {
          process.exitCode = 1;
        }
      }
    }
  }
}

if (require.main === module) {
  main().catch(() => {
    process.exitCode = 1;
  });
}

module.exports = {
  DEFAULTS,
  getConfiguration,
  validateNodeVersion,
  main
};
