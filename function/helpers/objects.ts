/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: /function/helpers/objects.ts
 * Version: 1.0.0
 *
 * Purpose:
 *   Reusable object manipulation and transformation utilities.
 *
 * Standards:
 *   - Type-safe generic functions.
 *   - No external dependencies.
 *   - Immutable transformation operations.
 *   - Safe property access.
 *   - No unnecessary mutation.
 * =============================================================================
 */

/* -------------------------------------------------------------------------- */
/* TYPES                                                                      */
/* -------------------------------------------------------------------------- */

export type PlainObject = Record<string, unknown>;

export type ObjectPath = string | readonly (string | number)[];

export type ObjectPredicate<T> = (
  value: unknown,
  key: string,
  object: T,
) => boolean;

/* -------------------------------------------------------------------------- */
/* INTERNAL HELPERS                                                           */
/* -------------------------------------------------------------------------- */

/**
 * Determines whether a value is a plain object.
 */
function isPlainObjectValue(
  value: unknown,
): value is PlainObject {
  if (
    value === null ||
    typeof value !== 'object' ||
    Array.isArray(value)
  ) {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);

  return (
    prototype === Object.prototype ||
    prototype === null
  );
}

/**
 * Converts a property path into individual segments.
 */
function normalizePath(path: ObjectPath): (string | number)[] {
  if (Array.isArray(path)) {
    return [...path];
  }

  if (!path) {
    return [];
  }

  return String(path)
    .replace(/\[(\d+)\]/g, '.$1')
    .split('.')
    .filter(Boolean);
}

/* -------------------------------------------------------------------------- */
/* VALIDATION                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * Checks whether a value is a non-null object.
 */
export function isObject(
  value: unknown,
): value is object {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value)
  );
}

/**
 * Checks whether a value is a plain object.
 */
export function isPlainObject(
  value: unknown,
): value is PlainObject {
  return isPlainObjectValue(value);
}

/**
 * Checks whether an object has no enumerable own properties.
 */
export function isEmptyObject(
  value: unknown,
): boolean {
  return (
    isPlainObjectValue(value) &&
    Object.keys(value).length === 0
  );
}

/**
 * Checks whether an object has an own property.
 */
export function hasOwn(
  object: object,
  key: PropertyKey,
): boolean {
  return Object.prototype.hasOwnProperty.call(
    object,
    key,
  );
}

/* -------------------------------------------------------------------------- */
/* CLONING                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * Creates a shallow copy of a plain object.
 */
export function shallowClone<T extends PlainObject>(
  object: T,
): T {
  return { ...object };
}

/**
 * Creates a deep clone using the native structuredClone API.
 *
 * Supports structured-cloneable values.
 * Functions and certain host objects cannot be cloned.
 */
export function deepClone<T>(value: T): T {
  if (typeof structuredClone !== 'function') {
    throw new Error(
      'structuredClone is not supported in this environment.',
    );
  }

  return structuredClone(value);
}

/* -------------------------------------------------------------------------- */
/* MERGING                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * Performs a shallow merge.
 *
 * Later objects take precedence.
 */
export function mergeObjects<T extends PlainObject>(
  ...objects: Partial<T>[]
): T {
  return Object.assign({}, ...objects) as T;
}

/**
 * Recursively merges plain objects.
 *
 * Arrays and non-plain values are replaced, not recursively merged.
 */
export function deepMerge<T extends PlainObject>(
  target: T,
  ...sources: Partial<T>[]
): T {
  function merge(
    destination: PlainObject,
    source: PlainObject,
  ): PlainObject {
    const result: PlainObject = { ...destination };

    for (const [key, sourceValue] of Object.entries(source)) {
      const destinationValue = result[key];

      if (
        isPlainObjectValue(sourceValue) &&
        isPlainObjectValue(destinationValue)
      ) {
        result[key] = merge(
          destinationValue,
          sourceValue,
        );
      } else if (isPlainObjectValue(sourceValue)) {
        result[key] = merge({}, sourceValue);
      } else {
        result[key] = sourceValue;
      }
    }

    return result;
  }

  return sources.reduce(
    (result, source) => {
      if (!source) {
        return result;
      }

      return merge(result, source as PlainObject) as T;
    },
    { ...target },
  );
}

