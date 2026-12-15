/**
 * MedOrbits Global
 * File: /apps/tests/unit/db.test.js
 * Version: 1.0.0
 *
 * Purpose:
 *   Unit tests for the PostgreSQL database adapter.
 *
 * Test runner:
 *   node --test apps/tests/unit/db.test.js
 *
 * Requirements:
 *   - Node.js >=22
 *   - Test-only Pool injection in api/_lib/db.js
 *   - No live PostgreSQL connection required
 */

import {
  after,
  beforeEach,
  describe,
  it,
} from 'node:test';

import assert from 'node:assert/strict';

import {
  configureDatabaseForTests,
  resetDatabaseForTests,
  query,
  transaction,
  healthCheck,
  getPoolStats,
  closePool,
} from '../../api/_lib/db.js';

/* -------------------------------------------------------------------------- */
/* Mock PostgreSQL client                                                     */
/* -------------------------------------------------------------------------- */

class MockPool {
  static instances = [];

  constructor(options = {}) {
    this.options = options;
    this.ended = false;
    this.totalCount = 0;
    this.idleCount = 0;
    this.waitingCount = 0;
    this.queryCalls = [];
    this.connectCalls = 0;
    this.endCalls = 0;

    this.nextQueryResult = {
      rows: [{ result: 1 }],
      rowCount: 1,
    };

    this.queryError = null;
    this.connectError = null;
    this.endError = null;

    MockPool.instances.push(this);
  }

  async query(text, values = []) {
    if (this.ended) {
      throw new Error('Pool has been closed');
    }

    this.queryCalls.push({ text, values });

    if (this.queryError) {
      throw this.queryError;
    }

    return this.nextQueryResult;
  }

  async connect() {
    if (this.ended) {
      throw new Error('Pool has been closed');
    }

    this.connectCalls += 1;

    if (this.connectError) {
      throw this.connectError;
    }

    const client = {
      queryCalls: [],
      released: false,
      releaseCalls: 0,

      query: async (text, values = []) => {
        client.queryCalls.push({ text, values });

        if (this.queryError) {
          throw this.queryError;
        }

        return this.nextQueryResult;
      },

      release: () => {
        client.released = true;
        client.releaseCalls += 1;
      },
    };

    return client;
  }

  async end() {
    this.endCalls += 1;

    if (this.endError) {
      throw this.endError;
    }

    this.ended = true;
  }

  setResult(result) {
    this.nextQueryResult = result;
  }

  setQueryError(error) {
    this.queryError = error;
  }

  setConnectError(error) {
    this.connectError = error;
  }
}

/* -------------------------------------------------------------------------- */
/* Test setup                                                                 */
/* -------------------------------------------------------------------------- */

function getMockPool() {
  const pool = MockPool.instances.at(-1);

  assert.ok(pool, 'Expected a mock PostgreSQL pool instance');

  return pool;
}

beforeEach(() => {
  MockPool.instances = [];

  configureDatabaseForTests({
    Pool: MockPool,
  });
});

after(async () => {
  await resetDatabaseForTests();
});

/* -------------------------------------------------------------------------- */
/* Module exports                                                             */
/* -------------------------------------------------------------------------- */

describe('Database adapter exports', () => {
  it('exports the required database functions', () => {
    assert.equal(typeof query, 'function');
    assert.equal(typeof transaction, 'function');
    assert.equal(typeof healthCheck, 'function');
    assert.equal(typeof getPoolStats, 'function');
    assert.equal(typeof closePool, 'function');
  });

  it('exports database test configuration hooks', () => {
    assert.equal(typeof configureDatabaseForTests, 'function');
    assert.equal(typeof resetDatabaseForTests, 'function');
  });
});

/* -------------------------------------------------------------------------- */
/* Pool initialization                                                        */
/* -------------------------------------------------------------------------- */

