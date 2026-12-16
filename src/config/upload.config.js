/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: src/config/upload.config.js
 * Version: 3.2.2
 *
 * Purpose:
 *   Centralized frontend file-upload configuration.
 *
 * Features:
 *   - File type and MIME validation.
 *   - File size restrictions.
 *   - Upload category policies.
 *   - Multiple-file validation.
 *   - Safe filename utilities.
 *   - Upload request configuration.
 *
 * Security:
 *   - Frontend validation is not a security boundary.
 *   - Backend must independently validate every uploaded file.
 *   - Never trust filenames, extensions, MIME types or browser metadata.
 *   - Never expose storage credentials or private upload URLs.
 * =============================================================================
 */

import { API_ENDPOINTS } from './api.config.js';

// =============================================================================
// ENVIRONMENT
// =============================================================================

const ENV = import.meta.env ?? {};

const getNumber = (value, fallback, minimum = 0) => {
  const parsed = Number(value);

  return Number.isFinite(parsed) && parsed >= minimum
    ? parsed
    : fallback;
};

const getBoolean = (value, fallback = false) => {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }

  return String(value).trim().toLowerCase() === 'true';
};

// =============================================================================
// GLOBAL UPLOAD SETTINGS
// =============================================================================

export const UPLOAD_CONFIG = Object.freeze({
  enabled: getBoolean(ENV.VITE_UPLOAD_ENABLED, true),

  endpoint: API_ENDPOINTS.files.upload,

  method: 'POST',

  maxFileSize: getNumber(
    ENV.VITE_UPLOAD_MAX_FILE_SIZE,
    10 * 1024 * 1024,
    1024
  ),

  maxFiles: getNumber(
    ENV.VITE_UPLOAD_MAX_FILES,
    10,
    1
  ),

  maxTotalSize: getNumber(
    ENV.VITE_UPLOAD_MAX_TOTAL_SIZE,
    25 * 1024 * 1024,
    1024
  ),

  multiple: true,

  allowEmptyFiles: false,

  preserveOriginalFilename: false,

  generateSafeFilename: true,

  credentials: 'include',

  timeout: getNumber(
    ENV.VITE_UPLOAD_TIMEOUT,
    60000,
    1000
  ),

  chunkedUpload: false,

  resumableUpload: false,

  overwriteExisting: false
});

// =============================================================================
// SUPPORTED MIME TYPES
// =============================================================================

export const UPLOAD_MIME_TYPES = Object.freeze({
  pdf: Object.freeze([
    'application/pdf'
  ]),

  images: Object.freeze([
    'image/jpeg',
    'image/png',
    'image/webp'
  ]),

  documents: Object.freeze([
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]),

  spreadsheets: Object.freeze([
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/csv'
  ]),

  archives: Object.freeze([
    'application/zip'
  ])
});

// =============================================================================
// SUPPORTED EXTENSIONS
// =============================================================================

export const UPLOAD_EXTENSIONS = Object.freeze({
  pdf: Object.freeze(['.pdf']),

  images: Object.freeze([
    '.jpg',
    '.jpeg',
    '.png',
    '.webp'
  ]),

  documents: Object.freeze([
    '.pdf',
    '.doc',
    '.docx'
  ]),

  spreadsheets: Object.freeze([
    '.xls',
    '.xlsx',
    '.csv'
  ]),

  archives: Object.freeze([
    '.zip'
  ])
});

// =============================================================================
// UPLOAD CATEGORIES
// =============================================================================

const createCategory = ({
  id,
  label,
  maxFiles = 1,
  maxFileSize = UPLOAD_CONFIG.maxFileSize,
  mimeTypes,
  extensions,
  required = false,
  multiple = false,
  description
}) => Object.freeze({
  id,
  label,
  maxFiles,
  maxFileSize,
  mimeTypes: Object.freeze([...mimeTypes]),
  extensions: Object.freeze([...extensions]),
  required,
  multiple,
  description
});

