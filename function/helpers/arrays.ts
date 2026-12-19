/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: /function/helpers/arrays.ts
 * Version: 1.0.0
 *
 * Purpose:
 *   Reusable, type-safe array manipulation utilities.
 *
 * Standards:
 *   - No external dependencies.
 *   - No mutation of input arrays.
 *   - Predictable return values.
 *   - Generic TypeScript support.
 *   - Safe handling of empty arrays.
 * =============================================================================
 */

/* -------------------------------------------------------------------------- */
/* TYPES                                                                      */
/* -------------------------------------------------------------------------- */

export type SortDirection = 'asc' | 'desc';

export interface GroupedItem<T> {
  key: string;
  items: T[];
}

export interface ArrayPage<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

/* -------------------------------------------------------------------------- */
/* VALIDATION                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * Determines whether a value is an array.
 */
export function isArray<T = unknown>(
  value: unknown,
): value is T[] {
  return Array.isArray(value);
}

/**
 * Returns a safe array or an empty array.
 */
export function toArray<T>(
  value: T | readonly T[] | null | undefined,
): T[] {
  if (value === null || value === undefined) {
    return [];
  }

  return Array.isArray(value)
    ? [...value]
    : [value as T];
}

/**
 * Checks whether an array contains at least one item.
 */
export function hasItems<T>(
  items: readonly T[] | null | undefined,
): boolean {
  return Array.isArray(items) && items.length > 0;
}

/**
 * Returns the first array item or a fallback.
 */
export function first<T>(
  items: readonly T[],
  fallback: T | null = null,
): T | null {
  return items.length > 0 ? items[0] : fallback;
}

/**
 * Returns the last array item or a fallback.
 */
export function last<T>(
  items: readonly T[],
  fallback: T | null = null,
): T | null {
  return items.length > 0
    ? items[items.length - 1]
    : fallback;
}

/* -------------------------------------------------------------------------- */
/* DEDUPLICATION                                                              */
/* -------------------------------------------------------------------------- */

/**
 * Removes duplicate primitive values.
 */
export function unique<T>(
  items: readonly T[],
): T[] {
  return [...new Set(items)];
}

/**
 * Removes duplicate objects using a selected key.
 */
export function uniqueBy<T, K>(
  items: readonly T[],
  selector: (item: T) => K,
): T[] {
  const seen = new Set<K>();

  return items.filter((item) => {
    const key = selector(item);

    if (seen.has(key)) {
      return false;
    }

    seen.add(key);
    return true;
  });
}

/**
 * Returns array items not found in another array.
 */
export function difference<T>(
  items: readonly T[],
  other: readonly T[],
): T[] {
  const excluded = new Set(other);

  return items.filter((item) => !excluded.has(item));
}

/**
 * Returns items shared by both arrays.
 */
export function intersection<T>(
  items: readonly T[],
  other: readonly T[],
): T[] {
  const available = new Set(other);

  return unique(items).filter((item) => available.has(item));
}

/**
 * Combines arrays and removes duplicate values.
 */
export function union<T>(
  ...arrays: readonly (readonly T[])[]
): T[] {
  return unique(arrays.flat());
}

/* -------------------------------------------------------------------------- */
/* SEARCH                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * Finds the first item matching a predicate.
 */
export function findItem<T>(
  items: readonly T[],
  predicate: (item: T, index: number) => boolean,
): T | undefined {
  return items.find(predicate);
}

/**
 * Finds the index of an item matching a predicate.
 */
export function findItemIndex<T>(
  items: readonly T[],
  predicate: (item: T, index: number) => boolean,
): number {
  return items.findIndex(predicate);
}

/**
 * Checks whether an item matches a predicate.
 */
export function contains<T>(
  items: readonly T[],
  predicate: (item: T, index: number) => boolean,
): boolean {
  return items.some(predicate);
}

/**
 * Checks whether every item matches a predicate.
 */
export function everyItem<T>(
  items: readonly T[],
  predicate: (item: T, index: number) => boolean,
): boolean {
  return items.every(predicate);
}

/* -------------------------------------------------------------------------- */
/* TRANSFORMATION                                                             */
/* -------------------------------------------------------------------------- */

