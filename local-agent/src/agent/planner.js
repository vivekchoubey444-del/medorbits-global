'use strict';

/**
 * MedOrbits Local Agent -- Task Planner
 * ============================================================================
 * File: src/agent/planner.js
 * Version: 1.2.0
 *
 * RESPONSIBILITIES
 *   - Deterministic task planning.
 *   - Task type and dependency validation.
 *   - Cycle detection and topological ordering.
 *   - Safe-by-default task classification.
 *   - Immutable plan generation.
 *   - Plan integrity hashing.
 *   - Resume planning.
 *   - Automatic dependency-aware execution waves.
 *   - Plan analytics and readiness reporting.
 *   - Task scheduling recommendations.
 *
 * SAFETY
 *   - Does not execute tasks.
 *   - Does not modify repository files.
 *   - Does not execute shell commands.
 *   - Does not install dependencies.
 *   - Does not bypass task dependencies.
 *
 * RUNTIME: Node.js 20+
 * DEPENDENCIES: Node.js built-ins only.
 * ============================================================================
 */

const crypto = require('node:crypto');

const PLANNER_VERSION = '1.2.0';

// =============================================================================
// 1. DEFAULT CONFIGURATION
// =============================================================================

const DEFAULTS = Object.freeze({
  maxTasks: 500,
  maxDependenciesPerTask: 50,
  maxDescriptionLength: 4000,
  maxPlanTitleLength: 200,
  maxArgsBytes: 100_000,

  allowUnknownTaskTypes: false,
  defaultReadOnly: true,

  maxExecutionWaves: 500,
  maxAnalysisSamples: 1000
});

const TASK_TYPES = Object.freeze([
  'audit',
  'check',
  'command',
  'create-file',
  'inspect-file',
  'inventory',
  'provider-health',
  'repository-status',
  'test',
  'validate-file'
]);

const MUTATING_TASK_TYPES = new Set([
  'command',
  'create-file'
]);

const READ_ONLY_TASK_TYPES = new Set([
  'audit',
  'check',
  'inspect-file',
  'inventory',
  'provider-health',
  'repository-status',
  'test',
  'validate-file'
]);

const VALID_STATUSES = new Set([
  'pending',
  'success',
  'failed',
  'skipped'
]);

// =============================================================================
// 2. ERROR HANDLING
// =============================================================================

class PlannerError extends Error {
  constructor(message, code = 'PLANNER_ERROR', options = {}) {
    super(
      message,
      options.cause ? { cause: options.cause } : undefined
    );

    this.name = 'PlannerError';
    this.code = code;
  }
}

// =============================================================================
// 3. GENERAL VALIDATION UTILITIES
// =============================================================================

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

function validateOptions(options = {}) {
  if (!isPlainObject(options)) {
    throw new PlannerError(
      'Planner options must be an object.',
      'INVALID_OPTIONS'
    );
  }

  const config = {
    ...DEFAULTS,
    ...options
  };

  const limits = {
    maxTasks: 10_000,
    maxDependenciesPerTask: 1000,
    maxDescriptionLength: 100_000,
    maxPlanTitleLength: 10_000,
    maxArgsBytes: 5_000_000,
    maxExecutionWaves: 10_000,
    maxAnalysisSamples: 100_000
  };

  for (const [key, maximum] of Object.entries(limits)) {
    if (
      !Number.isSafeInteger(config[key]) ||
      config[key] < 1 ||
      config[key] > maximum
    ) {
      throw new PlannerError(
        `${key} must be between 1 and ${maximum}.`,
        'INVALID_OPTIONS'
      );
    }
  }

  for (const key of [
    'allowUnknownTaskTypes',
    'defaultReadOnly'
  ]) {
    if (typeof config[key] !== 'boolean') {
      throw new PlannerError(
        `${key} must be a boolean.`,
        'INVALID_OPTIONS'
      );
    }
  }

  return Object.freeze(config);
}

function createId(prefix = 'plan') {
  return (
    `${prefix}_` +
    crypto.randomBytes(8).toString('hex')
  );
}