export const UPLOAD_CATEGORIES = Object.freeze({
  profileImage: createCategory({
    id: 'profile-image',
    label: 'Profile Image',
    maxFiles: 1,
    maxFileSize: 5 * 1024 * 1024,
    mimeTypes: UPLOAD_MIME_TYPES.images,
    extensions: UPLOAD_EXTENSIONS.images,
    description: 'Profile photograph.'
  }),

  identityProof: createCategory({
    id: 'identity-proof',
    label: 'Identity Proof',
    maxFiles: 5,
    maxFileSize: 5 * 1024 * 1024,
    mimeTypes: UPLOAD_MIME_TYPES.documents,
    extensions: UPLOAD_EXTENSIONS.documents,
    multiple: true,
    description: 'Identity verification documents.'
  }),

  educationCertificate: createCategory({
    id: 'education-certificate',
    label: 'Educational Certificates',
    maxFiles: 10,
    maxFileSize: 10 * 1024 * 1024,
    mimeTypes: UPLOAD_MIME_TYPES.documents,
    extensions: UPLOAD_EXTENSIONS.documents,
    multiple: true,
    description: 'Academic marksheets and certificates.'
  }),

  neetScorecard: createCategory({
    id: 'neet-scorecard',
    label: 'NEET Scorecard',
    maxFiles: 2,
    maxFileSize: 5 * 1024 * 1024,
    mimeTypes: UPLOAD_MIME_TYPES.documents,
    extensions: UPLOAD_EXTENSIONS.documents,
    multiple: true,
    description: 'NEET examination scorecards.'
  }),

  admissionApplication: createCategory({
    id: 'admission-application',
    label: 'Admission Documents',
    maxFiles: 10,
    maxFileSize: 10 * 1024 * 1024,
    mimeTypes: UPLOAD_MIME_TYPES.documents,
    extensions: UPLOAD_EXTENSIONS.documents,
    multiple: true,
    description: 'Admission application supporting documents.'
  }),

  addressProof: createCategory({
    id: 'address-proof',
    label: 'Address Proof',
    maxFiles: 5,
    maxFileSize: 5 * 1024 * 1024,
    mimeTypes: UPLOAD_MIME_TYPES.documents,
    extensions: UPLOAD_EXTENSIONS.documents,
    multiple: true,
    description: 'Residential address verification.'
  }),

  categoryCertificate: createCategory({
    id: 'category-certificate',
    label: 'Category Certificate',
    maxFiles: 3,
    maxFileSize: 5 * 1024 * 1024,
    mimeTypes: UPLOAD_MIME_TYPES.documents,
    extensions: UPLOAD_EXTENSIONS.documents,
    multiple: true,
    description: 'Applicable category or reservation certificates.'
  }),

  incomeCertificate: createCategory({
    id: 'income-certificate',
    label: 'Income Certificate',
    maxFiles: 3,
    maxFileSize: 5 * 1024 * 1024,
    mimeTypes: UPLOAD_MIME_TYPES.documents,
    extensions: UPLOAD_EXTENSIONS.documents,
    multiple: true,
    description: 'Income verification documents.'
  }),

  scholarshipDocument: createCategory({
    id: 'scholarship-document',
    label: 'Scholarship Documents',
    maxFiles: 10,
    maxFileSize: 10 * 1024 * 1024,
    mimeTypes: UPLOAD_MIME_TYPES.documents,
    extensions: UPLOAD_EXTENSIONS.documents,
    multiple: true,
    description: 'Scholarship application documents.'
  }),

  resume: createCategory({
    id: 'resume',
    label: 'Resume / CV',
    maxFiles: 3,
    maxFileSize: 5 * 1024 * 1024,
    mimeTypes: UPLOAD_MIME_TYPES.documents,
    extensions: UPLOAD_EXTENSIONS.documents,
    multiple: true,
    description: 'Professional resume or curriculum vitae.'
  }),

  spreadsheet: createCategory({
    id: 'spreadsheet',
    label: 'Spreadsheet',
    maxFiles: 5,
    maxFileSize: 10 * 1024 * 1024,
    mimeTypes: UPLOAD_MIME_TYPES.spreadsheets,
    extensions: UPLOAD_EXTENSIONS.spreadsheets,
    multiple: true,
    description: 'Spreadsheet and CSV files.'
  })
});

// =============================================================================
// FILE VALIDATION MESSAGES
// =============================================================================

