#!/usr/bin/env node

// =============================================================================
// MEDORBITS -- DOCUMENT BRANDING AND PDF GENERATION ENGINE
// =============================================================================
//
// File: /scripts/brand-pdfs.js
// Version: 3.1.0
//
// PURPOSE:
//   Download, read, save, convert, generate, and brand company documents.
//
// FEATURES:
//   - HTTPS document downloads
//   - Original-file preservation
//   - PDF conversion through LibreOffice
//   - Image-to-PDF conversion
//   - Text-to-PDF generation
//   - Existing PDF branding
//   - Company logo and watermark
//   - Corporate headers and footers
//   - Third-party copyright preservation
//   - Batch directory processing
//   - Automatic output creation and replacement
//   - JSON reporting
//
// RUNTIME:
//   Node.js >= 22.13.0
//
// REQUIRED DEPENDENCY:
//   pdf-lib
//
// OPTIONAL SYSTEM DEPENDENCY:
//   LibreOffice (soffice)
//
// =============================================================================

import {
  PDFDocument,
  StandardFonts,
  rgb,
  degrees,
} from 'pdf-lib';

import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';

import {
  access,
  mkdtemp,
  readFile,
  readdir,
  rename,
  rm,
} from 'node:fs/promises';

import {
  basename,
  dirname,
  extname,
  join,
  relative,
  resolve,
  sep,
} from 'node:path';

import { tmpdir } from 'node:os';
import { spawn } from 'node:child_process';
import { pipeline } from 'node:stream/promises';
import { pathToFileURL } from 'node:url';


// =============================================================================
// 01. PROJECT CONFIGURATION
// =============================================================================

const CONFIG = Object.freeze({
  version: '3.1.0',

  company: {
    name: 'MedOrbits',

    tagline: 'Education | Admissions | Careers | Recruitment',

    slogan: 'STUDY | WORK | GROW',

    copyright: 'Copyright (c) 2026, MedOrbits',

    footer:
      'Prepared or processed by MedOrbits. Third-party rights remain with their respective owners.',

    legal:
      'This document may contain third-party material. Original copyright, licensing and attribution requirements remain applicable.',

    website:
      process.env.MEDORBITS_WEBSITE || 'medorbits.in',
  },

  paths: {
    root: process.cwd(),

    input: resolve(
      process.env.MEDORBITS_DOCUMENT_INPUT || 'downloads',
    ),

    output: resolve(
      process.env.MEDORBITS_DOCUMENT_OUTPUT ||
      'storage/branded-documents',
    ),

    logo: resolve(
      process.env.MEDORBITS_LOGO ||
      'assets/brand/medorbits-logo.png',
    ),
  },

  limits: {
    maxDownloadBytes: 50 * 1024 * 1024,
    maxRedirects: 5,
    requestTimeoutMs: 60_000,
    maxTextCharacters: 2_000_000,
  },

  pdf: {
    margin: 42,
    headerHeight: 52,
    footerHeight: 48,
    watermarkSize: 34,
    watermarkOpacity: 0.075,

    brandColor: rgb(0.20, 0.13, 0.25),
    accentColor: rgb(0.55, 0.25, 0.36),
    mutedColor: rgb(0.42, 0.42, 0.45),
    lightColor: rgb(0.88, 0.85, 0.87),
    watermarkColor: rgb(0.55, 0.25, 0.36),
  },

  supportedExtensions: new Set([
    '.pdf',
    '.doc',
    '.docx',
    '.odt',
    '.rtf',
    '.html',
    '.htm',
    '.txt',
    '.png',
    '.jpg',
    '.jpeg',
  ]),

  officeExtensions: new Set([
    '.doc',
    '.docx',
    '.odt',
    '.rtf',
    '.html',
    '.htm',
  ]),

  imageExtensions: new Set([
    '.png',
    '.jpg',
    '.jpeg',
  ]),
});


// =============================================================================
// 02. EXECUTION STATE
// =============================================================================

