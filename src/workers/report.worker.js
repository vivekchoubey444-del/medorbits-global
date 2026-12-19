'use strict';

/**
 * MedOrbits Global
 * Worker: report.worker.js
 * Version: 3.2.2
 *
 * Processes report generation and export jobs.
 */

const logger = require('../utils/logger');

const REPORT_TYPES = Object.freeze([
  'admission',
  'application',
  'student',
  'payment',
  'analytics',
  'recruitment',
]);

const REPORT_FORMATS = Object.freeze(['json', 'csv', 'xlsx', 'pdf']);

async function processReportWorker(job, services = {}) {
  if (!job || typeof job !== 'object') {
    throw new TypeError('A valid report job is required.');
  }

  const {
    id,
    type,
    format = 'json',
    filters = {},
    requestedBy,
  } = job;

  if (!id || !REPORT_TYPES.includes(type)) {
    throw new Error('Valid report id and type are required.');
  }

  if (!REPORT_FORMATS.includes(format)) {
    throw new Error(`Unsupported report format: ${format}`);
  }

  if (typeof services.generateReport !== 'function') {
    throw new Error('Report service generateReport() is required.');
  }

  try {
    const result = await services.generateReport({
      reportId: id,
      type,
      format,
      filters,
      requestedBy,
    });

    logger.info?.('Report generated.', {
      reportId: id,
      type,
      format,
    });

    return {
      success: true,
      reportId: id,
      type,
      format,
      result: result ?? null,
    };
  } catch (error) {
    logger.error?.('Report generation failed.', {
      reportId: id,
      type,
      message: error.message,
    });

    throw error;
  }
}

module.exports = {
  REPORT_TYPES,
  REPORT_FORMATS,
  processReportWorker,
};