export const UPLOAD_MESSAGES = Object.freeze({
  disabled: 'File uploads are currently unavailable.',

  noFile: 'Please select at least one file.',

  invalidFile: 'The selected file is invalid.',

  invalidType: 'This file type is not supported.',

  invalidExtension: 'This file extension is not supported.',

  invalidMimeType: 'This file MIME type is not supported.',

  fileTooLarge: 'The selected file exceeds the permitted size.',

  tooManyFiles: 'Too many files selected.',

  totalSizeExceeded: 'The combined file size exceeds the upload limit.',

  emptyFile: 'Empty files cannot be uploaded.',

  invalidCategory: 'The selected upload category is invalid.',

  uploadFailed: 'The file could not be uploaded.',

  uploadTimeout: 'The upload request timed out.',

  uploadSuccess: 'File uploaded successfully.'
});

// =============================================================================
// FILE UTILITIES
// =============================================================================

export const formatFileSize = (bytes) => {
  if (!Number.isFinite(bytes) || bytes < 0) {
    return '0 Bytes';
  }

  if (bytes === 0) {
    return '0 Bytes';
  }

  const units = [
    'Bytes',
    'KB',
    'MB',
    'GB',
    'TB'
  ];

  const index = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1
  );

  const size = bytes / (1024 ** index);

  return `${Number(size.toFixed(2))} ${units[index]}`;
};

export const getFileExtension = (filename) => {
  if (typeof filename !== 'string') {
    return '';
  }

  const cleanName = filename
    .split(/[\\/]/)
    .pop()
    .trim();

  const lastDot = cleanName.lastIndexOf('.');

  if (lastDot <= 0) {
    return '';
  }

  return cleanName.slice(lastDot).toLowerCase();
};

export const sanitizeFilename = (filename) => {
  if (typeof filename !== 'string') {
    return 'upload';
  }

  const extension = getFileExtension(filename);

  const baseName = filename
    .split(/[\\/]/)
    .pop()
    .replace(/\.[^.]*$/, '')
    .normalize('NFKC')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 100);

  const safeBaseName = baseName || 'upload';

  return `${safeBaseName}${extension}`;
};

// =============================================================================
// CATEGORY VALIDATION
// =============================================================================

export const getUploadCategory = (category) => {
  return UPLOAD_CATEGORIES[category] ?? null;
};

// =============================================================================
// INDIVIDUAL FILE VALIDATION
// =============================================================================

export const validateFile = (
  file,
  category = null
) => {
  const errors = [];

  if (!UPLOAD_CONFIG.enabled) {
    return Object.freeze({
      valid: false,
      errors: Object.freeze([
        UPLOAD_MESSAGES.disabled
      ])
    });
  }

  if (
    !file ||
    typeof file.name !== 'string' ||
    typeof file.size !== 'number'
  ) {
    return Object.freeze({
      valid: false,
      errors: Object.freeze([
        UPLOAD_MESSAGES.invalidFile
      ])
    });
  }

  const policy = category
    ? getUploadCategory(category)
    : null;

  if (category && !policy) {
    errors.push(UPLOAD_MESSAGES.invalidCategory);
  }

  if (file.size === 0 && !UPLOAD_CONFIG.allowEmptyFiles) {
    errors.push(UPLOAD_MESSAGES.emptyFile);
  }

  const maxFileSize = policy?.maxFileSize ??
    UPLOAD_CONFIG.maxFileSize;

  if (file.size > maxFileSize) {
    errors.push(
      `${UPLOAD_MESSAGES.fileTooLarge} Maximum: ${formatFileSize(maxFileSize)}.`
    );
  }

  const extension = getFileExtension(file.name);

  const allowedExtensions = policy
    ? policy.extensions
    : [
        ...UPLOAD_EXTENSIONS.pdf,
        ...UPLOAD_EXTENSIONS.images,
        ...UPLOAD_EXTENSIONS.documents,
        ...UPLOAD_EXTENSIONS.spreadsheets
      ];

  const allowedMimeTypes = policy
    ? policy.mimeTypes
    : [
        ...UPLOAD_MIME_TYPES.pdf,
        ...UPLOAD_MIME_TYPES.images,
        ...UPLOAD_MIME_TYPES.documents,
        ...UPLOAD_MIME_TYPES.spreadsheets
      ];

  if (!allowedExtensions.includes(extension)) {
    errors.push(UPLOAD_MESSAGES.invalidExtension);
  }

  if (
    !file.type ||
    !allowedMimeTypes.includes(file.type)
  ) {
    errors.push(UPLOAD_MESSAGES.invalidMimeType);
  }

  return Object.freeze({
    valid: errors.length === 0,
    fileName: sanitizeFilename(file.name),
    size: file.size,
    formattedSize: formatFileSize(file.size),
    extension,
    errors: Object.freeze(errors)
  });
};

