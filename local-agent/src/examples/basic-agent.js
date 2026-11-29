
'use strict';

/**
 * MedOrbits Local Agent
 * File: /local-agent/src/examples/basic-agent.js
 * Version: 1.2.0
 *
 * Purpose:
 *   Demonstrate basic initialization and execution of the local agent.
 *
 * Runtime: Node.js 20+
 *
 * Usage:
 *   node local-agent/src/examples/basic-agent.js
 *
 * Custom repository:
 *   MEDORBITS_REPO_ROOT=/path/to/repository \
 *   node local-agent/src/examples/basic-agent.js
 */

const path = require('node:path');

const {
  VERSION,
  createAgent,
  loadConfiguration
} = require('../index');

async function main() {
  let agent;

  try {
    // Enforce the minimum supported Node.js version.
    const nodeMajor = Number(process.versions.node.split('.')[0]);

    if (!Number.isInteger(nodeMajor) || nodeMajor < 20) {
      throw new Error(
        'MedOrbits Local Agent requires Node.js 20 or newer.'
      );
    }

    // Resolve the repository root.
    const repositoryRoot = path.resolve(
      process.env.MEDORBITS_REPO_ROOT || process.cwd()
    );

    // Load and validate configuration.
    const config = loadConfiguration({
      ...process.env,
      MEDORBITS_REPO_ROOT: repositoryRoot
    });

    // Initialize the agent.
    agent = createAgent({ config });

    // Execute the registered status task.
    const result = await agent.execute('agent.status');

    // Display structured output.
    process.stdout.write(
      `${JSON.stringify({
        agentVersion: VERSION,
        example: 'basic-agent',
        repositoryRoot: config.repositoryRoot,
        result
      }, null, 2)}\n`
    );

    // Report unsuccessful task execution.
    if (result.status !== 'succeeded') {
      process.exitCode = 1;
    }

    return result;
  } catch (error) {
    const errorResult = {
      example: 'basic-agent',
      status: 'failed',
      error: {
        code: error.code || 'BASIC_AGENT_ERROR',
        message: error.code
          ? error.message
          : 'The basic agent example could not complete.'
      }
    };

    process.stderr.write(
      `${JSON.stringify(errorResult, null, 2)}\n`
    );

    process.exitCode = 1;

    return errorResult;
  }
}

if (require.main === module) {
  main().catch(() => {
    process.exitCode = 1;
  });
}

module.exports = {
  main
};
