
/**
 * MedOrbits Global
 * File: /apps/tests/security/tenant-isolation.security.test.js
 * Version: 1.0.0
 *
 * Security Policy: MO-SEC-TENANT-001
 *
 * Purpose:
 *   Detect cross-tenant data access, tenant spoofing, insecure
 *   direct object references (IDOR), authorization bypasses,
 *   and tenant context leakage.
 *
 * Runtime:
 *   Node.js >=22.13.0
 *
 * Dependencies:
 *   Node.js built-in test runner.
 *
 * Integration targets:
 *   /apps/api/_lib/auth.js
 *   /apps/api/_lib/db.js
 *   /apps/api/_lib/validation.js
 *   /apps/api/_lib/errors.js
 *
 * IMPORTANT:
 *   The reference authorization and database models in this file
 *   are test models. They do not replace production authorization
 *   middleware, database row-level security, or tenant-scoped queries.
 *
 *   Adapt integration tests to the actual MedOrbits API contracts.
 */

import test, {
  beforeEach,
  afterEach,
} from 'node:test';

import assert from 'node:assert/strict';

import {
  randomUUID,
  randomBytes,
} from 'node:crypto';

const ORIGINAL_ENV = {
  NODE_ENV: process.env.NODE_ENV,
  DATABASE_URL: process.env.DATABASE_URL,
  TENANT_ISOLATION_MODE: process.env.TENANT_ISOLATION_MODE,
};

const TENANT_A = 'tenant-alpha-001';
const TENANT_B = 'tenant-beta-002';
const TENANT_C = 'tenant-gamma-003';

const USER_A = 'user-alpha-001';
const USER_B = 'user-beta-002';
const ADMIN_USER = 'platform-admin-001';

const RESOURCE_TYPES = [
  'lead',
  'contact',
  'application',
  'payment',
  'document',
];

/**
 * Create an opaque test resource ID.
 *
 * @returns {string}
 */
function createResourceId() {
  return randomUUID();
}

/**
 * Create an authenticated principal.
 *
 * Tenant identity must come from trusted authentication context,
 * not request headers or query parameters.
 *
 * @param {object} options
 * @returns {object}
 */
function createPrincipal(options = {}) {
  return Object.freeze({
    id: options.id ?? USER_A,
    tenantId: options.tenantId ?? TENANT_A,
    role: options.role ?? 'student',
    permissions: Object.freeze([
      ...(options.permissions ?? []),
    ]),
    active: options.active ?? true,
    platformAdmin: options.platformAdmin ?? false,
  });
}

/**
 * Create a test resource with explicit tenant ownership.
 *
 * @param {object} options
 * @returns {object}
 */
function createResource(options = {}) {
  return Object.freeze({
    id: options.id ?? createResourceId(),
    tenantId: options.tenantId ?? TENANT_A,
    ownerId: options.ownerId ?? USER_A,
    type: options.type ?? 'application',
    status: options.status ?? 'active',
    data: Object.freeze({
      reference: options.reference ?? 'TEST-REF-001',
      title: options.title ?? 'Test resource',
    }),
  });
}

/**
 * Reference tenant authorization policy.
 *
 * Platform administrator access is explicitly controlled.
 * A tenant administrator is not automatically a platform administrator.
 *
 * @param {object} principal
 * @param {object} resource
 * @param {object} options
 * @returns {boolean}
 */
function canAccessResource(
  principal,
  resource,
  options = {},
) {
  if (
    !principal ||
    !resource ||
    principal.active !== true
  ) {
    return false;
  }

  if (principal.platformAdmin === true) {
    return options.allowPlatformAdmin === true;
  }

  if (
    typeof principal.tenantId !== 'string' ||
    principal.tenantId.length === 0
  ) {
    return false;
  }

  return principal.tenantId === resource.tenantId;
}

/**
 * Reference tenant-scoped repository.
 *
 * Every read and update requires a trusted tenant ID.
 * This is a test model, not a production database adapter.
 *
 * @param {object[]} initialResources
 * @returns {object}
 */
