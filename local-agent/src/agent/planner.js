
'use strict';

/**
 * MedOrbits Local Agent -- Task Planner
 * ------------------------------------------------------------
 * File: src/agent/planner.js
 * Version: 1.1.0
 *
 * Responsibilities:
 * - Deterministic task planning.
 * - Task type and dependency validation.
 * - Cycle detection and topological ordering.
 * - Safe-by-default task classification.
 * - Immutable plan generation.
 * - Plan integrity hashing.
 * - Resume planning.
 *
 * This module does not execute tasks or modify repository files.
 *
 * Runtime: Node.js 20+
 * Dependencies: Node.js built-ins only.
 */

const crypto = require('node:crypto');

const PLANNER_VERSION = '1.1.0';

const DEFAULTS = Object.freeze({
  maxTasks: 500,
  maxDependenciesPerTask: 50,
  maxDescriptionLength: 4000,
  maxPlanTitleLength: 200,
  maxArgsBytes: 100_000,
  allowUnknownTaskTypes: false,
  defaultReadOnly: true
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
    maxArgsBytes: 5_000_000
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
  return `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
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
          `Unsafe task argument key "${key}".`,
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

  if (!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(id)) {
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
    input.title === undefined ? type : input.title,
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
    // Unknown task types are treated as potentially mutating.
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
 * Iterative cycle detection avoids recursive stack overflow.
 */
function detectCycles(tasks) {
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

  const queue = [];

  for (const task of tasks) {
    if (indegree.get(task.id) === 0) {
      queue.push(task.id);
    }
  }

  let visitedCount = 0;

  while (queue.length > 0) {
    const id = queue.shift();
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
    const involved = [...taskById.keys()].filter(
      (id) => indegree.get(id) > 0
    );

    throw new PlannerError(
      `Dependency cycle detected involving: ${involved.slice(0, 20).join(', ')}`,
      'DEPENDENCY_CYCLE'
    );
  }

  return true;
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

  const compareTasks = (idA, idB) => {
    const taskA = taskById.get(idA);
    const taskB = taskById.get(idB);

    return (
      taskB.priority - taskA.priority ||
      idA.localeCompare(idB)
    );
  };

  const ready = tasks
    .filter((task) => indegree.get(task.id) === 0)
    .map((task) => task.id)
    .sort(compareTasks);

  const ordered = [];

  while (ready.length > 0) {
    const id = ready.shift();

    ordered.push(taskById.get(id));

    for (const dependentId of dependents.get(id)) {
      const next = indegree.get(dependentId) - 1;

      indegree.set(dependentId, next);

      if (next === 0) {
        ready.push(dependentId);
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

  if (!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(id)) {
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

function createResumePlan(
  plan,
  taskResults = {},
  inputOptions = {}
) {
  const options = validateOptions(inputOptions);

  validatePlan(plan, options);

  const statuses = normalizeTaskResults(taskResults);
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

  // A failed dependency cannot be silently treated as completed.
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

    // Completed prerequisites no longer need to be scheduled.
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

function getReadyTasks(plan, taskResults = {}) {
  validatePlan(plan);

  const statuses = normalizeTaskResults(taskResults);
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
      args: cloneSafeJson(task.args, DEFAULTS.maxArgsBytes)
    }));
}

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

module.exports = {
  PLANNER_VERSION,
  DEFAULTS,
  TASK_TYPES,
  MUTATING_TASK_TYPES,
  READ_ONLY_TASK_TYPES,

  PlannerError,

  validateOptions,
  normalizeTask,
  cloneSafeJson,
  deepFreeze,

  detectCycles,
  topologicalSort,
  calculatePlanHash,

  createPlan,
  validatePlan,
  createResumePlan,
  getReadyTasks,
  summarizePlan
};
