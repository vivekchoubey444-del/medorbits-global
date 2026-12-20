#!/usr/bin/env node
'use strict';

// =============================================================================
// MEDORBITS -- PDF BRANDING UTILITY
// =============================================================================
//
// File: scripts/brand-pdfs.js
// Version: 2.0.0
//
// PURPOSE:
//   - Discover PDF files recursively.
//   - Read PDF files automatically.
//   - Add consistent MedOrbits document metadata.
//   - Write processed PDFs to a separate output directory.
//   - Automatically create output directories.
//   - Automatically replace existing branded output files.
//   - Support dry-run and JSON reporting.
//
// REQUIREMENTS:
//   - Node.js 20+
//   - pdf-lib
//
// USAGE:
//   node scripts/brand-pdfs.js --help
//   node scripts/brand-pdfs.js --dry-run
//   node scripts/brand-pdfs.js
//   node scripts/brand-pdfs.js --json
//   node scripts/brand-pdfs.js --input=documents/pdfs
//   node scripts/brand-pdfs.js --output=storage/branded-pdfs
//
// ENVIRONMENT:
//   PDF_INPUT_DIR
//   PDF_OUTPUT_DIR
//   PDF_AUTHOR
//   PDF_SUBJECT
//
// =============================================================================

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

import { PDFDocument } from 'pdf-lib';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ROOT = path.resolve(__dirname, '..');

const DEFAULT_INPUT_DIR =
  process.env.PDF_INPUT_DIR || 'documents/pdfs';

const DEFAULT_OUTPUT_DIR =
  process.env.PDF_OUTPUT_DIR || 'storage/branded-pdfs';

const DEFAULT_AUTHOR =
  process.env.PDF_AUTHOR || 'MedOrbits';

const DEFAULT_SUBJECT =
  process.env.PDF_SUBJECT || 'Official MedOrbits document';

const errors = [];
const warnings = [];
const processed = [];
const skipped = [];

function messageOf(error) {
  return error instanceof Error ? error.message : String(error);
}

function isInside(parent, child) {
  const relative = path.relative(parent, child);

  return (
    relative === '' ||
    (
      relative !== '..' &&
      !relative.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(relative)
    )
  );
}

function parseArguments(argv) {
  const options = {
    dryRun: false,
    json: false,
    help: false,
    input: DEFAULT_INPUT_DIR,
    output: DEFAULT_OUTPUT_DIR,
  };

  const seen = new Set();

  for (const arg of argv) {
    if (arg === '--dry-run') {
      options.dryRun = true;
      continue;
    }

    if (arg === '--json') {
      options.json = true;
      continue;
    }

    if (arg === '--help' || arg === '-h') {
      options.help = true;
      continue;
    }

    const match = arg.match(/^--(input|output)=(.*)$/);

    if (!match) {
      throw new Error(`Unknown argument: ${arg}`);
    }

    const [, key, value] = match;

    if (seen.has(key)) {
      throw new Error(`Option --${key} was provided more than once.`);
    }

    seen.add(key);

    if (!value.trim()) {
      throw new Error(`Option --${key} cannot be empty.`);
    }

    options[key] = value;
  }

  return options;
}

function resolveRepositoryPath(value) {
  return path.resolve(ROOT, value);
}

/**
 * Recursively discover PDF files.
 */
function discoverPdfs(directory) {
  const results = [];

  function walk(currentDirectory) {
    let entries;

    try {
      entries = fs.readdirSync(currentDirectory, {
        withFileTypes: true,
      });
    } catch (error) {
      errors.push({
        file: path.relative(ROOT, currentDirectory),
        message: `Cannot read directory: ${messageOf(error)}`,
      });

      return;
    }

    entries.sort((a, b) => a.name.localeCompare(b.name));

    for (const entry of entries) {
      const fullPath = path.join(currentDirectory, entry.name);

      if (entry.isDirectory()) {
        walk(fullPath);
        continue;
      }

      if (
        entry.isFile() &&
        path.extname(entry.name).toLowerCase() === '.pdf'
      ) {
        results.push(fullPath);
      }
    }
  }

  walk(directory);

  return results;
}

/**
 * Generate the matching output path.
 */
function createOutputPath(
  inputFile,
  inputDirectory,
  outputDirectory
) {
  const relative = path.relative(inputDirectory, inputFile);

  return path.resolve(outputDirectory, relative);
}

/**
 * Create PDF output metadata.
 */
function applyBranding(pdf, inputFile) {
  pdf.setTitle(
    path.basename(inputFile, path.extname(inputFile))
  );

  pdf.setAuthor(DEFAULT_AUTHOR);
  pdf.setSubject(DEFAULT_SUBJECT);
  pdf.setCreator('MedOrbits PDF Branding Utility');
  pdf.setProducer('MedOrbits');

  pdf.setKeywords([
    'MedOrbits',
    'document',
    'branded-pdf',
  ]);

  return pdf;
}