const REPORT = {
  version: CONFIG.version,
  startedAt: new Date().toISOString(),
  finishedAt: null,

  summary: {
    discovered: 0,
    downloaded: 0,
    converted: 0,
    branded: 0,
    skipped: 0,
    failed: 0,
  },

  processed: [],
  errors: [],
  warnings: [],
};


// =============================================================================
// 03. TERMINAL OUTPUT
// =============================================================================

const COLORS = {
  reset: '\x1b[0m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
};

function log(message, color = 'reset') {
  const prefix = COLORS[color] || COLORS.reset;

  process.stdout.write(
    `${prefix}[MedOrbits PDF] ${message}${COLORS.reset}\n`,
  );
}

function fail(message) {
  log(message, 'red');
}

function messageOf(error) {
  return error instanceof Error
    ? error.message
    : String(error);
}


// =============================================================================
// 04. ARGUMENT PARSING
// =============================================================================

function parseArguments(argv) {
  const options = {
    input: CONFIG.paths.input,
    output: CONFIG.paths.output,
    logo: CONFIG.paths.logo,
    url: null,

    recursive: false,
    force: true,

    watermark: true,
    header: true,
    footer: true,

    json: false,
    help: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    const next = argv[index + 1];

    switch (argument) {
      case '--input':
        options.input = resolve(requireValue(argument, next));
        index += 1;
        break;

      case '--output':
        options.output = resolve(requireValue(argument, next));
        index += 1;
        break;

      case '--logo':
        options.logo = resolve(requireValue(argument, next));
        index += 1;
        break;

      case '--url':
        options.url = requireValue(argument, next);
        index += 1;
        break;

      case '--recursive':
        options.recursive = true;
        break;

      case '--force':
        options.force = true;
        break;

      case '--no-watermark':
        options.watermark = false;
        break;

      case '--no-header':
        options.header = false;
        break;

      case '--no-footer':
        options.footer = false;
        break;

      case '--json':
        options.json = true;
        break;

      case '--help':
      case '-h':
        options.help = true;
        break;

      default:
        throw new Error(`Unknown argument: ${argument}`);
    }
  }

  options.input = resolve(options.input);
  options.output = resolve(options.output);
  options.logo = resolve(options.logo);

  return options;
}

function requireValue(argument, value) {
  if (!value || value.startsWith('--')) {
    throw new Error(`${argument} requires a value.`);
  }

  return value;
}


// =============================================================================
// 05. HELP
// =============================================================================

function printHelp() {
  process.stdout.write(`
MEDORBITS DOCUMENT BRANDING ENGINE
Version ${CONFIG.version}

USAGE

  node scripts/brand-pdfs.js [options]

OPTIONS

  --input <directory>
      Directory containing original documents.

  --output <directory>
      Directory for branded PDF files.

  --logo <file>
      MedOrbits PNG or JPEG logo.

  --url <https-url>
      Download and save a document before processing.

  --recursive
      Process nested input directories.

  --force
      Replace existing branded output files.

  --no-watermark
      Disable the MedOrbits watermark.

  --no-header
      Disable the branded header.

  --no-footer
      Disable the branded footer.

  --json
      Print machine-readable JSON results.

  --help
      Display this help message.

EXAMPLES

  node scripts/brand-pdfs.js

  node scripts/brand-pdfs.js --recursive

  node scripts/brand-pdfs.js --json

  node scripts/brand-pdfs.js \\
    --input downloads \\
    --output storage/branded-documents

  node scripts/brand-pdfs.js \\
    --url https://example.com/document.pdf

SUPPORTED INPUTS

  PDF, DOC, DOCX, ODT, RTF, HTML, HTM,
  TXT, PNG, JPG, JPEG

PROCESSING

  Documents are read automatically.
  PDFs are branded automatically.
  Existing output PDFs are replaced automatically.
  Original source documents are retained.

`);
}


// =============================================================================
// 06. DIRECTORY MANAGEMENT
// =============================================================================

async function ensureDirectory(directory) {
  await mkdirSync(directory, {
    recursive: true,
  });
}