function normalizeText(
  value,
  field,
  maxLength,
  required = false
) {
  if (value === undefined || value === null) {
    if (required) {
      throw new PlannerError(
        `${field} is required.`,
        'INVALID_PLAN'
      );
    }

    return '';
  }

  if (typeof value !== 'string') {
    throw new PlannerError(
      `${field} must be a string.`,
      'INVALID_PLAN'
    );
  }

  const normalized = value.trim();

  if (required && !normalized) {
    throw new PlannerError(
      `${field} cannot be empty.`,
      'INVALID_PLAN'
    );
  }

  if (normalized.length > maxLength) {
    throw new PlannerError(
      `${field} exceeds its length limit.`,
      'INPUT_TOO_LARGE'
    );
  }

  if (/[\u0000-\u001F\u007F]/.test(normalized)) {
    throw new PlannerError(
      `${field} contains invalid control characters.`,
      'INVALID_PLAN'
    );
  }

  return normalized;
}

// =============================================================================
// 4. TASK TYPE CLASSIFICATION
// =============================================================================

function normalizeTaskType(value, options) {
  if (typeof value !== 'string') {
    throw new PlannerError(
      'Task type must be a string.',
      'INVALID_TASK_TYPE'
    );
  }

  const type = value.trim().toLowerCase();

  if (!/^[a-z][a-z0-9-]{0,63}$/.test(type)) {
    throw new PlannerError(
      'Task type has an invalid format.',
      'INVALID_TASK_TYPE'
    );
  }

  if (
    !options.allowUnknownTaskTypes &&
    !TASK_TYPES.includes(type)
  ) {
    throw new PlannerError(
      `Unsupported task type "${type}".`,
      'UNKNOWN_TASK_TYPE'
    );
  }

  return type;
}

function classifyTask(type) {
  if (READ_ONLY_TASK_TYPES.has(type)) {
    return 'read-only';
  }

  if (MUTATING_TASK_TYPES.has(type)) {
    return 'mutating';
  }

  return 'unknown';
}

// =============================================================================
// 5. SAFE JSON ARGUMENT HANDLING
// =============================================================================

/**
 * Clone JSON-compatible task arguments.
 * Rejects circular references, unsupported values and unsafe keys.
 */

function cloneSafeJson(value, maxBytes) {
  const seen = new WeakSet();

  function clone(input, depth = 0) {
    if (depth > 50) {
      throw new PlannerError(
        'Task arguments exceed the maximum nesting depth.',
        'INVALID_TASK_ARGS'
      );
    }

    if (
      input === null ||
      typeof input === 'string' ||
      typeof input === 'boolean'
    ) {
      return input;
    }

    if (typeof input === 'number') {
      if (!Number.isFinite(input)) {
        throw new PlannerError(
          'Task arguments cannot contain non-finite numbers.',
          'INVALID_TASK_ARGS'
        );
      }

      return input;
    }

    if (typeof input !== 'object') {
      throw new PlannerError(
        'Task arguments must contain JSON-compatible values.',
        'INVALID_TASK_ARGS'
      );
    }

    if (seen.has(input)) {
      throw new PlannerError(
        'Task arguments cannot contain circular references.',
        'INVALID_TASK_ARGS'
      );
    }

    seen.add(input);

    if (Array.isArray(input)) {
      const result = input.map(
        (item) => clone(item, depth + 1)
      );

      seen.delete(input);
      return result;
    }

    if (!isPlainObject(input)) {
      throw new PlannerError(
        'Task arguments must contain only plain objects.',
        'INVALID_TASK_ARGS'
      );
    }

    const result = {};

    for (const key of Object.keys(input)) {
      if (
        key === '__proto__' ||
        key === 'constructor' ||
        key === 'prototype'
      ) {
        throw new PlannerError(
          'Unsafe task argument key detected.',
          'INVALID_TASK_ARGS'
        );
      }

      result[key] = clone(
        input[key],
        depth + 1
      );
    }

    seen.delete(input);
    return result;
  }

  const cloned = clone(value);

  let serialized;

  try {
    serialized = JSON.stringify(cloned);
  } catch (error) {
    throw new PlannerError(
      'Unable to serialize task arguments.',
      'INVALID_TASK_ARGS',
      { cause: error }
    );
  }

  if (
    Buffer.byteLength(serialized, 'utf8') > maxBytes
  ) {
    throw new PlannerError(
      'Task arguments exceed their size limit.',
      'TASK_ARGS_TOO_LARGE'
    );
  }

  return cloned;
}

