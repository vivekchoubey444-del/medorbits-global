/**
 * MedOrbits Global
 * File: src/workers/report.worker.js
 * Version: 1.0.0
 *
 * Purpose:
 *   Generate application and operational reports.
 *
 * Features:
 *   - CSV and JSON report formats.
 *   - Configurable date filters.
 *   - Record limits.
 *   - Data-provider integration.
 *   - Safe output directory handling.
 *   - Atomic file creation.
 *   - Structured logging.
 *
 * No automatic execution on import.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

const DEFAULT_CONFIG = Object.freeze({
  enabled: true,
  outputDirectory: null,
  maxRecords: 50000,
  allowedFormats: ['csv', 'json'],
  overwrite: false
});

const REPORT_TYPES = Object.freeze([
  'applications',
  'admissions',
  'students',
  'payments',
  'operations'
]);

function createLogger(logger = console) {
  return {
    info(message, metadata = {}) {
      logger.info?.('[report-worker] ' + message, metadata);
    },
    warn(message, metadata = {}) {
      logger.warn?.('[report-worker] ' + message, metadata);
    },
    error(message, metadata = {}) {
      logger.error?.('[report-worker] ' + message, metadata);
    }
  };
}

function createReportError(message, code, statusCode = 400) {
  const error = new Error(message);
  error.name = 'ReportWorkerError';
  error.code = code;
  error.statusCode = statusCode;
  return error;
}

function validateConfig(config = {}) {
  if (!config || typeof config !== 'object' || Array.isArray(config)) {
    throw new TypeError('Report configuration must be an object.');
  }

  const settings = {
    ...DEFAULT_CONFIG,
    ...config
  };

  if (
    !Number.isInteger(settings.maxRecords) ||
    settings.maxRecords < 1
  ) {
    throw new RangeError('maxRecords must be a positive integer.');
  }

  if (
    !Array.isArray(settings.allowedFormats) ||
    settings.allowedFormats.length === 0 ||
    settings.allowedFormats.some(
      (format) => !['csv', 'json'].includes(format)
    )
  ) {
    throw new TypeError('Invalid report formats.');
  }

  return settings;
}

function validateJob(job) {
  if (!job || typeof job !== 'object' || Array.isArray(job)) {
    throw createReportError('Invalid report job.', 'INVALID_REPORT_JOB');
  }

  if (!REPORT_TYPES.includes(job.type)) {
    throw createReportError(
      'Unsupported report type.',
      'UNSUPPORTED_REPORT_TYPE'
    );
  }

  if (
    job.format !== undefined &&
    !['csv', 'json'].includes(job.format)
  ) {
    throw createReportError(
      'Unsupported report format.',
      'UNSUPPORTED_REPORT_FORMAT'
    );
  }

  if (
    job.filters !== undefined &&
    (!job.filters ||
      typeof job.filters !== 'object' ||
      Array.isArray(job.filters))
  ) {
    throw createReportError(
      'Report filters must be an object.',
      'INVALID_REPORT_FILTERS'
    );
  }

  return {
    ...job,
    reportId: job.reportId ?? randomUUID(),
    format: job.format ?? 'csv',
    filters: job.filters ?? {}
  };
}

function validateDate(value, fieldName) {
  if (value === undefined || value === null) {
    return null;
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    throw createReportError(
      `Invalid ${fieldName} date.`,
      'INVALID_REPORT_DATE'
    );
  }

  return date;
}

function validateFilters(filters) {
  const startDate = validateDate(filters.startDate, 'start');
  const endDate = validateDate(filters.endDate, 'end');

  if (startDate && endDate && startDate > endDate) {
    throw createReportError(
      'Start date cannot be after end date.',
      'INVALID_DATE_RANGE'
    );
  }

  return {
    ...filters,
    startDate: startDate?.toISOString() ?? null,
    endDate: endDate?.toISOString() ?? null
  };
}

function escapeCsv(value) {
  let normalized;

  if (value === null || value === undefined) {
    normalized = '';
  } else if (typeof value === 'object') {
    normalized = JSON.stringify(value);
  } else {
    normalized = String(value);
  }

  // Prevent spreadsheet formula injection.
  if (/^[\s]*[=+\-@]/.test(normalized)) {
    normalized = `'${normalized}`;
  }

  return `"${normalized.replaceAll('"', '""')}"`;
}

function toCsv(records) {
  if (records.length === 0) {
    return '';
  }

  const columns = [
    ...new Set(records.flatMap((record) => Object.keys(record)))
  ];

  const header = columns.map(escapeCsv).join(',');

  const rows = records.map((record) =>
    columns
      .map((column) => escapeCsv(record[column]))
      .join(',')
  );

  return [header, ...rows].join('\n');
}

function isInside(parent, target) {
  const relative = path.relative(parent, target);

  return (
    relative !== '' &&
    relative !== '..' &&
    !relative.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(relative)
  );
}

async function writeReport({
  outputDirectory,
  fileName,
  content,
  overwrite
}) {
  await fs.mkdir(outputDirectory, { recursive: true });

  const root = await fs.realpath(outputDirectory);
  const target = path.resolve(root, fileName);

  if (!isInside(root, target)) {
    throw createReportError(
      'Report output path is outside the output directory.',
      'REPORT_PATH_FORBIDDEN',
      403
    );
  }

  if (!overwrite) {
    try {
      await fs.access(target);

      throw createReportError(
        'Report file already exists.',
        'REPORT_ALREADY_EXISTS',
        409
      );
    } catch (error) {
      if (error.code !== 'ENOENT') {
        throw error;
      }
    }
  }

  const temporaryPath = path.join(
    root,
    `.${randomUUID()}.tmp`
  );

  try {
    await fs.writeFile(temporaryPath, content, {
      encoding: 'utf8',
      flag: 'wx',
      mode: 0o600
    });

    if (overwrite) {
      await fs.rename(temporaryPath, target);
    } else {
      await fs.link(temporaryPath, target);
      await fs.unlink(temporaryPath);
    }
  } catch (error) {
    await fs.rm(temporaryPath, { force: true }).catch(() => {});
    throw error;
  }

  return target;
}

export async function generateReport({
  job,
  dataProvider,
  config = {},
  logger = console
} = {}) {
  const log = createLogger(logger);
  const settings = validateConfig(config);

  if (!settings.enabled) {
    throw createReportError(
      'Report generation is disabled.',
      'REPORT_GENERATION_DISABLED',
      503
    );
  }

  if (typeof dataProvider !== 'function') {
    throw new TypeError('A report data provider is required.');
  }

  const validatedJob = validateJob(job);

  if (!settings.allowedFormats.includes(validatedJob.format)) {
    throw createReportError(
      'Requested report format is disabled.',
      'REPORT_FORMAT_DISABLED'
    );
  }

  if (!settings.outputDirectory) {
    throw new TypeError('A report output directory is required.');
  }

  const filters = validateFilters(validatedJob.filters);

  const startedAt = new Date().toISOString();

  log.info('Report generation started.', {
    reportId: validatedJob.reportId,
    type: validatedJob.type,
    format: validatedJob.format
  });

  try {
    const records = await dataProvider({
      type: validatedJob.type,
      filters,
      limit: settings.maxRecords
    });

    if (!Array.isArray(records)) {
      throw createReportError(
        'Data provider must return an array.',
        'INVALID_REPORT_DATA'
      );
    }

    if (records.length > settings.maxRecords) {
      throw createReportError(
        'Report exceeds the maximum record limit.',
        'REPORT_LIMIT_EXCEEDED',
        413
      );
    }

    const content =
      validatedJob.format === 'json'
        ? JSON.stringify(records, null, 2)
        : toCsv(records);

    const fileName =
      `report-${validatedJob.type}-${validatedJob.reportId}.` +
      validatedJob.format;

    const filePath = await writeReport({
      outputDirectory: settings.outputDirectory,
      fileName,
      content,
      overwrite: settings.overwrite
    });

    const result = {
      reportId: validatedJob.reportId,
      type: validatedJob.type,
      format: validatedJob.format,
      recordCount: records.length,
      filePath,
      status: 'completed',
      startedAt,
      completedAt: new Date().toISOString()
    };

    log.info('Report generation completed.', {
      reportId: result.reportId,
      recordCount: result.recordCount
    });

    return result;
  } catch (error) {
    log.error('Report generation failed.', {
      reportId: validatedJob.reportId,
      code: error.code ?? 'REPORT_GENERATION_FAILED',
      message: error.message
    });

    throw error;
  }
}

export {
  DEFAULT_CONFIG,
  REPORT_TYPES,
  validateJob,
  validateFilters,
  toCsv
};

export default generateReport;