describe('Database pool initialization', () => {
  it('creates a pool when the first database operation is executed', async () => {
    await query('SELECT 1');

    assert.equal(MockPool.instances.length, 1);
  });

  it('reuses the existing pool for subsequent queries', async () => {
    await query('SELECT 1');
    await query('SELECT 2');

    assert.equal(MockPool.instances.length, 1);
  });

  it('does not create a new pool for every query', async () => {
    await query('SELECT 1');
    await query('SELECT 2');
    await query('SELECT 3');

    const pool = getMockPool();

    assert.equal(MockPool.instances.length, 1);
    assert.equal(pool.queryCalls.length, 3);
  });

  it('passes query parameters to the PostgreSQL driver', async () => {
    const values = ['student@example.com', 'active'];

    await query(
      'SELECT * FROM users WHERE email = $1 AND status = $2',
      values,
    );

    const pool = getMockPool();

    assert.deepEqual(pool.queryCalls[0].values, values);
  });

  it('preserves parameterized SQL instead of interpolating values', async () => {
    const sql = 'SELECT * FROM users WHERE id = $1';

    await query(sql, ['user-123']);

    const pool = getMockPool();

    assert.equal(pool.queryCalls[0].text, sql);
    assert.deepEqual(pool.queryCalls[0].values, ['user-123']);
  });
});

/* -------------------------------------------------------------------------- */
/* Query execution                                                            */
/* -------------------------------------------------------------------------- */

describe('Database query execution', () => {
  it('returns the PostgreSQL query result', async () => {
    const expected = {
      rows: [{ id: 1, name: 'Test User' }],
      rowCount: 1,
    };

    const pool = getMockPool();

    pool.setResult(expected);

    const result = await query('SELECT * FROM users');

    assert.deepEqual(result, expected);
  });

  it('supports queries without parameters', async () => {
    await query('SELECT NOW()');

    const pool = getMockPool();

    assert.deepEqual(pool.queryCalls[0].values, []);
  });

  it('supports empty parameter arrays', async () => {
    await query('SELECT 1', []);

    const pool = getMockPool();

    assert.deepEqual(pool.queryCalls[0].values, []);
  });

  it('propagates PostgreSQL query errors', async () => {
    const expectedError = new Error('Database query failed');

    const pool = getMockPool();

    pool.setQueryError(expectedError);

    await assert.rejects(
      query('SELECT * FROM missing_table'),
      (error) => {
        assert.equal(error, expectedError);
        return true;
      },
    );
  });

  it('does not silently convert database failures into successful results', async () => {
    const pool = getMockPool();

    pool.setQueryError(new Error('Connection refused'));

    await assert.rejects(
      query('SELECT 1'),
      /Connection refused/,
    );
  });
});

/* -------------------------------------------------------------------------- */
/* Transactions                                                               */
/* -------------------------------------------------------------------------- */

describe('Database transactions', () => {
  it('executes a transaction callback', async () => {
    let callbackExecuted = false;

    const result = await transaction(async (client) => {
      callbackExecuted = true;

      assert.ok(client);
      assert.equal(typeof client.query, 'function');

      return 'transaction-result';
    });

    assert.equal(callbackExecuted, true);
    assert.equal(result, 'transaction-result');
  });

  it('starts a transaction before executing the callback', async () => {
    let clientReference;

    await transaction(async (client) => {
      clientReference = client;
      await client.query('SELECT 1');
    });

    const statements = clientReference.queryCalls.map(
      (call) => call.text.trim().toUpperCase(),
    );

    assert.equal(statements[0], 'BEGIN');
    assert.equal(statements.at(-1), 'COMMIT');
  });

  it('commits a successful transaction', async () => {
    let clientReference;

    await transaction(async (client) => {
      clientReference = client;
      await client.query('INSERT INTO test_table (name) VALUES ($1)', ['test']);
    });

    const statements = clientReference.queryCalls.map(
      (call) => call.text.trim().toUpperCase(),
    );

    assert.ok(statements.includes('COMMIT'));
  });

  it('rolls back a failed transaction', async () => {
    let clientReference;

    await assert.rejects(
      transaction(async (client) => {
        clientReference = client;

        await client.query('INSERT INTO test_table (name) VALUES ($1)', ['test']);

        throw new Error('Simulated transaction failure');
      }),
      /Simulated transaction failure/,
    );

    const statements = clientReference.queryCalls.map(
      (call) => call.text.trim().toUpperCase(),
    );

    assert.ok(statements.includes('ROLLBACK'));
    assert.ok(!statements.includes('COMMIT'));
  });

  it('releases the client after a successful transaction', async () => {
    let clientReference;

    await transaction(async (client) => {
      clientReference = client;
    });

    assert.equal(clientReference.released, true);
    assert.equal(clientReference.releaseCalls, 1);
  });

  it('releases the client after a failed transaction', async () => {
    let clientReference;

    await assert.rejects(
      transaction(async (client) => {
        clientReference = client;
        throw new Error('Transaction callback failed');
      }),
      /Transaction callback failed/,
    );

    assert.equal(clientReference.released, true);
    assert.equal(clientReference.releaseCalls, 1);
  });

  it('propagates connection acquisition errors', async () => {
    const pool = getMockPool();

    pool.setConnectError(new Error('Unable to acquire client'));

    await assert.rejects(
      transaction(async () => 'not-executed'),
      /Unable to acquire client/,
    );
  });

  it('does not execute the callback if client acquisition fails', async () => {
    const pool = getMockPool();

    pool.setConnectError(new Error('Connection unavailable'));

    let callbackExecuted = false;

    await assert.rejects(
      transaction(async () => {
        callbackExecuted = true;
      }),
      /Connection unavailable/,
    );

    assert.equal(callbackExecuted, false);
  });
});