/* -------------------------------------------------------------------------- */
/* PROPERTY SELECTION                                                         */
/* -------------------------------------------------------------------------- */

/**
 * Picks selected keys from an object.
 */
export function pick<T extends object, K extends keyof T>(
  object: T,
  keys: readonly K[],
): Pick<T, K> {
  const result = {} as Pick<T, K>;

  for (const key of keys) {
    if (hasOwn(object, key)) {
      result[key] = object[key];
    }
  }

  return result;
}

/**
 * Omits selected keys from an object.
 */
export function omit<T extends object, K extends keyof T>(
  object: T,
  keys: readonly K[],
): Omit<T, K> {
  const excluded = new Set<PropertyKey>(keys);

  return Object.fromEntries(
    Object.entries(object).filter(
      ([key]) => !excluded.has(key),
    ),
  ) as Omit<T, K>;
}

/**
 * Returns the keys of an object.
 */
export function getKeys<T extends object>(
  object: T,
): (keyof T)[] {
  return Object.keys(object) as (keyof T)[];
}

/**
 * Returns the values of an object.
 */
export function getValues<T extends object>(
  object: T,
): T[keyof T][] {
  return Object.values(object) as T[keyof T][];
}

/**
 * Returns key-value entries.
 */
export function getEntries<T extends object>(
  object: T,
): [keyof T, T[keyof T]][] {
  return Object.entries(object) as [
    keyof T,
    T[keyof T],
  ][];
}

/* -------------------------------------------------------------------------- */
/* FILTERING                                                                  */
/* -------------------------------------------------------------------------- */

/**
 * Filters object entries using a predicate.
 */
export function filterObject<T extends PlainObject>(
  object: T,
  predicate: ObjectPredicate<T>,
): Partial<T> {
  return Object.fromEntries(
    Object.entries(object).filter(([key, value]) =>
      predicate(value, key, object),
    ),
  ) as Partial<T>;
}

/**
 * Removes undefined values from an object.
 *
 * Null, false, zero, and empty strings are preserved.
 */
export function removeUndefined<T extends PlainObject>(
  object: T,
): Partial<T> {
  return filterObject(
    object,
    (value) => value !== undefined,
  );
}

/**
 * Removes null and undefined values.
 */
export function removeNullish<T extends PlainObject>(
  object: T,
): Partial<T> {
  return filterObject(
    object,
    (value) => value !== null && value !== undefined,
  );
}

/**
 * Removes null, undefined, and empty string values.
 */
export function removeEmptyValues<T extends PlainObject>(
  object: T,
): Partial<T> {
  return filterObject(
    object,
    (value) =>
      value !== null &&
      value !== undefined &&
      value !== '',
  );
}

/* -------------------------------------------------------------------------- */
/* NESTED PROPERTY ACCESS                                                     */
/* -------------------------------------------------------------------------- */

/**
 * Safely retrieves a nested object property.
 *
 * Supports paths such as:
 *   user.profile.name
 *   user.addresses[0].city
 */
export function getPath<T = unknown>(
  object: unknown,
  path: ObjectPath,
  fallback?: T,
): T | undefined {
  const segments = normalizePath(path);

  let current: unknown = object;

  for (const segment of segments) {
    if (
      current === null ||
      current === undefined ||
      (
        typeof current !== 'object' &&
        typeof current !== 'function'
      )
    ) {
      return fallback;
    }

    if (!hasOwn(current, segment)) {
      return fallback;
    }

    current = (
      current as Record<PropertyKey, unknown>
    )[segment];
  }

  return current as T;
}

/**
 * Safely sets a nested property on a cloned plain object.
 *
 * Creates missing intermediate plain objects.
 * Array indices are supported when the next path segment is numeric.
 */