async function fileExists(filePath) {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

function isInsideDirectory(parent, child) {
  const relativePath = relative(parent, child);

  return (
    relativePath === '' ||
    (
      relativePath !== '..' &&
      !relativePath.startsWith(`..${sep}`) &&
      !relativePath.startsWith(`../`) &&
      !relativePath.startsWith(`..\\`)
    )
  );
}


// =============================================================================
// 07. DOCUMENT DOWNLOAD
// =============================================================================

function safeFilename(value) {
  const cleaned = basename(value)
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/[<>:"/\\|?*]/g, '_')
    .replace(/^\.+$/, 'document')
    .trim();

  return cleaned.slice(0, 180) || 'downloaded-document';
}

async function downloadDocument(urlValue, inputDirectory) {
  const url = new URL(urlValue);

  await ensureDirectory(inputDirectory);

  const response = await fetch(url, {
    method: 'GET',
    redirect: 'follow',
    signal: AbortSignal.timeout(
      CONFIG.limits.requestTimeoutMs,
    ),
    headers: {
      'User-Agent': 'MedOrbits-Document-Processor/3.1',
      Accept: 'application/pdf,application/octet-stream,*/*',
    },
  });

  if (!response.ok) {
    throw new Error(
      `Download failed: HTTP ${response.status}`,
    );
  }

  const declaredLength = Number(
    response.headers.get('content-length') || 0,
  );

  if (declaredLength > CONFIG.limits.maxDownloadBytes) {
    throw new Error('Downloaded document exceeds the configured size limit.');
  }

  const filename = safeFilename(
    basename(decodeURIComponent(url.pathname)) ||
    'downloaded-document',
  );

  const extension = extname(filename).toLowerCase();

  if (!CONFIG.supportedExtensions.has(extension)) {
    throw new Error(`Unsupported downloaded format: ${extension}`);
  }

  const destination = join(inputDirectory, filename);
  const temporaryPath = `${destination}.download-${process.pid}`;

  let receivedBytes = 0;

  try {
    if (!response.body) {
      throw new Error('Download response contains no document data.');
    }

    const transform = new TransformStream({
      transform(chunk, controller) {
        receivedBytes += chunk.byteLength;

        if (receivedBytes > CONFIG.limits.maxDownloadBytes) {
          throw new Error('Download exceeds the configured size limit.');
        }

        controller.enqueue(chunk);
      },
    });

    await pipeline(
      response.body,
      transform,
      createWriteStream(temporaryPath, {
        flags: 'w',
        mode: 0o600,
      }),
    );

    if (receivedBytes === 0) {
      throw new Error('Downloaded file is empty.');
    }

    await rename(temporaryPath, destination);

    REPORT.summary.downloaded += 1;

    log(`Downloaded: ${filename}`, 'green');

    return destination;
  } catch (error) {
    await rm(temporaryPath, {
      force: true,
    });

    throw error;
  }
}


// =============================================================================
// 08. LOGO LOADING
// =============================================================================

async function loadLogo(logoPath) {
  if (!(await fileExists(logoPath))) {
    log(
      `Logo not found: ${logoPath}. Using text-only branding.`,
      'yellow',
    );

    return null;
  }

  const extension = extname(logoPath).toLowerCase();

  if (!['.png', '.jpg', '.jpeg'].includes(extension)) {
    throw new Error('Logo must be a PNG or JPEG file.');
  }

  return {
    bytes: await readFile(logoPath),
    extension,
  };
}

async function embedLogo(pdf, logo) {
  if (!logo) {
    return null;
  }

  if (logo.extension === '.png') {
    return pdf.embedPng(logo.bytes);
  }

  return pdf.embedJpg(logo.bytes);
}


// =============================================================================
// 09. PDF TEXT HELPERS
// =============================================================================

function wrapText(text, font, size, maximumWidth) {
  const words = String(text)
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ');

  const lines = [];
  let currentLine = '';

  for (const word of words) {
    const candidate = currentLine
      ? `${currentLine} ${word}`
      : word;

    if (
      font.widthOfTextAtSize(candidate, size) > maximumWidth &&
      currentLine
    ) {
      lines.push(currentLine);
      currentLine = word;
    } else {
      currentLine = candidate;
    }
  }

  if (currentLine) {
    lines.push(currentLine);
  }

  return lines;
}


// =============================================================================
// 10. CORPORATE HEADER
// =============================================================================

function drawHeader(page, fonts, logoImage) {
  const { width, height } = page.getSize();
  const margin = CONFIG.pdf.margin;
  const top = height - 28;

  if (logoImage) {
    const maxWidth = 92;
    const maxHeight = 34;

    const scale = Math.min(
      maxWidth / logoImage.width,
      maxHeight / logoImage.height,
    );

    const logoWidth = logoImage.width * scale;
    const logoHeight = logoImage.height * scale;

    page.drawImage(logoImage, {
      x: margin,
      y: top - logoHeight + 4,
      width: logoWidth,
      height: logoHeight,
    });
  } else {
    page.drawText(CONFIG.company.name, {
      x: margin,
      y: top - 10,
      size: 17,
      font: fonts.bold,
      color: CONFIG.pdf.brandColor,
    });
  }

  page.drawText(CONFIG.company.tagline, {
    x: margin,
    y: top - 39,
    size: 7,
    font: fonts.regular,
    color: CONFIG.pdf.mutedColor,
  });

  const websiteWidth = fonts.regular.widthOfTextAtSize(
    CONFIG.company.website,
    8,
  );

  page.drawText(CONFIG.company.website, {
    x: width - margin - websiteWidth,
    y: top - 10,
    size: 8,
    font: fonts.regular,
    color: CONFIG.pdf.accentColor,
  });

  page.drawLine({
    start: {
      x: margin,
      y: top - 47,
    },
    end: {
      x: width - margin,
      y: top - 47,
    },
    thickness: 0.8,
    color: CONFIG.pdf.lightColor,
  });
}


// =============================================================================
// 11. CORPORATE FOOTER
// =============================================================================

function drawFooter(page, fonts, pageNumber, totalPages) {
  const { width } = page.getSize();
  const margin = CONFIG.pdf.margin;
  const footerY = 32;

  page.drawLine({
    start: {
      x: margin,
      y: footerY + 28,
    },
    end: {
      x: width - margin,
      y: footerY + 28,
    },
    thickness: 0.8,
    color: CONFIG.pdf.lightColor,
  });

  page.drawText(CONFIG.company.copyright, {
    x: margin,
    y: footerY + 14,
    size: 7,
    font: fonts.bold,
    color: CONFIG.pdf.brandColor,
  });

  page.drawText(
    'Original third-party rights and notices remain applicable.',
    {
      x: margin,
      y: footerY + 3,
      size: 6.5,
      font: fonts.regular,
      color: CONFIG.pdf.mutedColor,
    },
  );

  const pageText = `${pageNumber} / ${totalPages}`;

  const pageTextWidth = fonts.regular.widthOfTextAtSize(
    pageText,
    8,
  );

  page.drawText(pageText, {
    x: width - margin - pageTextWidth,
    y: footerY + 14,
    size: 8,
    font: fonts.regular,
    color: CONFIG.pdf.mutedColor,
  });

  const brandWidth = fonts.bold.widthOfTextAtSize(
    CONFIG.company.slogan,
    6.5,
  );

  page.drawText(CONFIG.company.slogan, {
    x: width - margin - brandWidth,
    y: footerY + 3,
    size: 6.5,
    font: fonts.bold,
    color: CONFIG.pdf.accentColor,
  });
}


// =============================================================================
// 12. WATERMARK
// =============================================================================

function drawWatermark(page, fonts) {
  const { width, height } = page.getSize();
  const watermark = 'MEDORBITS';
  const size = CONFIG.pdf.watermarkSize;

  const textWidth = fonts.bold.widthOfTextAtSize(
    watermark,
    size,
  );

  page.drawText(watermark, {
    x: (width - textWidth) / 2,
    y: height / 2,
    size,
    font: fonts.bold,
    color: CONFIG.pdf.watermarkColor,
    opacity: CONFIG.pdf.watermarkOpacity,
    rotate: degrees(-35),
  });
}


// =============================================================================
// 13. BRANDING HELPERS
// =============================================================================

async function prepareBranding(pdf, options) {
  const fonts = {
    regular: await pdf.embedFont(StandardFonts.Helvetica),
    bold: await pdf.embedFont(StandardFonts.HelveticaBold),
  };

  const logoImage = await embedLogo(
    pdf,
    options.logo,
  );

  return {
    fonts,
    logoImage,
  };
}

function applyPageBranding(
  page,
  fonts,
  logoImage,
  options,
  pageNumber,
  totalPages,
) {
  if (options.watermark) {
    drawWatermark(page, fonts);
  }

  if (options.header) {
    drawHeader(page, fonts, logoImage);
  }

  if (options.footer) {
    drawFooter(
      page,
      fonts,
      pageNumber,
      totalPages,
    );
  }
}


// =============================================================================
// 14. EXISTING PDF BRANDING
// =============================================================================

async function brandPdf(inputPath, outputPath, options) {
  const inputBytes = await readFile(inputPath);

  const pdf = await PDFDocument.load(inputBytes, {
    updateMetadata: true,
  });

  pdf.setCreator('MedOrbits Document Branding Engine');
  pdf.setProducer('MedOrbits');
  pdf.setModificationDate(new Date());

  const { fonts, logoImage } = await prepareBranding(
    pdf,
    options,
  );

  const pages = pdf.getPages();

  if (pages.length === 0) {
    throw new Error('The input PDF has no pages.');
  }

  const totalPages = pages.length;

  pages.forEach((page, index) => {
    applyPageBranding(
      page,
      fonts,
      logoImage,
      options,
      index + 1,
      totalPages,
    );
  });

  const outputBytes = await pdf.save({
    useObjectStreams: true,
    addDefaultPage: false,
  });

  await ensureDirectory(dirname(outputPath));

  writeFileSync(outputPath, outputBytes, {
    flag: 'w',
    mode: 0o644,
  });

  return {
    pages: totalPages,
    bytes: outputBytes.length,
  };
}


// =============================================================================
// 15. TEXT-TO-PDF GENERATION
// =============================================================================

async function createTextPdf(inputPath, outputPath, options) {
  const text = await readFile(inputPath, 'utf8');

  if (text.length > CONFIG.limits.maxTextCharacters) {
    throw new Error('Text document exceeds the character limit.');
  }

  const pdf = await PDFDocument.create();

  pdf.setTitle(basename(inputPath, extname(inputPath)));
  pdf.setAuthor(CONFIG.company.name);
  pdf.setCreator('MedOrbits Document Branding Engine');
  pdf.setProducer('MedOrbits');

  const { fonts, logoImage } = await prepareBranding(
    pdf,
    options,
  );

  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const margin = CONFIG.pdf.margin;

  const contentTop = pageHeight - 112;
  const contentBottom = 90;

  const fontSize = 9;
  const lineHeight = 14;

  let page;
  let cursorY;

  function createPage() {
    page = pdf.addPage([
      pageWidth,
      pageHeight,
    ]);

    cursorY = contentTop;

    if (options.watermark) {
      drawWatermark(page, fonts);
    }

    if (options.header) {
      drawHeader(page, fonts, logoImage);
    }
  }

  createPage();

  const paragraphs = text
    .replace(/\r\n/g, '\n')
    .split('\n');

  for (const paragraph of paragraphs) {
    const lines = paragraph
      ? wrapText(
          paragraph,
          fonts.regular,
          fontSize,
          pageWidth - margin * 2,
        )
      : [''];

    for (const line of lines) {
      if (cursorY < contentBottom) {
        createPage();
      }

      if (line) {
        page.drawText(line, {
          x: margin,
          y: cursorY,
          size: fontSize,
          font: fonts.regular,
          color: CONFIG.pdf.brandColor,
        });
      }

      cursorY -= lineHeight;
    }

    cursorY -= 4;
  }

  const pages = pdf.getPages();

  if (options.footer) {
    pages.forEach((currentPage, index) => {
      drawFooter(
        currentPage,
        fonts,
        index + 1,
        pages.length,
      );
    });
  }

  const bytes = await pdf.save();

  await ensureDirectory(dirname(outputPath));

  writeFileSync(outputPath, bytes, {
    flag: 'w',
    mode: 0o644,
  });

  return {
    pages: pages.length,
    bytes: bytes.length,
  };
}


// =============================================================================
// 16. IMAGE-TO-PDF CONVERSION
// =============================================================================

async function createImagePdf(inputPath, outputPath, options) {
  const bytes = await readFile(inputPath);

  const pdf = await PDFDocument.create();

  pdf.setTitle(basename(inputPath, extname(inputPath)));
  pdf.setAuthor(CONFIG.company.name);
  pdf.setCreator('MedOrbits Document Branding Engine');

  const extension = extname(inputPath).toLowerCase();

  const image = extension === '.png'
    ? await pdf.embedPng(bytes)
    : await pdf.embedJpg(bytes);

  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const margin = 48;

  const availableWidth = pageWidth - margin * 2;
  const availableHeight = pageHeight - 160;

  const scale = Math.min(
    availableWidth / image.width,
    availableHeight / image.height,
  );

  const width = image.width * scale;
  const height = image.height * scale;

  const page = pdf.addPage([
    pageWidth,
    pageHeight,
  ]);

  const { fonts, logoImage } = await prepareBranding(
    pdf,
    options,
  );

  if (options.watermark) {
    drawWatermark(page, fonts);
  }

  if (options.header) {
    drawHeader(page, fonts, logoImage);
  }

  page.drawImage(image, {
    x: (pageWidth - width) / 2,
    y: (pageHeight - height) / 2,
    width,
    height,
  });

  if (options.footer) {
    drawFooter(page, fonts, 1, 1);
  }

  const outputBytes = await pdf.save();

  await ensureDirectory(dirname(outputPath));

  writeFileSync(outputPath, outputBytes, {
    flag: 'w',
    mode: 0o644,
  });

  return {
    pages: 1,
    bytes: outputBytes.length,
  };
}


// =============================================================================
// 17. LIBREOFFICE CONVERSION
// =============================================================================

function runCommand(command, args, options = {}) {
  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(command, args, {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      ...options,
    });

    let stdout = '';
    let stderr = '';

    let settled = false;

    const timeoutMs = options.timeoutMs || 120_000;

    const timeout = setTimeout(() => {
      child.kill('SIGTERM');

      setTimeout(() => {
        if (child.exitCode === null) {
          child.kill('SIGKILL');
        }
      }, 3000).unref();

      finish(
        new Error(`${command} timed out after ${timeoutMs} ms.`),
      );
    }, timeoutMs);

    function finish(error, result) {
      if (settled) {
        return;
      }

      settled = true;
      clearTimeout(timeout);

      if (error) {
        rejectPromise(error);
      } else {
        resolvePromise(result);
      }
    }

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
    });

    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });

    child.once('error', (error) => {
      finish(error);
    });

    child.once('close', (code) => {
      if (code !== 0) {
        finish(
          new Error(
            `${command} exited with code ${code}.\n${stderr || stdout}`,
          ),
        );

        return;
      }

      finish(null, {
        stdout,
        stderr,
      });
    });
  });
}

