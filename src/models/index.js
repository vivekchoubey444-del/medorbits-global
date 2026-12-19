'use strict';

/**
 * MedOrbits Global
 * File: src/models/index.js
 * Version: 3.2.2
 *
 * Purpose:
 * - Centralize model registration and discovery.
 * - Prevent duplicate model registration.
 * - Support individual and batch registration.
 * - Keep model implementations independent of this registry.
 *
 * Note:
 * This module does not create database models or connections.
 * Register actual model implementations from their respective files.
 */

const MODEL_NAME_PATTERN = /^[A-Za-z][A-Za-z0-9_]*$/;

export const MODEL_ERRORS = Object.freeze({
  INVALID_NAME: 'MODEL_REGISTRY_INVALID_NAME',
  INVALID_MODEL: 'MODEL_REGISTRY_INVALID_MODEL',
  DUPLICATE_MODEL: 'MODEL_REGISTRY_DUPLICATE_MODEL',
  MODEL_NOT_FOUND: 'MODEL_REGISTRY_MODEL_NOT_FOUND',
  INVALID_COLLECTION: 'MODEL_REGISTRY_INVALID_COLLECTION',
});

/**
 * Validate a model name.
 *
 * @param {string} name
 * @returns {string}
 */
export function normalizeModelName(name) {
  if (
    typeof name !== 'string' ||
    !MODEL_NAME_PATTERN.test(name.trim())
  ) {
    throw new TypeError(MODEL_ERRORS.INVALID_NAME);
  }

  return name.trim();
}

/**
 * Validate a model implementation.
 *
 * Model implementations may be classes, constructors,
 * ORM models, or repository-compatible model objects.
 *
 * @param {*} model
 * @returns {*}
 */
function validateModel(model) {
  if (
    model === null ||
    model === undefined ||
    (
      typeof model !== 'object' &&
      typeof model !== 'function'
    )
  ) {
    throw new TypeError(MODEL_ERRORS.INVALID_MODEL);
  }

  return model;
}

/**
 * Create an isolated model registry.
 *
 * @returns {Object}
 */
export function createModelRegistry() {
  const models = new Map();

  /**
   * Register a model.
   *
   * @param {string} name
   * @param {*} model
   * @returns {*}
   */
  function register(name, model) {
    const modelName = normalizeModelName(name);
    const validatedModel = validateModel(model);

    if (models.has(modelName)) {
      throw new Error(
        `${MODEL_ERRORS.DUPLICATE_MODEL}: ${modelName}`,
      );
    }

    models.set(modelName, validatedModel);

    return validatedModel;
  }

  /**
   * Register multiple models atomically.
   *
   * @param {Object} collection
   * @returns {Object}
   */
  function registerMany(collection) {
    if (
      collection === null ||
      typeof collection !== 'object' ||
      Array.isArray(collection)
    ) {
      throw new TypeError(MODEL_ERRORS.INVALID_COLLECTION);
    }

    const entries = Object.entries(collection);
    const pending = new Map();

    // Validate all entries before changing the registry.
    for (const [name, model] of entries) {
      const modelName = normalizeModelName(name);

      validateModel(model);

      if (models.has(modelName) || pending.has(modelName)) {
        throw new Error(
          `${MODEL_ERRORS.DUPLICATE_MODEL}: ${modelName}`,
        );
      }

      pending.set(modelName, model);
    }

    for (const [name, model] of pending) {
      models.set(name, model);
    }

    return getAll();
  }

  /**
   * Retrieve a registered model.
   *
   * @param {string} name
   * @returns {*}
   */
  function get(name) {
    const modelName = normalizeModelName(name);

    if (!models.has(modelName)) {
      throw new Error(
        `${MODEL_ERRORS.MODEL_NOT_FOUND}: ${modelName}`,
      );
    }

    return models.get(modelName);
  }

  /**
   * Check whether a model exists.
   *
   * @param {string} name
   * @returns {boolean}
   */
  function has(name) {
    const modelName = normalizeModelName(name);

    return models.has(modelName);
  }

  /**
   * Return all registered models.
   *
   * @returns {Object}
   */
  function getAll() {
    return Object.freeze(
      Object.fromEntries(models.entries()),
    );
  }

  /**
   * Return registered model names.
   *
   * @returns {string[]}
   */
  function getNames() {
    return [...models.keys()];
  }

  /**
   * Return the number of registered models.
   *
   * @returns {number}
   */
  function count() {
    return models.size;
  }

  /**
   * Return registry metadata without exposing model internals.
   *
   * @returns {Object}
   */
  function getInfo() {
    return Object.freeze({
      count: models.size,
      names: Object.freeze(getNames()),
    });
  }

  return Object.freeze({
    register,
    registerMany,
    get,
    has,
    getAll,
    getNames,
    count,
    getInfo,
  });
}

/**
 * Shared application model registry.
 */
export const modelRegistry = createModelRegistry();

/**
 * Register one application model.
 */
export function registerModel(name, model) {
  return modelRegistry.register(name, model);
}

/**
 * Register multiple application models.
 */
export function registerModels(collection) {
  return modelRegistry.registerMany(collection);
}

/**
 * Retrieve an application model.
 */
export function getModel(name) {
  return modelRegistry.get(name);
}

/**
 * Check model registration.
 */
export function hasModel(name) {
  return modelRegistry.has(name);
}

/**
 * Get all registered models.
 */
export function getModels() {
  return modelRegistry.getAll();
}

/**
 * Get all registered model names.
 */
export function getModelNames() {
  return modelRegistry.getNames();
}

/**
 * Get model registry metadata.
 */
export function getModelRegistryInfo() {
  return modelRegistry.getInfo();
}

export default modelRegistry;