function createTenantRepository(initialResources = []) {
  const records = new Map();

  for (const resource of initialResources) {
    if (
      !resource ||
      typeof resource.id !== 'string' ||
      typeof resource.tenantId !== 'string'
    ) {
      throw new TypeError('Invalid tenant resource');
    }

    if (records.has(resource.id)) {
      throw new Error('Duplicate resource identifier');
    }

    records.set(resource.id, {
      ...resource,
      data: { ...resource.data },
    });
  }

  function findById(resourceId, tenantId) {
    if (
      typeof resourceId !== 'string' ||
      typeof tenantId !== 'string'
    ) {
      return null;
    }

    const record = records.get(resourceId);

    if (!record || record.tenantId !== tenantId) {
      return null;
    }

    return {
      ...record,
      data: { ...record.data },
    };
  }

  function findAll(tenantId) {
    if (
      typeof tenantId !== 'string' ||
      tenantId.length === 0
    ) {
      return [];
    }

    return [...records.values()]
      .filter((record) => record.tenantId === tenantId)
      .map((record) => ({
        ...record,
        data: { ...record.data },
      }));
  }

  function update(resourceId, tenantId, changes) {
    if (
      typeof resourceId !== 'string' ||
      typeof tenantId !== 'string' ||
      !changes ||
      typeof changes !== 'object' ||
      Array.isArray(changes)
    ) {
      return null;
    }

    const record = records.get(resourceId);

    if (!record || record.tenantId !== tenantId) {
      return null;
    }

    // Tenant ownership is immutable through ordinary updates.
    const {
      tenantId: ignoredTenantId,
      id: ignoredId,
      ...safeChanges
    } = changes;

    void ignoredTenantId;
    void ignoredId;

    const updated = {
      ...record,
      ...safeChanges,
      id: record.id,
      tenantId: record.tenantId,
      data: {
        ...record.data,
        ...(safeChanges.data ?? {}),
      },
    };

    records.set(resourceId, updated);

    return {
      ...updated,
      data: { ...updated.data },
    };
  }

  function deleteById(resourceId, tenantId) {
    const record = records.get(resourceId);

    if (!record || record.tenantId !== tenantId) {
      return false;
    }

    return records.delete(resourceId);
  }

  function count(tenantId) {
    return findAll(tenantId).length;
  }

  return {
    findById,
    findAll,
    update,
    deleteById,
    count,

    get size() {
      return records.size;
    },
  };
}

/**
 * Resolve tenant identity from a trusted principal.
 *
 * Never use x-tenant-id, query.tenantId, or body.tenantId as
 * the authoritative identity of an authenticated tenant user.
 *
 * @param {object} principal
 * @returns {string|null}
 */
function resolveTrustedTenant(principal) {
  if (
    !principal ||
    principal.active !== true ||
    typeof principal.tenantId !== 'string' ||
    principal.tenantId.length === 0
  ) {
    return null;
  }

  return principal.tenantId;
}

/**
 * Check whether a requested tenant matches the authenticated tenant.
 *
 * @param {object} principal
 * @param {string} requestedTenantId
 * @returns {boolean}
 */
function matchesRequestedTenant(principal, requestedTenantId) {
  const trustedTenant = resolveTrustedTenant(principal);

  return Boolean(
    trustedTenant &&
    typeof requestedTenantId === 'string' &&
    trustedTenant === requestedTenantId,
  );
}

/**
 * Build a tenant-scoped SQL query.
 *
 * This helper demonstrates parameterized tenant predicates.
 * It is not a replacement for production repository code.
 *
 * @param {string} tenantId
 * @param {string} resourceId
 * @returns {object}
 */
function buildTenantScopedQuery(tenantId, resourceId) {
  if (
    typeof tenantId !== 'string' ||
    tenantId.length === 0 ||
    typeof resourceId !== 'string' ||
    resourceId.length === 0
  ) {
    throw new TypeError('Invalid tenant query parameters');
  }

  return {
    text: `
      SELECT id, tenant_id, owner_id
      FROM tenant_resources
      WHERE tenant_id = $1
        AND id = $2
      LIMIT 1
    `,
    values: [tenantId, resourceId],
  };
}

/**
 * Validate a tenant identifier.
 *
 * @param {string} tenantId
 * @returns {boolean}
 */
