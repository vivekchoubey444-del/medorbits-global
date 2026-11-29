
'use strict';

/**
 * MedOrbits Local Agent
 * File: /local-agent/src/examples/providor-registry.js
 * Version: 1.2.0
 *
 * Purpose:
 *   Demonstrate provider registration, health checking,
 *   chat execution, and resource cleanup.
 *
 * Runtime: Node.js 20+
 *
 * Usage:
 *   node local-agent/src/examples/providor-registry.js
 */

const {
  createProviderRegistry
} = require('../services/provider-interface');

const {
  createOllamaProvider
} = require('../services/ollama-provider');

const {
  createOllamaService
} = require('../services/ollama-services');

const DEFAULTS = Object.freeze({
  host: 'http://127.0.0.1:11434',
  model: 'llama3.2',
  timeoutMs: 60000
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
    throw new Error('Invalid OLLAMA_TIMEOUT_MS configuration.');
  }

  const host = environment.OLLAMA_HOST || DEFAULTS.host;
  const model = environment.OLLAMA_MODEL || DEFAULTS.model;

  if (
    typeof host !== 'string' ||
    host.trim() === '' ||
    typeof model !== 'string' ||
    model.trim() === ''
  ) {
    throw new Error('OLLAMA_HOST and OLLAMA_MODEL must be non-empty.');
  }

  return Object.freeze({
    host: host.trim(),
    model: model.trim(),
    timeoutMs
  });
}

async function main(options = {}) {
  let service;
  let registry;
  let registryOwnsProvider = false;

  try {
    const nodeMajor = Number(process.versions.node.split('.')[0]);

    if (nodeMajor < 20) {
      throw new Error('Node.js 20 or newer is required.');
    }

    const config = getConfiguration(
      options.environment || process.env
    );

    const serviceFactory =
      options.createService || createOllamaService;

    const providerFactory =
      options.createProvider || createOllamaProvider;

    const registryFactory =
      options.createRegistry || createProviderRegistry;

    service = serviceFactory({
      host: config.host,
      model: config.model,
      timeoutMs: config.timeoutMs
    });

    if (
      !service ||
      typeof service.health !== 'function' ||
      typeof service.close !== 'function'
    ) {
      throw new Error('Invalid Ollama service implementation.');
    }

    const provider = providerFactory({
      service,
      model: config.model,
      timeoutMs: config.timeoutMs
    });

    if (!provider) {
      throw new Error('Unable to create Ollama provider.');
    }

    registry = registryFactory();

    if (
      !registry ||
      typeof registry.register !== 'function' ||
      typeof registry.healthAll !== 'function'
    ) {
      throw new Error('Invalid provider registry implementation.');
    }

    registry.register('ollama', provider);
    registryOwnsProvider = true;

    process.stdout.write('Checking registered providers...\n');

    const health = await registry.healthAll();

    process.stdout.write(
      `${JSON.stringify(health, null, 2)}\n`
    );

    const ollamaHealth = health.find(
      (item) => item.name === 'ollama'
    );

    if (!ollamaHealth || ollamaHealth.ok !== true) {
      throw new Error('The registered Ollama provider is unhealthy.');
    }

    if (typeof provider.runChat !== 'function') {
      throw new Error(
        'Ollama provider does not implement runChat().'
      );
    }

    process.stdout.write('\nSending chat request...\n\n');

    const result = await provider.runChat({
      messages: [
        {
          role: 'system',
          content: 'You are a helpful, concise assistant for MedOrbits.'
        },
        {
          role: 'user',
          content: 'Say hello to MedOrbits.'
        }
      ]
    });

    const content = result?.content;

    if (typeof content !== 'string' || content.trim() === '') {
      throw new Error('The provider returned an empty response.');
    }

    process.stdout.write('Provider response:\n');
    process.stdout.write(`${content.trim()}\n`);

    return {
      status: 'succeeded',
      provider: 'ollama',
      model: config.model,
      response: content.trim()
    };
  } catch (error) {
    process.stderr.write(
      `Provider example failed: ${
        error.message || 'Unexpected provider error.'
      }\n`
    );

    process.exitCode = 1;

    return {
      status: 'failed',
      error: error.message || 'Unexpected provider error.'
    };
  } finally {
    if (registryOwnsProvider && registry) {
      try {
        if (typeof registry.closeAll === 'function') {
          await registry.closeAll();
        } else if (typeof registry.unregisterAsync === 'function') {
          await registry.unregisterAsync('ollama');
        } else if (service && typeof service.close === 'function') {
          await service.close();
        }
      } catch (error) {
        process.stderr.write(
          `Provider cleanup warning: ${
            error.message || 'Unable to close provider resources.'
          }\n`
        );

        process.exitCode = 1;
      }
    } else if (service && typeof service.close === 'function') {
      try {
        await service.close();
      } catch {
        process.stderr.write('Ollama service cleanup failed.\n');
        process.exitCode = 1;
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
  main
};