function deepFreeze(value, seen = new WeakSet()) {
  if (
    value === null ||
    typeof value !== 'object' ||
    seen.has(value)
  ) {
    return value;
  }

  seen.add(value);

  for (const key of Reflect.ownKeys(value)) {
    deepFreeze(value[key], seen);
  }

  return Object.freeze(value);
}

// =============================================================================
// 6. DEPENDENCY NORMALIZATION
// =============================================================================

function normalizeDependencies(
  value,
  taskId,
  options
) {
  if (value === undefined) {
    return [];
  }

  if (!Array.isArray(value)) {
    throw new PlannerError(
      `Dependencies for "${taskId}" must be an array.`,
      'INVALID_DEPENDENCIES'
    );
  }

  if (value.length > options.maxDependenciesPerTask) {
    throw new PlannerError(
      `Task "${taskId}" exceeds the dependency limit.`,
      'TOO_MANY_DEPENDENCIES'
    );
  }

  const seen = new Set();
  const dependencies = [];

  for (const item of value) {
    if (
      typeof item !== 'string' ||
      !item.trim()
    ) {
      throw new PlannerError(
        `Task "${taskId}" contains an invalid dependency.`,
        'INVALID_DEPENDENCIES'
      );
    }

    const dependency = item.trim();

    if (
      !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(dependency)
    ) {
      throw new PlannerError(
        `Task "${taskId}" contains an invalid dependency ID.`,
        'INVALID_DEPENDENCIES'
      );
    }

    if (dependency === taskId) {
      throw new PlannerError(
        `Task "${taskId}" cannot depend on itself.`,
        'DEPENDENCY_CYCLE'
      );
    }

    if (!seen.has(dependency)) {
      seen.add(dependency);
      dependencies.push(dependency);
    }
  }

  return dependencies;
}

// =============================================================================
// 7. TASK NORMALIZATION
// =============================================================================

function normalizeTask(input, index, options) {
  if (!isPlainObject(input)) {
    throw new PlannerError(
      `Task ${index + 1} must be an object.`,
      'INVALID_TASK'
    );
  }

  const id = normalizeText(
    input.id === undefined
      ? createId('task')
      : input.id,
    `Task ${index + 1} ID`,
    128,
    true
  );

  if (
    !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(id)
  ) {
    throw new PlannerError(
      `Task ID "${id}" has an invalid format.`,
      'INVALID_TASK_ID'
    );
  }

  const type = normalizeTaskType(
    input.type,
    options
  );

  const title = normalizeText(
    input.title === undefined
      ? type
      : input.title,
    `Task "${id}" title`,
    options.maxPlanTitleLength,
    true
  );

  const description = normalizeText(
    input.description,
    `Task "${id}" description`,
    options.maxDescriptionLength
  );

  const dependencies = normalizeDependencies(
    input.dependsOn,
    id,
    options
  );

  let defaultReadOnly;

  if (READ_ONLY_TASK_TYPES.has(type)) {
    defaultReadOnly = true;
  } else if (MUTATING_TASK_TYPES.has(type)) {
    defaultReadOnly = false;
  } else {
    defaultReadOnly = false;
  }

  const readOnly =
    input.readOnly === undefined
      ? defaultReadOnly
      : input.readOnly;

  if (typeof readOnly !== 'boolean') {
    throw new PlannerError(
      `Task "${id}" readOnly must be a boolean.`,
      'INVALID_TASK'
    );
  }

  if (
    MUTATING_TASK_TYPES.has(type) &&
    readOnly
  ) {
    throw new PlannerError(
      `Task "${id}" may have side effects and cannot be marked read-only.`,
      'INVALID_TASK'
    );
  }

  if (
    READ_ONLY_TASK_TYPES.has(type) &&
    !readOnly
  ) {
    throw new PlannerError(
      `Task "${id}" is classified as read-only.`,
      'INVALID_TASK'
    );
  }

  const priority =
    input.priority === undefined
      ? 50
      : input.priority;

  if (
    !Number.isInteger(priority) ||
    priority < 0 ||
    priority > 100
  ) {
    throw new PlannerError(
      `Task "${id}" priority must be between 0 and 100.`,
      'INVALID_PRIORITY'
    );
  }

  const required =
    input.required === undefined
      ? false
      : input.required;

  if (typeof required !== 'boolean') {
    throw new PlannerError(
      `Task "${id}" required must be a boolean.`,
      'INVALID_TASK'
    );
  }

  const args = input.args === undefined
    ? {}
    : input.args;

  if (!isPlainObject(args)) {
    throw new PlannerError(
      `Task "${id}" args must be a plain object.`,
      'INVALID_TASK_ARGS'
    );
  }

  const copiedArgs = cloneSafeJson(
    args,
    options.maxArgsBytes
  );

  return {
    id,
    type,
    title,
    description,
    dependsOn: dependencies,
    priority,
    required,
    readOnly,
    args: copiedArgs,
    status: 'pending'
  };
}