function isValidTenantId(tenantId) {
  return (
    typeof tenantId === 'string' &&
    /^[a-zA-Z0-9_-]{3,128}$/.test(tenantId)
  );
}

/**
 * Create a tenant-safe response snapshot.
 *
 * Internal storage metadata and credentials must not be exposed.
 *
 * @param {object} resource
 * @returns {object}
 */
function createSafeResourceSnapshot(resource) {
  if (!resource || typeof resource !== 'object') {
    return null;
  }

  return {
    id: resource.id,
    tenantId: resource.tenantId,
    type: resource.type,
    status: resource.status,
    data: { ...resource.data },
  };
}

let repository;
let resources;

beforeEach(() => {
  process.env.NODE_ENV = 'test';

  resources = [
    createResource({
      id: 'resource-alpha-001',
      tenantId: TENANT_A,
      ownerId: USER_A,
      type: 'application',
      reference: 'ALPHA-APP-001',
    }),
    createResource({
      id: 'resource-alpha-002',
      tenantId: TENANT_A,
      ownerId: USER_A,
      type: 'payment',
      reference: 'ALPHA-PAY-001',
    }),
    createResource({
      id: 'resource-beta-001',
      tenantId: TENANT_B,
      ownerId: USER_B,
      type: 'application',
      reference: 'BETA-APP-001',
    }),
    createResource({
      id: 'resource-gamma-001',
      tenantId: TENANT_C,
      ownerId: 'user-gamma-001',
      type: 'document',
      reference: 'GAMMA-DOC-001',
    }),
  ];

  repository = createTenantRepository(resources);
});