export function setPath<T extends PlainObject>(
  object: T,
  path: ObjectPath,
  value: unknown,
): T {
  const segments = normalizePath(path);

  if (segments.length === 0) {
    throw new Error('Property path cannot be empty.');
  }

  const result = deepClone(object);
  let current: Record<PropertyKey, unknown> = result;

  for (let index = 0; index < segments.length - 1; index++) {
    const segment = segments[index];
    const nextSegment = segments[index + 1];

    if (
      segment === '__proto__' ||
      segment === 'prototype' ||
      segment === 'constructor'
    ) {
      throw new Error('Unsafe property path.');
    }

    const existing = current[segment];

    if (
      existing === null ||
      typeof existing !== 'object'
    ) {
      current[segment] =
        typeof nextSegment === 'number' ? [] : {};
    }

    current = current[segment] as Record<PropertyKey, unknown>;
  }

  const finalSegment = segments[segments.length - 1];

  if (
    finalSegment === '__proto__' ||
    finalSegment === 'prototype' ||
    finalSegment === 'constructor'
  ) {
    throw new Error('Unsafe property path.');
  }

  current[finalSegment] = value;

  return result;
}

/* -------------------------------------------------------------------------- */
/* TRANSFORMATION                                                             */
/* -------------------------------------------------------------------------- */

/**
 * Maps object values into a new object.
 */
export function mapObject<T extends PlainObject, R>(
  object: T,
  mapper: (
    value: T[keyof T],
    key: keyof T,
  ) => R,
): Record<string, R> {
  return Object.fromEntries(
    Object.entries(object).map(([key, value]) => [
      key,
      mapper(value as T[keyof T], key as keyof T),
    ]),
  );
}

/**
 * Converts an array of objects into a lookup map.
 */
export function keyBy<T, K extends string | number>(
  items: readonly T[],
  selector: (item: T) => K,
): Record<string, T> {
  const result: Record<string, T> = {};

  for (const item of items) {
    const key = String(selector(item));

    if (
      key === '__proto__' ||
      key === 'constructor' ||
      key === 'prototype'
    ) {
      throw new Error('Unsafe object key.');
    }

    result[key] = item;
  }

  return result;
}

/**
 * Converts an array of objects into an object grouped by a selector.
 */
export function groupObjectBy<T>(
  items: readonly T[],
  selector: (item: T) => string | number,
): Record<string, T[]> {
  const result: Record<string, T[]> = {};

  for (const item of items) {
    const key = String(selector(item));

    if (
      key === '__proto__' ||
      key === 'constructor' ||
      key === 'prototype'
    ) {
      throw new Error('Unsafe object key.');
    }

    result[key] ??= [];
    result[key].push(item);
  }

  return result;
}

/* -------------------------------------------------------------------------- */
/* COMPARISON                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * Performs a shallow equality comparison.
 */
export function shallowEqual(
  firstObject: PlainObject,
  secondObject: PlainObject,
): boolean {
  const firstKeys = Object.keys(firstObject);
  const secondKeys = Object.keys(secondObject);

  if (firstKeys.length !== secondKeys.length) {
    return false;
  }

  return firstKeys.every(
    (key) =>
      hasOwn(secondObject, key) &&
      Object.is(firstObject[key], secondObject[key]),
  );
}

/**
 * Compares JSON-compatible values.
 *
 * This function is not suitable for cyclic objects,
 * functions, Maps, Sets, or special object instances.
 */
export function jsonEqual(
  firstValue: unknown,
  secondValue: unknown,
): boolean {
  try {
    return JSON.stringify(firstValue) ===
      JSON.stringify(secondValue);
  } catch {
    return false;
  }
}

/* -------------------------------------------------------------------------- */
/* NORMALIZATION                                                              */
/* -------------------------------------------------------------------------- */

/**
 * Converts a plain object into a shallow copy containing
 * only enumerable own properties.
 */
export function normalizeObject<T extends PlainObject>(
  value: unknown,
  fallback: T,
): T {
  return isPlainObjectValue(value)
    ? { ...value } as T
    : { ...fallback };
}

/**
 * Converts a value into a plain object or an empty object.
 */
export function toPlainObject(
  value: unknown,
): PlainObject {
  return isPlainObjectValue(value)
    ? { ...value }
    : {};
}

/* =============================================================================
 * END OF FILE
 * =============================================================================
 */