/**
 * Read, brand and write a PDF.
 */
async function brandPdf(
  inputFile,
  outputFile,
  options
) {
  const inputBytes = fs.readFileSync(inputFile);

  const pdf = await PDFDocument.load(inputBytes, {
    updateMetadata: false,
  });

  applyBranding(pdf, inputFile);

  const outputBytes = await pdf.save({
    useObjectStreams: true,
  });

  const outputDirectory = path.dirname(outputFile);

  fs.mkdirSync(outputDirectory, {
    recursive: true,
  });

  if (options.dryRun) {
    return {
      input: path.relative(ROOT, inputFile),
      output: path.relative(ROOT, outputFile),
      pages: pdf.getPageCount(),
      sizeBytes: outputBytes.length,
      status: 'dry-run',
    };
  }

  // Automatically write or replace the branded output.
  fs.writeFileSync(outputFile, outputBytes);

  return {
    input: path.relative(ROOT, inputFile),
    output: path.relative(ROOT, outputFile),
    pages: pdf.getPageCount(),
    sizeBytes: outputBytes.length,
    status: 'branded',
  };
}

function printHelp() {
  console.log(`MedOrbits PDF Branding Utility

Usage:
  node scripts/brand-pdfs.js [options]

Options:
  --input=PATH     Input PDF directory
  --output=PATH    Output directory
  --dry-run        Process without writing files
  --json           Print JSON results
  -h, --help       Show this help

Environment:
  PDF_INPUT_DIR
  PDF_OUTPUT_DIR
  PDF_AUTHOR
  PDF_SUBJECT

Default input:
  ${DEFAULT_INPUT_DIR}

Default output:
  ${DEFAULT_OUTPUT_DIR}

Original PDFs are retained in the input directory.
Branded PDFs are written to the output directory.
`);
}

/**
 * Main automated workflow.
 */
async function main() {
  let options;

  try {
    options = parseArguments(process.argv.slice(2));
  } catch (error) {
    console.error(`[MedOrbits PDF] ${messageOf(error)}`);
    process.exitCode = 2;
    return;
  }

  if (options.help) {
    printHelp();
    return;
  }

  const inputDirectory = resolveRepositoryPath(options.input);
  const outputDirectory = resolveRepositoryPath(options.output);

  if (!fs.existsSync(inputDirectory)) {
    errors.push({
      file: path.relative(ROOT, inputDirectory),
      message: 'Input directory does not exist.',
    });
  } else {
    const files = discoverPdfs(inputDirectory);

    if (files.length === 0) {
      warnings.push({
        file: path.relative(ROOT, inputDirectory),
        message: 'No PDF files found.',
      });
    }

    for (const inputFile of files) {
      const outputFile = createOutputPath(
        inputFile,
        inputDirectory,
        outputDirectory
      );

      try {
        const result = await brandPdf(
          inputFile,
          outputFile,
          options
        );

        if (options.dryRun) {
          skipped.push(result);
        } else {
          processed.push(result);
        }
      } catch (error) {
        errors.push({
          file: path.relative(ROOT, inputFile),
          message: messageOf(error),
        });
      }
    }
  }

  const result = {
    ok: errors.length === 0,
    dryRun: options.dryRun,

    summary: {
      discovered: processed.length + skipped.length + errors.length,
      branded: processed.length,
      skipped: skipped.length,
      errors: errors.length,
      warnings: warnings.length,
    },

    processed,
    skipped,
    errors,
    warnings,
  };

  if (options.json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log('\nMedOrbits PDF Branding Utility\n');

    console.log(`PDFs branded: ${processed.length}`);
    console.log(`Dry-run entries: ${skipped.length}`);
    console.log(`Errors: ${errors.length}`);
    console.log(`Warnings: ${warnings.length}`);

    for (const item of processed) {
      console.log(
        `BRANDED: ${item.input} -> ${item.output}`
      );
    }

    for (const item of skipped) {
      console.log(
        `DRY RUN: ${item.input} -> ${item.output}`
      );
    }

    for (const item of errors) {
      console.error(
        `ERROR: ${item.file}\n  ${item.message}`
      );
    }

    for (const item of warnings) {
      console.warn(
        `WARNING: ${item.file}\n  ${item.message}`
      );
    }

    console.log(
      errors.length === 0
        ? '\nPDF processing completed.'
        : '\nPDF processing completed with errors.'
    );
  }

  if (errors.length > 0) {
    process.exitCode = 1;
  }
}

export {
  isInside,
  parseArguments,
  resolveRepositoryPath,
  createOutputPath,
  discoverPdfs,
  applyBranding,
  brandPdf,
  main,
};

main().catch((error) => {
  console.error(`[MedOrbits PDF] ${messageOf(error)}`);
  process.exitCode = 1;
});
