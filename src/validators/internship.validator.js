'use strict';

/**
 * MedOrbits Global
 * Validator: internship.validator.js
 * Version: 3.2.2
 */

const ALLOWED_STATUSES = Object.freeze([
  'draft',
  'published',
  'closed',
  'archived',
]);

const ALLOWED_MODES = Object.freeze([
  'onsite',
  'remote',
  'hybrid',
]);

const ALLOWED_TYPES = Object.freeze([
  'full-time',
  'part-time',
  'internship',
]);

function validateInternship(input = {}) {
  const errors = [];

  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return {
      valid: false,
      errors: ['Internship data must be an object.'],
    };
  }

  const requiredFields = [
    'title',
    'description',
    'organization',
    'location',
  ];

  for (const field of requiredFields) {
    if (
      typeof input[field] !== 'string' ||
      !input[field].trim()
    ) {
      errors.push(`${field} is required.`);
    }
  }

  if (input.title?.length > 200) {
    errors.push('Title cannot exceed 200 characters.');
  }

  if (input.description?.length > 10000) {
    errors.push('Description cannot exceed 10000 characters.');
  }

  if (
    input.status !== undefined &&
    !ALLOWED_STATUSES.includes(input.status)
  ) {
    errors.push('Invalid internship status.');
  }

  if (
    input.mode !== undefined &&
    !ALLOWED_MODES.includes(input.mode)
  ) {
    errors.push('Invalid internship mode.');
  }

  if (
    input.type !== undefined &&
    !ALLOWED_TYPES.includes(input.type)
  ) {
    errors.push('Invalid internship type.');
  }

  if (
    input.stipend !== undefined &&
    (!Number.isFinite(input.stipend) || input.stipend < 0)
  ) {
    errors.push('Stipend must be a non-negative number.');
  }

  if (
    input.durationMonths !== undefined &&
    (!Number.isInteger(input.durationMonths) ||
      input.durationMonths < 1 ||
      input.durationMonths > 60)
  ) {
    errors.push('Duration must be between 1 and 60 months.');
  }

  if (
    input.openings !== undefined &&
    (!Number.isInteger(input.openings) ||
      input.openings < 1 ||
      input.openings > 10000)
  ) {
    errors.push('Openings must be between 1 and 10000.');
  }

  if (
    input.applicationDeadline !== undefined &&
    (
      typeof input.applicationDeadline !== 'string' ||
      !Number.isFinite(Date.parse(input.applicationDeadline))
    )
  ) {
    errors.push('Invalid application deadline.');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

function validateInternshipId(id) {
  const valid = typeof id === 'string' && id.trim().length > 0;

  return {
    valid,
    errors: valid ? [] : ['Valid internship ID is required.'],
  };
}

module.exports = {
  ALLOWED_STATUSES,
  ALLOWED_MODES,
  ALLOWED_TYPES,
  validateInternship,
  validateInternshipId,
};