/* -------------------------------------------------------------------------- */
/* Database health check                                                      */
/* -------------------------------------------------------------------------- */

describe('Database health check', () => {
  it('returns a successful health result when the database responds', async () => {
    const pool = getMockPool();

    pool.setResult({
      rows: [{ result: 1 }],
      rowCount: 1,
    });

    const result = await healthCheck();

    assert.ok(result);
  });

  it('executes a lightweight database query', async () => {
    await healthCheck();

    const pool = getMockPool();

    assert.ok(pool.queryCalls.length > 0);

    const statement = pool.queryCalls[0].text.toUpperCase();

    assert.match(statement, /SELECT/);
  });

  it('reports database failures instead of reporting healthy status', async () => {
    const pool = getMockPool();

    pool.setQueryError(new Error('Database unavailable'));

    const result = await healthCheck();

    assert.equal(result, false);
  });
});

/* -------------------------------------------------------------------------- */
/* Pool statistics                                                            */
/* -------------------------------------------------------------------------- */

describe('Database pool statistics', () => {
  it('returns pool statistics', async () => {
    await query('SELECT 1');

    const pool = getMockPool();

    pool.totalCount = 5;
    pool.idleCount = 3;
    pool.waitingCount = 2;

    const stats = getPoolStats();

    assert.ok(stats);
    assert.equal(typeof stats, 'object');
  });

  it('reports total, idle and waiting connections', async () => {
    await query('SELECT 1');

    const pool = getMockPool();

    pool.totalCount = 8;
    pool.idleCount = 5;
    pool.waitingCount = 3;

    const stats = getPoolStats();

    assert.equal(stats.totalCount, 8);
    assert.equal(stats.idleCount, 5);
    assert.equal(stats.waitingCount, 3);
  });
});

/* -------------------------------------------------------------------------- */
/* Pool shutdown                                                              */
/* -------------------------------------------------------------------------- */

describe('Database pool shutdown', () => {
  it('closes the PostgreSQL pool', async () => {
    await query('SELECT 1');

    const pool = getMockPool();

    await closePool();

    assert.equal(pool.ended, true);
    assert.equal(pool.endCalls, 1);
  });

  it('does not fail when closing an uninitialized pool', async () => {
    await assert.doesNotReject(closePool);
  });

  it('allows a fresh pool to be initialized after shutdown', async () => {
    await query('SELECT 1');

    const firstPool = getMockPool();

    await closePool();

    await query('SELECT 2');

    const secondPool = getMockPool();

    assert.notEqual(firstPool, secondPool);
    assert.equal(MockPool.instances.length, 2);
  });

  it('propagates pool shutdown errors', async () => {
    await query('SELECT 1');

    const pool = getMockPool();

    pool.endError = new Error('Pool shutdown failed');

    await assert.rejects(
      closePool(),
      /Pool shutdown failed/,
    );
  });
});

/* -------------------------------------------------------------------------- */
/* Test isolation                                                             */
/* -------------------------------------------------------------------------- */

describe('Database test isolation', () => {
  it('does not share pool instances between test configurations', async () => {
    await query('SELECT 1');

    const firstPool = getMockPool();

    await resetDatabaseForTests();

    MockPool.instances = [];

    configureDatabaseForTests({
      Pool: MockPool,
    });

    await query('SELECT 2');

    const secondPool = getMockPool();

    assert.notEqual(firstPool, secondPool);
  });

  it('resets the adapter without requiring a real database', async () => {
    await query('SELECT 1');

    await assert.doesNotReject(resetDatabaseForTests);
  });
});
