'use strict';

/**
 * MedOrbits Global
 * Validator: document.validator.js
 * Version: 3.2.2
 */

const ALLOWED_TYPES = Object.freeze([
  'identity',
  'academic',
  'admission',
  'financial',
  'medical',
  'other',
]);

const ALLOWED_MIME_TYPES = Object.freeze([
  'application/pdf',
  'image/jpeg',
  'image/png',
]);

const MAX_FILE_SIZE = 10 * 1024 * 1024;

function validateDocument(input = {}) {
  const errors = [];

  if (!input.userId || typeof input.userId !== 'string') {
    errors.push('Valid userId is required.');
  }

  if (!input.type || !ALLOWED_TYPES.includes(input.type)) {
    errors.push('Invalid document type.');
  }

  if (!input.file || typeof input.file !== 'object') {
    errors.push('Document file is required.');
  } else {
    if (!ALLOWED_MIME_TYPES.includes(input.file.mimeType)) {
      errors.push('Unsupported document MIME type.');
    }

    if (
      !Number.isSafeInteger(input.file.size) ||
      input.file.size <= 0 ||
      input.file.size > MAX_FILE_SIZE
    ) {
      errors.push('File size must be between 1 byte and 10 MB.');
    }

    if (
      typeof input.file.storageKey !== 'string' ||
      !input.file.storageKey.trim()
    ) {
      errors.push('Valid storageKey is required.');
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

function validateDocumentStatus(status) {
  const allowed = [
    'pending',
    'under_review',
    'verified',
    'rejected',
    'expired',
  ];

  return {
    valid: allowed.includes(status),
    errors: allowed.includes(status)
      ? []
      : ['Invalid document status.'],
  };
}

module.exports = {
  ALLOWED_TYPES,
  ALLOWED_MIME_TYPES,
  MAX_FILE_SIZE,
  validateDocument,
  validateDocumentStatus,
};