/**
 * Creates a new array using a transformation function.
 */
export function mapArray<T, R>(
  items: readonly T[],
  mapper: (item: T, index: number) => R,
): R[] {
  return items.map(mapper);
}

/**
 * Filters an array using a predicate.
 */
export function filterArray<T>(
  items: readonly T[],
  predicate: (item: T, index: number) => boolean,
): T[] {
  return items.filter(predicate);
}

/**
 * Flattens a nested array by one level.
 */
export function flatten<T>(
  items: readonly (readonly T[])[],
): T[] {
  return items.flat();
}

/**
 * Splits an array into smaller arrays.
 */
export function chunk<T>(
  items: readonly T[],
  size: number,
): T[][] {
  if (!Number.isInteger(size) || size <= 0) {
    throw new RangeError(
      'Chunk size must be a positive integer.',
    );
  }

  const result: T[][] = [];

  for (let index = 0; index < items.length; index += size) {
    result.push(items.slice(index, index + size));
  }

  return result;
}

/**
 * Shuffles an array using Fisher-Yates.
 *
 * Returns a new array without mutating the original.
 */
export function shuffle<T>(
  items: readonly T[],
  random: () => number = Math.random,
): T[] {
  const result = [...items];

  for (let index = result.length - 1; index > 0; index--) {
    const value = random();

    if (!Number.isFinite(value) || value < 0 || value >= 1) {
      throw new RangeError(
        'Random generator must return a number in [0, 1).',
      );
    }

    const swapIndex = Math.floor(value * (index + 1));

    [result[index], result[swapIndex]] = [
      result[swapIndex],
      result[index],
    ];
  }

  return result;
}

/* -------------------------------------------------------------------------- */
/* SORTING                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * Sorts numbers without modifying the original array.
 */
export function sortNumbers(
  items: readonly number[],
  direction: SortDirection = 'asc',
): number[] {
  return [...items].sort((a, b) =>
    direction === 'asc' ? a - b : b - a,
  );
}

/**
 * Sorts strings using locale-aware comparison.
 */
export function sortStrings(
  items: readonly string[],
  direction: SortDirection = 'asc',
  locale?: string,
): string[] {
  const factor = direction === 'asc' ? 1 : -1;

  return [...items].sort(
    (a, b) => factor * a.localeCompare(b, locale),
  );
}

/**
 * Sorts objects by a numeric or string property.
 */
export function sortBy<T>(
  items: readonly T[],
  selector: (item: T) => string | number,
  direction: SortDirection = 'asc',
): T[] {
  const factor = direction === 'asc' ? 1 : -1;

  return [...items].sort((a, b) => {
    const left = selector(a);
    const right = selector(b);

    if (
      typeof left === 'number' &&
      typeof right === 'number'
    ) {
      return factor * (left - right);
    }

    return factor * String(left).localeCompare(String(right));
  });
}

/* -------------------------------------------------------------------------- */
/* GROUPING                                                                   */
/* -------------------------------------------------------------------------- */

/**
 * Groups objects by a selected string or numeric key.
 */
export function groupBy<T>(
  items: readonly T[],
  selector: (item: T) => string | number,
): GroupedItem<T>[] {
  const groups = new Map<string, T[]>();

  for (const item of items) {
    const key = String(selector(item));
    const group = groups.get(key) ?? [];

    group.push(item);
    groups.set(key, group);
  }

  return Array.from(groups, ([key, groupedItems]) => ({
    key,
    items: groupedItems,
  }));
}

/* -------------------------------------------------------------------------- */
/* PAGINATION                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * Returns a paginated array with metadata.
 *
 * Pages are one-based.
 */
export function paginate<T>(
  items: readonly T[],
  page = 1,
  limit = 10,
): ArrayPage<T> {
  if (!Number.isInteger(page) || page < 1) {
    throw new RangeError(
      'Page must be a positive integer.',
    );
  }

  if (!Number.isInteger(limit) || limit < 1) {
    throw new RangeError(
      'Limit must be a positive integer.',
    );
  }

  const total = items.length;
  const totalPages = Math.ceil(total / limit);
  const startIndex = (page - 1) * limit;

  return {
    items: items.slice(startIndex, startIndex + limit),
    page,
    limit,
    total,
    totalPages,
    hasNextPage: page < totalPages,
    hasPreviousPage: page > 1 && totalPages > 0,
  };
}

