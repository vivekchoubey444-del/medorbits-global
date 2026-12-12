/**
 * MedOrbits -- Education Guidance Service
 * File: /openai/services/education.service.js
 *
 * Purpose:
 * - Process education-related queries.
 * - Add optional course and location context.
 * - Validate incoming query data.
 * - Delegate AI generation to ai-assistant.service.js.
 * - Support injected OpenAI client and configuration for testing.
 *
 * Runtime:
 * - Node.js >= 22
 * - ES Modules
 */

import { askAssistant } from "./ai-assistant.service.js";

const MAX_QUERY_LENGTH = 12_000;
const MAX_CONTEXT_LENGTH = 200;

/**
 * Validate and normalize the main education query.
 *
 * @param {unknown} query
 * @returns {string}
 */
function validateQuery(query) {
  if (typeof query !== "string" || !query.trim()) {
    throw new TypeError(
      "query must be a non-empty string."
    );
  }

  const normalized = query.trim();

  if (normalized.length > MAX_QUERY_LENGTH) {
    throw new RangeError(
      `query must not exceed ${MAX_QUERY_LENGTH} characters.`
    );
  }

  return normalized;
}

/**
 * Normalize optional context values.
 *
 * @param {unknown} value
 * @param {string} fieldName
 * @returns {string}
 */
function normalizeContext(value, fieldName) {
  if (value === undefined || value === null || value === "") {
    return "";
  }

  if (typeof value !== "string") {
    throw new TypeError(
      `${fieldName} must be a string when provided.`
    );
  }

  const normalized = value.trim();

  if (!normalized) {
    return "";
  }

  if (normalized.length > MAX_CONTEXT_LENGTH) {
    throw new RangeError(
      `${fieldName} must not exceed ${MAX_CONTEXT_LENGTH} characters.`
    );
  }

  return normalized;
}

/**
 * Build the education prompt.
 *
 * @param {{
 *   query: string,
 *   course?: string,
 *   location?: string
 * }} input
 * @returns {string}
 */
function buildEducationPrompt({
  query,
  course,
  location
}) {
  const details = [
    course ? `Course context: ${course}` : "",
    location ? `Location context: ${location}` : ""
  ].filter(Boolean);

  return [
    ...details,
    `Education question: ${query}`
  ].join("\n");
}

/**
 * Answer an education-related query.
 *
 * @param {{
 *   query: string,
 *   course?: string,
 *   location?: string,
 *   client?: object,
 *   config?: object
 * }} options
 *
 * @returns {Promise<object>}
 */
export async function answerEducationQuery({
  query,
  course,
  location,
  client,
  config
} = {}) {
  const normalizedQuery = validateQuery(query);

  const normalizedCourse = normalizeContext(
    course,
    "course"
  );

  const normalizedLocation = normalizeContext(
    location,
    "location"
  );

  const message = buildEducationPrompt({
    query: normalizedQuery,
    course: normalizedCourse,
    location: normalizedLocation
  });

  return askAssistant({
    message,
    client,
    config
  });
}

/**
 * Default module export.
 */
export default Object.freeze({
  answerEducationQuery
});