async function convertWithLibreOffice(
  inputPath,
  temporaryDirectory,
) {
  const profileDirectory = join(
    temporaryDirectory,
    'libreoffice-profile',
  );

  await ensureDirectory(profileDirectory);

  const command =
    process.env.LIBREOFFICE_BIN || 'soffice';

  const profileUrl = pathToFileURL(
    profileDirectory,
  ).toString();

  await runCommand(
    command,
    [
      '--headless',
      '--nologo',
      '--nodefault',
      '--nolockcheck',
      '--norestore',
      `-env:UserInstallation=${profileUrl}`,
      '--convert-to',
      'pdf',
      '--outdir',
      temporaryDirectory,
      inputPath,
    ],
    {
      timeoutMs: 120_000,
    },
  );

  const convertedPath = join(
    temporaryDirectory,
    `${basename(inputPath, extname(inputPath))}.pdf`,
  );

  if (!(await fileExists(convertedPath))) {
    throw new Error(
      `LibreOffice did not create the expected PDF: ${convertedPath}`,
    );
  }

  REPORT.summary.converted += 1;

  return convertedPath;
}


// =============================================================================
// 18. OUTPUT NAMING
// =============================================================================

function getOutputPath(inputPath, inputRoot, outputRoot) {
  const relativePath = relative(
    inputRoot,
    inputPath,
  );

  const directory = dirname(relativePath);

  const name = basename(
    inputPath,
    extname(inputPath),
  );

  return join(
    outputRoot,
    directory,
    `${name}.medorbits.pdf`,
  );
}