// =============================================================================
// MULTIPLE FILE VALIDATION
// =============================================================================

export const validateFiles = (
  files,
  category = null
) => {
  const fileList = Array.from(files ?? []);

  const errors = [];

  if (!UPLOAD_CONFIG.enabled) {
    errors.push(UPLOAD_MESSAGES.disabled);
  }

  if (fileList.length === 0) {
    errors.push(UPLOAD_MESSAGES.noFile);
  }

  const policy = category
    ? getUploadCategory(category)
    : null;

  if (category && !policy) {
    errors.push(UPLOAD_MESSAGES.invalidCategory);
  }

  const maxFiles = policy?.maxFiles ??
    UPLOAD_CONFIG.maxFiles;

  if (fileList.length > maxFiles) {
    errors.push(
      `${UPLOAD_MESSAGES.tooManyFiles} Maximum: ${maxFiles}.`
    );
  }

  if (fileList.length > 1 && policy && !policy.multiple) {
    errors.push('Multiple files are not permitted for this category.');
  }

  const totalSize = fileList.reduce(
    (total, file) => total + (Number(file?.size) || 0),
    0
  );

  if (totalSize > UPLOAD_CONFIG.maxTotalSize) {
    errors.push(
      `${UPLOAD_MESSAGES.totalSizeExceeded} Maximum: ${formatFileSize(UPLOAD_CONFIG.maxTotalSize)}.`
    );
  }

  const results = fileList.map((file) =>
    validateFile(file, category)
  );

  results.forEach((result) => {
    errors.push(...result.errors);
  });

  return Object.freeze({
    valid: errors.length === 0,
    count: fileList.length,
    totalSize,
    formattedTotalSize: formatFileSize(totalSize),
    files: Object.freeze(results),
    errors: Object.freeze([...new Set(errors)])
  });
};

// =============================================================================
// ACCEPT ATTRIBUTE GENERATOR
// =============================================================================

export const getAcceptedFileTypes = (category = null) => {
  const policy = category
    ? getUploadCategory(category)
    : null;

  if (category && !policy) {
    return '';
  }

  const extensions = policy
    ? policy.extensions
    : [
        ...UPLOAD_EXTENSIONS.pdf,
        ...UPLOAD_EXTENSIONS.images,
        ...UPLOAD_EXTENSIONS.documents,
        ...UPLOAD_EXTENSIONS.spreadsheets
      ];

  return [...new Set(extensions)].join(',');
};

// =============================================================================
// UPLOAD REQUEST UTILITIES
// =============================================================================

export const createUploadFormData = (
  files,
  category,
  metadata = {}
) => {
  const fileList = Array.from(files ?? []);

  const validation = validateFiles(
    fileList,
    category
  );

  if (!validation.valid) {
    const error = new Error(
      validation.errors.join(' ')
    );

    error.code = 'UPLOAD_VALIDATION_FAILED';
    error.validation = validation;

    throw error;
  }

  const formData = new FormData();

  fileList.forEach((file) => {
    formData.append(
      'files',
      file,
      sanitizeFilename(file.name)
    );
  });

  formData.append('category', category || 'general');

  formData.append(
    'metadata',
    JSON.stringify(metadata)
  );

  return formData;
};

export const createUploadRequest = (
  files,
  category,
  metadata = {},
  options = {}
) => {
  const formData = createUploadFormData(
    files,
    category,
    metadata
  );

  return {
    url: UPLOAD_CONFIG.endpoint,
    method: UPLOAD_CONFIG.method,

    credentials: UPLOAD_CONFIG.credentials,

    headers: {
      Accept: 'application/json',
      ...(options.headers ?? {})
    },

    body: formData,

    signal: options.signal
  };
};

// =============================================================================
// COMPLETE EXPORT
// =============================================================================

export const UPLOAD_SETTINGS = Object.freeze({
  global: UPLOAD_CONFIG,
  mimeTypes: UPLOAD_MIME_TYPES,
  extensions: UPLOAD_EXTENSIONS,
  categories: UPLOAD_CATEGORIES,
  messages: UPLOAD_MESSAGES
});

export default UPLOAD_SETTINGS;