// =============================================================================
// 8. DEPENDENCY GRAPH VALIDATION
// =============================================================================

function assertUniqueTaskIds(tasks) {
  const ids = new Set();

  for (const task of tasks) {
    if (ids.has(task.id)) {
      throw new PlannerError(
        `Duplicate task ID "${task.id}".`,
        'DUPLICATE_TASK_ID'
      );
    }

    ids.add(task.id);
  }
}

function validateDependencies(tasks) {
  const taskById = new Map(
    tasks.map((task) => [task.id, task])
  );

  for (const task of tasks) {
    for (const dependencyId of task.dependsOn) {
      if (!taskById.has(dependencyId)) {
        throw new PlannerError(
          `Task "${task.id}" depends on unknown task "${dependencyId}".`,
          'UNKNOWN_DEPENDENCY'
        );
      }
    }
  }

  return taskById;
}

/**
 * Iterative cycle detection.
 * Uses a queue cursor instead of Array.shift().
 */

function detectCycles(tasks) {
  const indegree = new Map();
  const dependents = new Map();

  for (const task of tasks) {
    indegree.set(task.id, task.dependsOn.length);
    dependents.set(task.id, []);
  }

  for (const task of tasks) {
    for (const dependencyId of task.dependsOn) {
      dependents.get(dependencyId).push(task.id);
    }
  }

  const queue = [];

  for (const task of tasks) {
    if (indegree.get(task.id) === 0) {
      queue.push(task.id);
    }
  }

  let visitedCount = 0;

  for (let cursor = 0; cursor < queue.length; cursor += 1) {
    const id = queue[cursor];

    visitedCount += 1;

    for (const dependentId of dependents.get(id)) {
      const next = indegree.get(dependentId) - 1;

      indegree.set(dependentId, next);

      if (next === 0) {
        queue.push(dependentId);
      }
    }
  }

  if (visitedCount !== tasks.length) {
    const involved = [...indegree.entries()]
      .filter(([, degree]) => degree > 0)
      .map(([id]) => id);

    throw new PlannerError(
      `Dependency cycle detected involving: ${involved.slice(0, 20).join(', ')}`,
      'DEPENDENCY_CYCLE'
    );
  }

  return true;
}

// =============================================================================
// 9. DETERMINISTIC TOPOLOGICAL SORTING
// =============================================================================

function compareTasks(taskA, taskB) {
  return (
    taskB.priority - taskA.priority ||
    taskA.id.localeCompare(taskB.id)
  );
}

function topologicalSort(tasks) {
  const taskById = new Map(
    tasks.map((task) => [task.id, task])
  );

  const indegree = new Map();
  const dependents = new Map();

  for (const task of tasks) {
    indegree.set(task.id, task.dependsOn.length);
    dependents.set(task.id, []);
  }

  for (const task of tasks) {
    for (const dependencyId of task.dependsOn) {
      dependents.get(dependencyId).push(task.id);
    }
  }

  const ready = tasks
    .filter((task) => indegree.get(task.id) === 0)
    .sort(compareTasks);

  const ordered = [];

  while (ready.length > 0) {
    const task = ready.shift();

    ordered.push(task);

    for (const dependentId of dependents.get(task.id)) {
      const next = indegree.get(dependentId) - 1;

      indegree.set(dependentId, next);

      if (next === 0) {
        ready.push(taskById.get(dependentId));
        ready.sort(compareTasks);
      }
    }
  }

  if (ordered.length !== tasks.length) {
    throw new PlannerError(
      'Tasks could not be ordered because the dependency graph contains a cycle.',
      'DEPENDENCY_CYCLE'
    );
  }

  return ordered;
}

// =============================================================================
// 10. STABLE SERIALIZATION AND PLAN INTEGRITY
// =============================================================================