// =============================================================================
// 19. DOCUMENT PROCESSING
// =============================================================================

async function processDocument(
  inputPath,
  outputPath,
  options,
) {
  const extension = extname(inputPath).toLowerCase();

  if (!CONFIG.supportedExtensions.has(extension)) {
    throw new Error(`Unsupported format: ${extension}`);
  }

  await ensureDirectory(dirname(outputPath));

  const temporaryDirectory = await mkdtemp(
    join(tmpdir(), 'medorbits-pdf-'),
  );

  try {
    let result;

    if (extension === '.pdf') {
      result = await brandPdf(
        inputPath,
        outputPath,
        options,
      );
    } else if (extension === '.txt') {
      result = await createTextPdf(
        inputPath,
        outputPath,
        options,
      );
    } else if (CONFIG.imageExtensions.has(extension)) {
      result = await createImagePdf(
        inputPath,
        outputPath,
        options,
      );
    } else if (CONFIG.officeExtensions.has(extension)) {
      const sourcePdf = await convertWithLibreOffice(
        inputPath,
        temporaryDirectory,
      );

      result = await brandPdf(
        sourcePdf,
        outputPath,
        options,
      );
    } else {
      throw new Error(
        `No converter is available for ${extension}.`,
      );
    }

    return {
      ...result,
      input: inputPath,
      output: outputPath,
      status: 'branded',
    };
  } finally {
    await rm(temporaryDirectory, {
      recursive: true,
      force: true,
    });
  }
}