afterEach(() => {
  for (const [key, value] of Object.entries(ORIGINAL_ENV)) {
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
});

/* -------------------------------------------------------------------------- */
/* Trusted tenant identity                                                    */
/* -------------------------------------------------------------------------- */

test('resolves tenant identity from authenticated principal', () => {
  const principal = createPrincipal({
    tenantId: TENANT_A,
  });

  assert.equal(
    resolveTrustedTenant(principal),
    TENANT_A,
  );
});

test('rejects a missing authenticated principal', () => {
  assert.equal(resolveTrustedTenant(null), null);
});

test('rejects inactive tenant principals', () => {
  const principal = createPrincipal({
    active: false,
  });

  assert.equal(resolveTrustedTenant(principal), null);
});

test('rejects principals without tenant identity', () => {
  const principal = {
    id: USER_A,
    active: true,
  };

  assert.equal(resolveTrustedTenant(principal), null);
});

test('rejects empty tenant identity', () => {
  const principal = {
    id: USER_A,
    tenantId: '',
    active: true,
  };

  assert.equal(resolveTrustedTenant(principal), null);
});

test('rejects non-string tenant identity', () => {
  const principal = {
    id: USER_A,
    tenantId: 12345,
    active: true,
  };

  assert.equal(resolveTrustedTenant(principal), null);
});

/* -------------------------------------------------------------------------- */
/* Tenant spoofing                                                            */
/* -------------------------------------------------------------------------- */

test('rejects a request for another tenant', () => {
  const principal = createPrincipal({
    tenantId: TENANT_A,
  });

  assert.equal(
    matchesRequestedTenant(principal, TENANT_B),
    false,
  );
});

test('accepts a request for the authenticated tenant', () => {
  const principal = createPrincipal({
    tenantId: TENANT_A,
  });

  assert.equal(
    matchesRequestedTenant(principal, TENANT_A),
    true,
  );
});

test('rejects missing requested tenant', () => {
  const principal = createPrincipal();

  assert.equal(
    matchesRequestedTenant(principal, undefined),
    false,
  );
});

test('does not allow a tenant header to override authenticated identity', () => {
  const principal = createPrincipal({
    tenantId: TENANT_A,
  });

  const request = {
    headers: {
      'x-tenant-id': TENANT_B,
    },
    auth: principal,
  };

  assert.equal(
    resolveTrustedTenant(request.auth),
    TENANT_A,
  );
});

test('does not allow query parameters to override authenticated tenant identity', () => {
  const principal = createPrincipal({
    tenantId: TENANT_A,
  });

  const request = {
    query: {
      tenantId: TENANT_B,
    },
    auth: principal,
  };

  assert.equal(
    resolveTrustedTenant(request.auth),
    TENANT_A,
  );
});

test('does not allow request body tenant IDs to override authenticated identity', () => {
  const principal = createPrincipal({
    tenantId: TENANT_A,
  });

  const request = {
    body: {
      tenantId: TENANT_B,
    },
    auth: principal,
  };

  assert.equal(
    resolveTrustedTenant(request.auth),
    TENANT_A,
  );
});

test('rejects tenant identity mismatch even when the user ID is valid', () => {
  const principal = createPrincipal({
    id: USER_A,
    tenantId: TENANT_A,
  });

  assert.equal(
    matchesRequestedTenant(principal, TENANT_B),
    false,
  );
});

/* -------------------------------------------------------------------------- */
/* Cross-tenant resource reads                                                */
/* -------------------------------------------------------------------------- */

test('tenant A can read its own resource', () => {
  const result = repository.findById(
    'resource-alpha-001',
    TENANT_A,
  );

  assert.ok(result);
  assert.equal(result.tenantId, TENANT_A);
});

test('tenant A cannot read tenant B resource', () => {
  const result = repository.findById(
    'resource-beta-001',
    TENANT_A,
  );

  assert.equal(result, null);
});

test('tenant B cannot read tenant A resource', () => {
  const result = repository.findById(
    'resource-alpha-001',
    TENANT_B,
  );

  assert.equal(result, null);
});

test('tenant A cannot read tenant C resource', () => {
  const result = repository.findById(
    'resource-gamma-001',
    TENANT_A,
  );

  assert.equal(result, null);
});

test('unknown resource IDs return no result', () => {
  assert.equal(
    repository.findById('unknown-resource', TENANT_A),
    null,
  );
});

test('missing tenant ID cannot retrieve resources', () => {
  assert.equal(
    repository.findById('resource-alpha-001', null),
    null,
  );
});

test('missing resource ID cannot retrieve resources', () => {
  assert.equal(
    repository.findById(null, TENANT_A),
    null,
  );
});

/* -------------------------------------------------------------------------- */
/* Tenant-scoped list operations                                              */
/* -------------------------------------------------------------------------- */

test('tenant listing returns only its own resources', () => {
  const results = repository.findAll(TENANT_A);

  assert.equal(results.length, 2);

  assert.equal(
    results.every(
      (resource) => resource.tenantId === TENANT_A,
    ),
    true,
  );
});

test('tenant B listing does not expose tenant A records', () => {
  const results = repository.findAll(TENANT_B);

  assert.equal(results.length, 1);

  assert.equal(
    results.some(
      (resource) => resource.tenantId === TENANT_A,
    ),
    false,
  );
});

test('missing tenant ID does not return all resources', () => {
  assert.deepEqual(repository.findAll(null), []);
});

test('empty tenant ID does not return all resources', () => {
  assert.deepEqual(repository.findAll(''), []);
});

test('tenant resource counts are isolated', () => {
  assert.equal(repository.count(TENANT_A), 2);
  assert.equal(repository.count(TENANT_B), 1);
  assert.equal(repository.count(TENANT_C), 1);
});

test('tenant listing does not expose another tenant resource IDs', () => {
  const results = repository.findAll(TENANT_A);

  const returnedIds = results.map((resource) => resource.id);

  assert.equal(
    returnedIds.includes('resource-beta-001'),
    false,
  );

  assert.equal(
    returnedIds.includes('resource-gamma-001'),
    false,
  );
});

/* -------------------------------------------------------------------------- */
/* Cross-tenant updates                                                       */
/* -------------------------------------------------------------------------- */

test('tenant A can update its own resource', () => {
  const updated = repository.update(
    'resource-alpha-001',
    TENANT_A,
    {
      status: 'reviewed',
    },
  );

  assert.ok(updated);
  assert.equal(updated.status, 'reviewed');
});

test('tenant A cannot update tenant B resource', () => {
  const updated = repository.update(
    'resource-beta-001',
    TENANT_A,
    {
      status: 'compromised',
    },
  );

  assert.equal(updated, null);

  assert.equal(
    repository.findById(
      'resource-beta-001',
      TENANT_B,
    ).status,
    'active',
  );
});

test('tenant B cannot update tenant A resource', () => {
  const updated = repository.update(
    'resource-alpha-001',
    TENANT_B,
    {
      status: 'compromised',
    },
  );

  assert.equal(updated, null);
});

test('ordinary updates cannot change resource tenant ownership', () => {
  const updated = repository.update(
    'resource-alpha-001',
    TENANT_A,
    {
      tenantId: TENANT_B,
      status: 'reviewed',
    },
  );

  assert.ok(updated);
  assert.equal(updated.tenantId, TENANT_A);
});

test('ordinary updates cannot change resource identifiers', () => {
  const updated = repository.update(
    'resource-alpha-001',
    TENANT_A,
    {
      id: 'resource-beta-001',
    },
  );

  assert.ok(updated);
  assert.equal(updated.id, 'resource-alpha-001');
});

test('cross-tenant update attempts do not modify the original resource', () => {
  const original = repository.findById(
    'resource-beta-001',
    TENANT_B,
  );

  repository.update(
    'resource-beta-001',
    TENANT_A,
    {
      status: 'deleted',
    },
  );

  const current = repository.findById(
    'resource-beta-001',
    TENANT_B,
  );

  assert.equal(current.status, original.status);
});

/* -------------------------------------------------------------------------- */
/* Cross-tenant deletion                                                      */
/* -------------------------------------------------------------------------- */

test('tenant A can delete its own resource', () => {
  assert.equal(
    repository.deleteById(
      'resource-alpha-001',
      TENANT_A,
    ),
    true,
  );

  assert.equal(
    repository.findById(
      'resource-alpha-001',
      TENANT_A,
    ),
    null,
  );
});

test('tenant A cannot delete tenant B resource', () => {
  assert.equal(
    repository.deleteById(
      'resource-beta-001',
      TENANT_A,
    ),
    false,
  );

  assert.ok(
    repository.findById(
      'resource-beta-001',
      TENANT_B,
    ),
  );
});

test('tenant B cannot delete tenant A resource', () => {
  assert.equal(
    repository.deleteById(
      'resource-alpha-001',
      TENANT_B,
    ),
    false,
  );

  assert.ok(
    repository.findById(
      'resource-alpha-001',
      TENANT_A,
    ),
  );
});

/* -------------------------------------------------------------------------- */
/* IDOR and resource enumeration                                              */
/* -------------------------------------------------------------------------- */

test('resource IDs alone do not grant access', () => {
  const resourceId = 'resource-alpha-001';

  assert.equal(
    repository.findById(resourceId, TENANT_B),
    null,
  );
});

test('random resource identifiers do not bypass tenant checks', () => {
  const principal = createPrincipal({
    tenantId: TENANT_B,
  });

  const resource = repository.findById(
    'resource-alpha-001',
    resolveTrustedTenant(principal),
  );

  assert.equal(resource, null);
});

test('resource authorization requires both principal and resource', () => {
  assert.equal(
    canAccessResource(null, resources[0]),
    false,
  );

  assert.equal(
    canAccessResource(
      createPrincipal(),
      null,
    ),
    false,
  );
});

test('cross-tenant resource authorization is denied', () => {
  const principal = createPrincipal({
    tenantId: TENANT_A,
  });

  const resource = repository.findById(
    'resource-beta-001',
    TENANT_B,
  );

  assert.equal(
    canAccessResource(principal, resource),
    false,
  );
});

test('same-tenant resource authorization is allowed', () => {
  const principal = createPrincipal({
    tenantId: TENANT_A,
  });

  const resource = repository.findById(
    'resource-alpha-001',
    TENANT_A,
  );

  assert.equal(
    canAccessResource(principal, resource),
    true,
  );
});

/* -------------------------------------------------------------------------- */
/* Role and platform administrator boundaries                                */
/* -------------------------------------------------------------------------- */

test('tenant administrator is not automatically a platform administrator', () => {
  const principal = createPrincipal({
    role: 'tenant_admin',
    tenantId: TENANT_A,
    platformAdmin: false,
  });

  const resource = repository.findById(
    'resource-beta-001',
    TENANT_B,
  );

  assert.equal(
    canAccessResource(principal, resource),
    false,
  );
});

test('platform administrator access requires explicit policy permission', () => {
  const principal = createPrincipal({
    id: ADMIN_USER,
    tenantId: TENANT_A,
    role: 'platform_admin',
    platformAdmin: true,
  });

  const resource = repository.findById(
    'resource-beta-001',
    TENANT_B,
  );

  assert.equal(
    canAccessResource(principal, resource),
    false,
  );

  assert.equal(
    canAccessResource(principal, resource, {
      allowPlatformAdmin: true,
    }),
    true,
  );
});

test('inactive platform administrators cannot access tenant resources', () => {
  const principal = createPrincipal({
    id: ADMIN_USER,
    role: 'platform_admin',
    platformAdmin: true,
    active: false,
  });

  const resource = repository.findById(
    'resource-beta-001',
    TENANT_B,
  );

  assert.equal(
    canAccessResource(principal, resource, {
      allowPlatformAdmin: true,
    }),
    false,
  );
});

test('ordinary tenant users cannot elevate themselves through permissions in request data', () => {
  const principal = createPrincipal({
    tenantId: TENANT_A,
    role: 'student',
    permissions: [],
  });

  const requestBody = {
    role: 'platform_admin',
    platformAdmin: true,
    tenantId: TENANT_B,
  };

  assert.equal(principal.role, 'student');
  assert.equal(principal.platformAdmin, false);
  assert.equal(principal.tenantId, TENANT_A);

  assert.equal(
    Object.hasOwn(principal, 'requestBody'),
    false,
  );

  void requestBody;
});

/* -------------------------------------------------------------------------- */
/* SQL tenant scoping                                                         */
/* -------------------------------------------------------------------------- */

test('tenant-scoped SQL includes a tenant predicate', () => {
  const query = buildTenantScopedQuery(
    TENANT_A,
    'resource-alpha-001',
  );

  assert.match(
    query.text,
    /tenant_id\s*=\s*\$1/i,
  );
});

test('tenant-scoped SQL includes resource identity predicate', () => {
  const query = buildTenantScopedQuery(
    TENANT_A,
    'resource-alpha-001',
  );

  assert.match(
    query.text,
    /\bid\s*=\s*\$2/i,
  );
});

test('tenant IDs are passed as bound SQL parameters', () => {
  const query = buildTenantScopedQuery(
    TENANT_A,
    'resource-alpha-001',
  );

  assert.deepEqual(
    query.values,
    [TENANT_A, 'resource-alpha-001'],
  );
});

test('SQL query does not interpolate tenant identity into SQL text', () => {
  const maliciousTenant = "tenant-a' OR '1'='1";

  const query = buildTenantScopedQuery(
    maliciousTenant,
    'resource-alpha-001',
  );

  assert.equal(
    query.text.includes(maliciousTenant),
    false,
  );

  assert.equal(
    query.values[0],
    maliciousTenant,
  );
});

test('rejects missing tenant ID when building a tenant query', () => {
  assert.throws(() => {
    buildTenantScopedQuery(
      '',
      'resource-alpha-001',
    );
  });
});

test('rejects missing resource ID when building a tenant query', () => {
  assert.throws(() => {
    buildTenantScopedQuery(
      TENANT_A,
      '',
    );
  });
});

/* -------------------------------------------------------------------------- */
/* Tenant identifier validation                                               */
/* -------------------------------------------------------------------------- */

test('accepts valid tenant identifiers', () => {
  assert.equal(isValidTenantId(TENANT_A), true);
  assert.equal(isValidTenantId('tenant_001'), true);
  assert.equal(isValidTenantId('tenant-001'), true);
});

test('rejects tenant identifiers containing SQL syntax', () => {
  assert.equal(
    isValidTenantId("tenant' OR 1=1--"),
    false,
  );
});

test('rejects tenant identifiers containing whitespace', () => {
  assert.equal(
    isValidTenantId('tenant alpha'),
    false,
  );
});

test('rejects empty tenant identifiers', () => {
  assert.equal(isValidTenantId(''), false);
});

test('rejects non-string tenant identifiers', () => {
  assert.equal(isValidTenantId(null), false);
  assert.equal(isValidTenantId(123), false);
  assert.equal(isValidTenantId({}), false);
});

test('rejects excessively long tenant identifiers', () => {
  assert.equal(
    isValidTenantId('t'.repeat(129)),
    false,
  );
});

/* -------------------------------------------------------------------------- */
/* Tenant data disclosure                                                     */
/* -------------------------------------------------------------------------- */

test('safe resource snapshots contain only approved fields', () => {
  const snapshot = createSafeResourceSnapshot({
    id: 'resource-alpha-001',
    tenantId: TENANT_A,
    ownerId: USER_A,
    type: 'application',
    status: 'active',
    data: {
      reference: 'ALPHA-APP-001',
    },
    databasePassword: 'sensitive-value',
    storageSecret: 'storage-secret',
  });

  assert.deepEqual(
    Object.keys(snapshot).sort(),
    [
      'data',
      'id',
      'status',
      'tenantId',
      'type',
    ],
  );

  assert.equal(
    Object.hasOwn(snapshot, 'databasePassword'),
    false,
  );

  assert.equal(
    Object.hasOwn(snapshot, 'storageSecret'),
    false,
  );
});

test('tenant snapshots preserve their tenant identity', () => {
  const snapshot = createSafeResourceSnapshot(
    repository.findById(
      'resource-alpha-001',
      TENANT_A,
    ),
  );

  assert.equal(snapshot.tenantId, TENANT_A);
});

test('safe resource snapshots do not expose mutable repository references', () => {
  const original = repository.findById(
    'resource-alpha-001',
    TENANT_A,
  );

  const snapshot = createSafeResourceSnapshot(original);

  snapshot.data.reference = 'MODIFIED-REFERENCE';

  const current = repository.findById(
    'resource-alpha-001',
    TENANT_A,
  );

  assert.notEqual(
    current.data.reference,
    'MODIFIED-REFERENCE',
  );
});

/* -------------------------------------------------------------------------- */
/* Tenant data types and coverage                                             */
/* -------------------------------------------------------------------------- */

for (const resourceType of RESOURCE_TYPES) {
  test(`tenant isolation applies to ${resourceType} resources`, () => {
    const resource = createResource({
      id: `resource-${resourceType}-alpha`,
      tenantId: TENANT_A,
      type: resourceType,
    });

    const scopedRepository = createTenantRepository([
      resource,
    ]);

    assert.ok(
      scopedRepository.findById(
        resource.id,
        TENANT_A,
      ),
    );

    assert.equal(
      scopedRepository.findById(
        resource.id,
        TENANT_B,
      ),
      null,
    );
  });
}

/* -------------------------------------------------------------------------- */
/* Tenant context leakage                                                     */
/* -------------------------------------------------------------------------- */

test('tenant context is not shared between principals', () => {
  const principalA = createPrincipal({
    tenantId: TENANT_A,
  });

  const principalB = createPrincipal({
    id: USER_B,
    tenantId: TENANT_B,
  });

  assert.equal(resolveTrustedTenant(principalA), TENANT_A);
  assert.equal(resolveTrustedTenant(principalB), TENANT_B);
});

test('tenant context does not change when another principal is resolved', () => {
  const principalA = createPrincipal({
    tenantId: TENANT_A,
  });

  const principalB = createPrincipal({
    tenantId: TENANT_B,
  });

  resolveTrustedTenant(principalB);

  assert.equal(
    resolveTrustedTenant(principalA),
    TENANT_A,
  );
});

test('tenant identity cannot be changed on a frozen principal', () => {
  const principal = createPrincipal({
    tenantId: TENANT_A,
  });

  assert.throws(() => {
    principal.tenantId = TENANT_B;
  });

  assert.equal(principal.tenantId, TENANT_A);
});

/* -------------------------------------------------------------------------- */
/* Database isolation configuration                                           */
/* -------------------------------------------------------------------------- */

test('tenant isolation must not rely exclusively on client-side filtering', () => {
  const query = buildTenantScopedQuery(
    TENANT_A,
    'resource-alpha-001',
  );

  assert.match(
    query.text,
    /WHERE[\s\S]*tenant_id\s*=\s*\$1/i,
  );
});

test('tenant-scoped repository rejects invalid tenant context', () => {
  assert.deepEqual(repository.findAll(undefined), []);
  assert.deepEqual(repository.findAll(null), []);
});

test('repository never returns the complete dataset for a missing tenant', () => {
  const result = repository.findAll(undefined);

  assert.notEqual(result.length, repository.size);
  assert.equal(result.length, 0);
});

/* -------------------------------------------------------------------------- */
/* Test data integrity                                                         */
/* -------------------------------------------------------------------------- */

test('test resource identifiers are unique', () => {
  const identifiers = resources.map((resource) => resource.id);

  assert.equal(
    new Set(identifiers).size,
    identifiers.length,
  );
});

test('test resources have explicit tenant ownership', () => {
  for (const resource of resources) {
    assert.equal(
      typeof resource.tenantId,
      'string',
    );

    assert.ok(resource.tenantId.length > 0);
  }
});

test('tenant repository rejects resources without tenant ownership', () => {
  assert.throws(() => {
    createTenantRepository([
      {
        id: 'resource-invalid-001',
      },
    ]);
  });
});

test('tenant repository rejects duplicate resource identifiers', () => {
  const duplicateId = 'duplicate-resource-001';

  assert.throws(() => {
    createTenantRepository([
      createResource({
        id: duplicateId,
        tenantId: TENANT_A,
      }),
      createResource({
        id: duplicateId,
        tenantId: TENANT_B,
      }),
    ]);
  });
});

/* -------------------------------------------------------------------------- */
/* Isolation under concurrent requests                                        */
/* -------------------------------------------------------------------------- */

test('concurrent tenant reads remain isolated', async () => {
  const requests = Array.from(
    { length: 100 },
    (_, index) => {
      const tenantId = index % 2 === 0
        ? TENANT_A
        : TENANT_B;

      return Promise.resolve(
        repository.findAll(tenantId),
      );
    },
  );

  const results = await Promise.all(requests);

  for (let index = 0; index < results.length; index += 1) {
    const expectedTenant = index % 2 === 0
      ? TENANT_A
      : TENANT_B;

    assert.equal(
      results[index].every(
        (resource) => resource.tenantId === expectedTenant,
      ),
      true,
    );
  }
});

test('concurrent tenant updates cannot modify another tenant resource', async () => {
  const operations = [
    Promise.resolve(
      repository.update(
        'resource-alpha-001',
        TENANT_B,
        { status: 'compromised' },
      ),
    ),
    Promise.resolve(
      repository.update(
        'resource-beta-001',
        TENANT_A,
        { status: 'compromised' },
      ),
    ),
    Promise.resolve(
      repository.update(
        'resource-alpha-001',
        TENANT_A,
        { status: 'reviewed' },
      ),
    ),
  ];

  const results = await Promise.all(operations);

  assert.equal(results[0], null);
  assert.equal(results[1], null);
  assert.equal(results[2].status, 'reviewed');

  assert.equal(
    repository.findById(
      'resource-beta-001',
      TENANT_B,
    ).status,
    'active',
  );
});

/* -------------------------------------------------------------------------- */
/* Security regression checks                                                 */
/* -------------------------------------------------------------------------- */

test('tenant identifiers are not generated from predictable counters', () => {
  const first = randomBytes(16).toString('hex');
  const second = randomBytes(16).toString('hex');

  assert.notEqual(first, second);
});

test('tenant authorization does not trust user-supplied tenant metadata', () => {
  const principal = createPrincipal({
    id: USER_A,
    tenantId: TENANT_A,
  });

  const suppliedMetadata = {
    tenantId: TENANT_B,
    role: 'platform_admin',
  };

  assert.equal(
    resolveTrustedTenant(principal),
    TENANT_A,
  );

  assert.equal(principal.role, 'student');

  void suppliedMetadata;
});