function stableStringify(value) {
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(',')}]`;
  }

  if (isPlainObject(value)) {
    const keys = Object.keys(value).sort();

    return `{${keys.map((key) =>
      `${JSON.stringify(key)}:${stableStringify(value[key])}`
    ).join(',')}}`;
  }

  return JSON.stringify(value);
}

function calculatePlanHash(plan) {
  const stableRepresentation = {
    title: plan.title,

    tasks: plan.tasks.map((task) => ({
      id: task.id,
      type: task.type,
      title: task.title,
      description: task.description,
      dependsOn: [...task.dependsOn].sort(),
      priority: task.priority,
      required: task.required,
      readOnly: task.readOnly,
      args: task.args
    }))
  };

  return crypto
    .createHash('sha256')
    .update(stableStringify(stableRepresentation), 'utf8')
    .digest('hex');
}

// =============================================================================
// 11. PLAN CREATION
// =============================================================================

function normalizePlanId(value) {
  if (value === undefined) {
    return createId('plan');
  }

  const id = normalizeText(
    value,
    'Plan ID',
    128,
    true
  );

  if (
    !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(id)
  ) {
    throw new PlannerError(
      'Plan ID has an invalid format.',
      'INVALID_PLAN_ID'
    );
  }

  return id;
}

function createPlan(input = {}, inputOptions = {}) {
  const options = validateOptions(inputOptions);

  if (!isPlainObject(input)) {
    throw new PlannerError(
      'Plan input must be an object.',
      'INVALID_PLAN'
    );
  }

  const title = normalizeText(
    input.title === undefined
      ? 'MedOrbits Local Agent Plan'
      : input.title,
    'Plan title',
    options.maxPlanTitleLength,
    true
  );

  if (!Array.isArray(input.tasks)) {
    throw new PlannerError(
      'Plan tasks must be an array.',
      'INVALID_PLAN'
    );
  }

  if (input.tasks.length > options.maxTasks) {
    throw new PlannerError(
      `Plan exceeds the ${options.maxTasks}-task limit.`,
      'TOO_MANY_TASKS'
    );
  }

  const tasks = input.tasks.map(
    (task, index) =>
      normalizeTask(task, index, options)
  );

  assertUniqueTaskIds(tasks);
  validateDependencies(tasks);
  detectCycles(tasks);

  const ordered = topologicalSort(tasks);

  const plan = {
    version: PLANNER_VERSION,
    id: normalizePlanId(input.id),
    title,
    createdAt: new Date().toISOString(),

    mode: ordered.every((task) => task.readOnly)
      ? 'read-only'
      : 'mixed',

    taskCount: ordered.length,
    tasks: ordered
  };

  plan.hash = calculatePlanHash(plan);

  return deepFreeze(plan);
}

// =============================================================================
// 12. PLAN VALIDATION
// =============================================================================

function validatePlan(plan, inputOptions = {}) {
  const options = validateOptions(inputOptions);

  if (
    !isPlainObject(plan) ||
    !Array.isArray(plan.tasks)
  ) {
    throw new PlannerError(
      'Invalid plan object.',
      'INVALID_PLAN'
    );
  }

  if (plan.tasks.length > options.maxTasks) {
    throw new PlannerError(
      'Plan exceeds the configured task limit.',
      'TOO_MANY_TASKS'
    );
  }

  if (
    typeof plan.hash !== 'string' ||
    !/^[a-f0-9]{64}$/i.test(plan.hash)
  ) {
    throw new PlannerError(
      'Plan hash is missing or invalid.',
      'INVALID_PLAN_HASH'
    );
  }

  const normalized = createPlan({
    id: plan.id,
    title: plan.title,

    tasks: plan.tasks.map((task) => {
      if (!isPlainObject(task)) {
        throw new PlannerError(
          'Plan contains an invalid task.',
          'INVALID_TASK'
        );
      }

      if (
        task.status !== undefined &&
        !VALID_STATUSES.has(task.status)
      ) {
        throw new PlannerError(
          `Task "${task.id}" has an invalid status.`,
          'INVALID_TASK_STATUS'
        );
      }

      return {
        id: task.id,
        type: task.type,
        title: task.title,
        description: task.description,
        dependsOn: task.dependsOn,
        priority: task.priority,
        required: task.required,
        readOnly: task.readOnly,
        args: task.args
      };
    })
  }, options);

  if (plan.hash !== normalized.hash) {
    throw new PlannerError(
      'Plan hash does not match its task definitions.',
      'PLAN_HASH_MISMATCH'
    );
  }

  if (
    plan.taskCount !== undefined &&
    plan.taskCount !== normalized.taskCount
  ) {
    throw new PlannerError(
      'Plan task count does not match its task definitions.',
      'PLAN_METADATA_MISMATCH'
    );
  }

  if (
    plan.mode !== undefined &&
    plan.mode !== normalized.mode
  ) {
    throw new PlannerError(
      'Plan mode does not match its task definitions.',
      'PLAN_METADATA_MISMATCH'
    );
  }

  return {
    valid: true,
    hash: normalized.hash,
    taskCount: normalized.taskCount,
    mode: normalized.mode
  };
}

// =============================================================================
// 13. TASK RESULT NORMALIZATION
// =============================================================================

function normalizeTaskResults(taskResults) {
  if (!isPlainObject(taskResults)) {
    throw new PlannerError(
      'Task results must be an object.',
      'INVALID_RESULTS'
    );
  }

  const normalized = new Map();

  for (const [taskId, result] of Object.entries(taskResults)) {
    if (!isPlainObject(result)) {
      throw new PlannerError(
        `Result for "${taskId}" must be an object.`,
        'INVALID_RESULTS'
      );
    }

    if (!VALID_STATUSES.has(result.status)) {
      throw new PlannerError(
        `Result for "${taskId}" has an invalid status.`,
        'INVALID_RESULTS'
      );
    }

    normalized.set(taskId, result.status);
  }

  return normalized;
}

function validateResultTaskIds(plan, statuses) {
  const taskIds = new Set(
    plan.tasks.map((task) => task.id)
  );

  for (const taskId of statuses.keys()) {
    if (!taskIds.has(taskId)) {
      throw new PlannerError(
        `Results contain unknown task ID "${taskId}".`,
        'UNKNOWN_TASK_RESULT'
      );
    }
  }
}

// =============================================================================
// 14. AUTOMATIC EXECUTION WAVE GENERATION
// =============================================================================

/**
 * Generates dependency-safe execution waves.
 *
 * Tasks in the same wave have all dependencies satisfied by
 * earlier waves or already completed tasks.
 *
 * This function only creates a schedule.
 * It does not execute anything.
 */

function createExecutionWaves(plan, inputOptions = {}) {
  const options = validateOptions(inputOptions);

  validatePlan(plan, options);

  const taskById = new Map(
    plan.tasks.map((task) => [task.id, task])
  );

  const remaining = new Set(taskById.keys());
  const completed = new Set();
  const waves = [];

  while (remaining.size > 0) {
    const ready = [...remaining]
      .map((id) => taskById.get(id))
      .filter((task) =>
        task.dependsOn.every((id) => completed.has(id))
      )
      .sort(compareTasks);

    if (ready.length === 0) {
      throw new PlannerError(
        'Unable to generate execution waves. Dependency graph is blocked.',
        'EXECUTION_SCHEDULE_BLOCKED'
      );
    }

    if (waves.length >= options.maxExecutionWaves) {
      throw new PlannerError(
        'Execution wave limit exceeded.',
        'TOO_MANY_EXECUTION_WAVES'
      );
    }

    const waveNumber = waves.length + 1;

    const wave = {
      wave: waveNumber,
      taskCount: ready.length,

      tasks: ready.map((task) => ({
        id: task.id,
        type: task.type,
        title: task.title,
        priority: task.priority,
        required: task.required,
        readOnly: task.readOnly,
        dependsOn: [...task.dependsOn]
      }))
    };

    waves.push(wave);

    for (const task of ready) {
      remaining.delete(task.id);
      completed.add(task.id);
    }
  }

  return deepFreeze({
    planId: plan.id,
    planHash: plan.hash,
    totalWaves: waves.length,
    totalTasks: plan.taskCount,
    waves
  });
}

// =============================================================================
// 15. AUTOMATIC TASK READINESS
// =============================================================================

function getReadyTasks(plan, taskResults = {}) {
  validatePlan(plan);

  const statuses = normalizeTaskResults(taskResults);

  validateResultTaskIds(plan, statuses);

  const completed = new Set(
    [...statuses.entries()]
      .filter(([, status]) => status === 'success')
      .map(([id]) => id)
  );

  const failed = new Set(
    [...statuses.entries()]
      .filter(([, status]) => status === 'failed')
      .map(([id]) => id)
  );

  return plan.tasks
    .filter((task) => {
      if (
        completed.has(task.id) ||
        failed.has(task.id)
      ) {
        return false;
      }

      if (
        task.dependsOn.some((id) => failed.has(id))
      ) {
        return false;
      }

      return task.dependsOn.every(
        (id) => completed.has(id)
      );
    })
    .map((task) => ({
      ...task,
      dependsOn: [...task.dependsOn],
      args: cloneSafeJson(
        task.args,
        DEFAULTS.maxArgsBytes
      )
    }));
}

// =============================================================================
// 16. RESUME PLANNING
// =============================================================================

function createResumePlan(
  plan,
  taskResults = {},
  inputOptions = {}
) {
  const options = validateOptions(inputOptions);

  validatePlan(plan, options);

  const statuses = normalizeTaskResults(taskResults);

  validateResultTaskIds(plan, statuses);

  const completed = new Set(
    [...statuses.entries()]
      .filter(([, status]) => status === 'success')
      .map(([id]) => id)
  );

  const failed = new Set(
    [...statuses.entries()]
      .filter(([, status]) => status === 'failed')
      .map(([id]) => id)
  );

  const remaining = plan.tasks.filter(
    (task) => !completed.has(task.id)
  );

  for (const task of remaining) {
    const blockedDependency = task.dependsOn.find(
      (dependencyId) => failed.has(dependencyId)
    );

    if (blockedDependency) {
      throw new PlannerError(
        `Task "${task.id}" is blocked by failed dependency "${blockedDependency}".`,
        'RESUME_BLOCKED'
      );
    }
  }

  const remainingIds = new Set(
    remaining.map((task) => task.id)
  );

  const resumeTasks = remaining.map((task) => ({
    id: task.id,
    type: task.type,
    title: task.title,
    description: task.description,

    dependsOn: task.dependsOn.filter(
      (id) => remainingIds.has(id)
    ),

    priority: task.priority,
    required: task.required,
    readOnly: task.readOnly,
    args: task.args
  }));

  return createPlan({
    title: `${plan.title} (resume)`,
    tasks: resumeTasks
  }, options);
}

// =============================================================================
// 17. PLAN ANALYTICS
// =============================================================================

function buildPlanAnalytics(plan, inputOptions = {}) {
  const options = validateOptions(inputOptions);

  validatePlan(plan, options);

  const typeCounts = Object.create(null);

  let readOnlyCount = 0;
  let mutatingCount = 0;
  let requiredCount = 0;
  let optionalCount = 0;
  let dependencyCount = 0;

  let totalPriority = 0;
  let maximumPriority = 0;
  let minimumPriority = 100;

  const dependencyCounts = new Map(
    plan.tasks.map((task) => [task.id, 0])
  );

  for (const task of plan.tasks) {
    typeCounts[task.type] =
      (typeCounts[task.type] || 0) + 1;

    if (task.readOnly) {
      readOnlyCount += 1;
    } else {
      mutatingCount += 1;
    }

    if (task.required) {
      requiredCount += 1;
    } else {
      optionalCount += 1;
    }

    dependencyCount += task.dependsOn.length;

    totalPriority += task.priority;

    maximumPriority = Math.max(
      maximumPriority,
      task.priority
    );

    minimumPriority = Math.min(
      minimumPriority,
      task.priority
    );

    for (const dependencyId of task.dependsOn) {
      dependencyCounts.set(
        dependencyId,
        dependencyCounts.get(dependencyId) + 1
      );
    }
  }

  const waves = createExecutionWaves(plan, options);

  const averagePriority = plan.taskCount
    ? Number((totalPriority / plan.taskCount).toFixed(2))
    : 0;

  const rootTasks = plan.tasks.filter(
    (task) => task.dependsOn.length === 0
  );

  const terminalTasks = [...dependencyCounts.entries()]
    .filter(([, count]) => count === 0)
    .map(([id]) => id);

  return deepFreeze({
    planId: plan.id,
    planHash: plan.hash,

    totalTasks: plan.taskCount,

    readOnlyTasks: readOnlyCount,
    potentiallyMutatingTasks: mutatingCount,

    requiredTasks: requiredCount,
    optionalTasks: optionalCount,

    totalDependencies: dependencyCount,

    averageDependenciesPerTask: plan.taskCount
      ? Number((dependencyCount / plan.taskCount).toFixed(2))
      : 0,

    averagePriority,
    minimumPriority: plan.taskCount ? minimumPriority : 0,
    maximumPriority,

    taskTypes: { ...typeCounts },

    rootTaskCount: rootTasks.length,
    rootTaskIds: rootTasks.map((task) => task.id),

    terminalTaskCount: terminalTasks.length,
    terminalTaskIds: terminalTasks,

    executionWaveCount: waves.totalWaves,

    largestWaveSize: waves.waves.reduce(
      (largest, wave) => Math.max(largest, wave.taskCount),
      0
    ),

    mode: plan.mode,

    generatedAt: new Date().toISOString()
  });
}

// =============================================================================
// 18. PLAN READINESS REPORT
// =============================================================================

function buildPlanReadiness(plan, taskResults = {}) {
  validatePlan(plan);

  const statuses = normalizeTaskResults(taskResults);

  validateResultTaskIds(plan, statuses);

  const summary = {
    pending: 0,
    success: 0,
    failed: 0,
    skipped: 0,
    blocked: 0,
    ready: 0
  };

  const failedIds = new Set(
    [...statuses.entries()]
      .filter(([, status]) => status === 'failed')
      .map(([id]) => id)
  );

  const completedIds = new Set(
    [...statuses.entries()]
      .filter(([, status]) => status === 'success')
      .map(([id]) => id)
  );

  const taskReports = [];

  for (const task of plan.tasks) {
    const status = statuses.get(task.id) || 'pending';

    if (status === 'pending') {
      summary.pending += 1;

      const failedDependency = task.dependsOn.find(
        (id) => failedIds.has(id)
      );

      const ready = !failedDependency &&
        task.dependsOn.every(
          (id) => completedIds.has(id)
        );

      if (failedDependency) {
        summary.blocked += 1;
      } else if (ready) {
        summary.ready += 1;
      }
    } else {
      summary[status] += 1;
    }

    taskReports.push({
      id: task.id,
      type: task.type,
      status,

      ready: status === 'pending' &&
        !task.dependsOn.some((id) => failedIds.has(id)) &&
        task.dependsOn.every((id) => completedIds.has(id))
    });
  }

  return deepFreeze({
    planId: plan.id,
    planHash: plan.hash,

    total: plan.taskCount,
    summary,

    completionPercentage: plan.taskCount
      ? Number(
          ((summary.success / plan.taskCount) * 100).toFixed(2)
        )
      : 100,

    hasFailures: summary.failed > 0,
    hasBlockedTasks: summary.blocked > 0,

    complete:
      summary.success +
      summary.failed +
      summary.skipped === plan.taskCount,

    readyTaskIds: taskReports
      .filter((task) => task.ready)
      .map((task) => task.id),

    tasks: taskReports
  });
}

// =============================================================================
// 19. PLAN SUMMARY
// =============================================================================

function summarizePlan(plan) {
  validatePlan(plan);

  return {
    id: plan.id,
    title: plan.title,
    version: plan.version,
    mode: plan.mode,
    taskCount: plan.taskCount,
    hash: plan.hash,

    tasks: plan.tasks.map((task, index) => ({
      order: index + 1,
      id: task.id,
      type: task.type,
      title: task.title,
      dependsOn: [...task.dependsOn],
      priority: task.priority,
      required: task.required,
      readOnly: task.readOnly
    }))
  };
}

// =============================================================================
// 20. MODULE EXPORTS
// =============================================================================

module.exports = {
  // Version and configuration
  PLANNER_VERSION,
  DEFAULTS,

  // Task classification
  TASK_TYPES,
  MUTATING_TASK_TYPES,
  READ_ONLY_TASK_TYPES,
  classifyTask,

  // Errors
  PlannerError,

  // Validation
  isPlainObject,
  validateOptions,
  normalizeTask,
  normalizeTaskType,

  // Safe data handling
  cloneSafeJson,
  deepFreeze,

  // Dependency management
  detectCycles,
  topologicalSort,

  // Integrity
  stableStringify,
  calculatePlanHash,

  // Planning
  createPlan,
  validatePlan,
  createResumePlan,

  // Automation
  createExecutionWaves,
  getReadyTasks,

  // Analytics and reporting
  buildPlanAnalytics,
  buildPlanReadiness,
  summarizePlan
};