// =============================================================================
// 20. INPUT DISCOVERY
// =============================================================================

async function discoverDocuments(
  directory,
  recursive,
  outputDirectory,
) {
  const results = [];

  const entries = await readdir(directory, {
    withFileTypes: true,
  });

  for (const entry of entries) {
    const fullPath = join(
      directory,
      entry.name,
    );

    if (entry.isDirectory()) {
      if (
        entry.name === 'node_modules' ||
        entry.name === '.git' ||
        entry.name === '.venv' ||
        entry.name === '__pycache__'
      ) {
        continue;
      }

      if (isInsideDirectory(outputDirectory, fullPath)) {
        continue;
      }

      if (recursive) {
        results.push(
          ...await discoverDocuments(
            fullPath,
            recursive,
            outputDirectory,
          ),
        );
      }

      continue;
    }

    if (!entry.isFile()) {
      continue;
    }

    const extension = extname(entry.name).toLowerCase();

    if (!CONFIG.supportedExtensions.has(extension)) {
      continue;
    }

    if (entry.name.endsWith('.medorbits.pdf')) {
      continue;
    }

    results.push(fullPath);
  }

  return results;
}


// =============================================================================
// 21. REPORT GENERATION
// =============================================================================

function createReport() {
  REPORT.finishedAt = new Date().toISOString();

  REPORT.summary.discovered =
    REPORT.processed.length +
    REPORT.summary.skipped +
    REPORT.summary.failed;

  return REPORT;
}