/* -------------------------------------------------------------------------- */
/* AGGREGATION                                                                */
/* -------------------------------------------------------------------------- */

/**
 * Calculates the sum of numeric values.
 */
export function sum(
  items: readonly number[],
): number {
  return items.reduce((total, value) => total + value, 0);
}

/**
 * Calculates the average of numeric values.
 */
export function average(
  items: readonly number[],
): number | null {
  if (items.length === 0) {
    return null;
  }

  return sum(items) / items.length;
}

/**
 * Returns the minimum numeric value.
 */
export function min(
  items: readonly number[],
): number | null {
  if (items.length === 0) {
    return null;
  }

  return Math.min(...items);
}

/**
 * Returns the maximum numeric value.
 */
export function max(
  items: readonly number[],
): number | null {
  if (items.length === 0) {
    return null;
  }

  return Math.max(...items);
}

/**
 * Counts items matching a predicate.
 */
export function countBy<T>(
  items: readonly T[],
  predicate: (item: T) => boolean,
): number {
  return items.reduce(
    (count, item) => count + Number(predicate(item)),
    0,
  );
}

/* -------------------------------------------------------------------------- */
/* COMPARISON                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * Compares two arrays using a custom equality function.
 *
 * Order matters.
 */
export function areEqual<T>(
  firstArray: readonly T[],
  secondArray: readonly T[],
  equals: (a: T, b: T) => boolean = Object.is,
): boolean {
  if (firstArray.length !== secondArray.length) {
    return false;
  }

  return firstArray.every(
    (item, index) => equals(item, secondArray[index]),
  );
}

/**
 * Returns whether two arrays contain the same values,
 * regardless of order.
 *
 * Duplicate occurrences are respected.
 */
export function haveSameItems<T>(
  firstArray: readonly T[],
  secondArray: readonly T[],
): boolean {
  if (firstArray.length !== secondArray.length) {
    return false;
  }

  const counts = new Map<T, number>();

  for (const item of firstArray) {
    counts.set(item, (counts.get(item) ?? 0) + 1);
  }

  for (const item of secondArray) {
    const count = counts.get(item);

    if (!count) {
      return false;
    }

    if (count === 1) {
      counts.delete(item);
    } else {
      counts.set(item, count - 1);
    }
  }

  return counts.size === 0;
}

/* -------------------------------------------------------------------------- */
/* IMMUTABLE OPERATIONS                                                       */
/* -------------------------------------------------------------------------- */

/**
 * Inserts an item at a specified index.
 */
export function insertAt<T>(
  items: readonly T[],
  index: number,
  value: T,
): T[] {
  const safeIndex = Math.max(0, Math.min(index, items.length));

  return [
    ...items.slice(0, safeIndex),
    value,
    ...items.slice(safeIndex),
  ];
}

/**
 * Removes an item at a specified index.
 */
export function removeAt<T>(
  items: readonly T[],
  index: number,
): T[] {
  if (index < 0 || index >= items.length) {
    return [...items];
  }

  return [
    ...items.slice(0, index),
    ...items.slice(index + 1),
  ];
}

/**
 * Replaces an item at a specified index.
 */
export function replaceAt<T>(
  items: readonly T[],
  index: number,
  value: T,
): T[] {
  if (index < 0 || index >= items.length) {
    return [...items];
  }

  return items.map((item, currentIndex) =>
    currentIndex === index ? value : item,
  );
}

/**
 * Moves an item from one index to another.
 */
export function moveItem<T>(
  items: readonly T[],
  fromIndex: number,
  toIndex: number,
): T[] {
  if (
    fromIndex < 0 ||
    fromIndex >= items.length ||
    toIndex < 0 ||
    toIndex >= items.length
  ) {
    return [...items];
  }

  const result = [...items];
  const [item] = result.splice(fromIndex, 1);

  result.splice(toIndex, 0, item);

  return result;
}

/* =============================================================================
 * END OF FILE
 * =============================================================================
 */