function printReport(options) {
  const report = createReport();

  if (options.json) {
    process.stdout.write(
      `${JSON.stringify(report, null, 2)}\n`,
    );

    return;
  }

  log('----------------------------------------');

  log(`Discovered: ${report.summary.discovered}`, 'cyan');
  log(`Downloaded: ${report.summary.downloaded}`, 'blue');
  log(`Converted:  ${report.summary.converted}`, 'blue');
  log(`Branded:    ${report.summary.branded}`, 'green');
  log(`Skipped:    ${report.summary.skipped}`, 'yellow');
  log(`Failed:     ${report.summary.failed}`, 'red');

  log(`Output: ${CONFIG.paths.output}`, 'cyan');

  for (const item of REPORT.processed) {
    log(
      `CREATED: ${relative(CONFIG.paths.root, item.output)}`,
      'green',
    );
  }

  for (const item of REPORT.errors) {
    fail(`${item.file}: ${item.message}`);
  }

  for (const item of REPORT.warnings) {
    log(`${item.file}: ${item.message}`, 'yellow');
  }
}


// =============================================================================
// 22. MAIN EXECUTION
// =============================================================================

async function main() {
  const options = parseArguments(
    process.argv.slice(2),
  );

  if (options.help) {
    printHelp();
    return;
  }

  CONFIG.paths.input = options.input;
  CONFIG.paths.output = options.output;

  log('Starting document branding engine.', 'cyan');
  log(`Version: ${CONFIG.version}`);

  await ensureDirectory(options.input);
  await ensureDirectory(options.output);

  if (options.url) {
    await downloadDocument(
      options.url,
      options.input,
    );
  }

  options.logo = await loadLogo(options.logo);

  const documents = await discoverDocuments(
    options.input,
    options.recursive,
    options.output,
  );

  if (documents.length === 0) {
    REPORT.warnings.push({
      file: options.input,
      message: 'No supported documents were found.',
    });

    log('No supported documents were found.', 'yellow');
    printReport(options);
    return;
  }

  log(`Found ${documents.length} document(s).`, 'cyan');

  for (const inputPath of documents) {
    const outputPath = getOutputPath(
      inputPath,
      options.input,
      options.output,
    );

    log(`Processing: ${relative(options.input, inputPath)}`);

    try {
      const result = await processDocument(
        inputPath,
        outputPath,
        options,
      );

      REPORT.summary.branded += 1;
      REPORT.processed.push(result);

      log(`Created: ${outputPath}`, 'green');
      log(
        `${result.pages} page(s), ${result.bytes} bytes`,
        'blue',
      );
    } catch (error) {
      REPORT.summary.failed += 1;

      REPORT.errors.push({
        file: relative(options.input, inputPath),
        message: messageOf(error),
      });

      fail(`${basename(inputPath)}: ${messageOf(error)}`);
    }
  }

  printReport(options);

  if (REPORT.summary.failed > 0) {
    process.exitCode = 1;
  }
}


// =============================================================================
// 23. MODULE EXPORTS
// =============================================================================

export {
  CONFIG,
  REPORT,
  parseArguments,
  ensureDirectory,
  downloadDocument,
  loadLogo,
  wrapText,
  drawHeader,
  drawFooter,
  drawWatermark,
  brandPdf,
  createTextPdf,
  createImagePdf,
  convertWithLibreOffice,
  getOutputPath,
  processDocument,
  discoverDocuments,
  createReport,
  main,
};


// =============================================================================
// 24. PROCESS ENTRY POINT
// =============================================================================

const isMainModule =
  process.argv[1] &&
  import.meta.url === pathToFileURL(
    resolve(process.argv[1]),
  ).href;

if (isMainModule) {
  main().catch((error) => {
    fail(error.stack || error.message);
    process.exitCode = 1;
  });
}


// =============================================================================
// END OF MEDORBITS DOCUMENT BRANDING ENGINE
// =============================================================================
