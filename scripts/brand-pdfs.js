#!/usr/bin/env node

/**
 * =============================================================================
 * MEDORBITS -- DOCUMENT BRANDING AND PDF GENERATION ENGINE
 * File: /scripts/brand-pdfs.js
 * Version: 3.0.0
 *
 * Purpose:
 *   Download, save, convert, generate, and brand company documents.
 *
 * Features:
 *   - HTTPS document downloads
 *   - Original-file preservation
 *   - PDF conversion through LibreOffice
 *   - Image-to-PDF conversion
 *   - Text-to-PDF generation
 *   - Existing PDF branding
 *   - Company logo and watermark
 *   - Corporate headers and footers
 *   - Third-party copyright preservation
 *   - Batch directory processing
 *
 * Runtime:
 *   Node.js >= 22.13.0
 *
 * Required dependency:
 *   pdf-lib
 *
 * Optional system dependency:
 *   LibreOffice (soffice)
 *
 * Logo:
 *   assets/brand/medorbits-logo.png
 *   Override with MEDORBITS_LOGO or --logo.
 *
 * Usage:
 *   node scripts/brand-pdfs.js --help
 *
 * =============================================================================
 */

import {
  PDFDocument,
  StandardFonts,
  rgb,
  degrees,
} from "pdf-lib";

import {
  createWriteStream,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from "node:fs";

import {
  access,
  mkdtemp,
  readFile,
  readdir,
  rename,
  rm,
  stat,
} from "node:fs/promises";

import {
  basename,
  dirname,
  extname,
  isAbsolute,
  join,
  relative,
  resolve,
  sep,
} from "node:path";

import {
  tmpdir,
} from "node:os";

import {
  spawn,
} from "node:child_process";

import {
  pipeline,
} from "node:stream/promises";

import {
  pathToFileURL,
} from "node:url";


// =============================================================================
// 01. PROJECT CONFIGURATION
// =============================================================================

const CONFIG = Object.freeze({
  version: "3.0.0",

  company: {
    name: "MedOrbits",

    tagline: "Education | Admissions | Careers | Recruitment",

    slogan: "STUDY | WORK | GROW",

    copyright: "Copyright (c) 2026, MedOrbits",

    footer:
      "Prepared or processed by MedOrbits. Third-party rights remain with their respective owners.",

    legal:
      "This document may contain third-party material. Original copyright, licensing and attribution requirements remain applicable.",

    website: process.env.MEDORBITS_WEBSITE || "medorbits.in",
  },

  paths: {
    root: process.cwd(),

    input: resolve(
      process.env.MEDORBITS_DOCUMENT_INPUT || "downloads",
    ),

    output: resolve(
      process.env.MEDORBITS_DOCUMENT_OUTPUT ||
      "storage/branded-documents",
    ),

    logo: resolve(
      process.env.MEDORBITS_LOGO ||
      "assets/brand/medorbits-logo.png",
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
    ".pdf",
    ".doc",
    ".docx",
    ".odt",
    ".rtf",
    ".html",
    ".htm",
    ".txt",
    ".png",
    ".jpg",
    ".jpeg",
  ]),

  officeExtensions: new Set([
    ".doc",
    ".docx",
    ".odt",
    ".rtf",
    ".html",
    ".htm",
  ]),

  imageExtensions: new Set([
    ".png",
    ".jpg",
    ".jpeg",
  ]),
});


// =============================================================================
// 02. TERMINAL OUTPUT
// =============================================================================

const COLORS = {
  reset: "\x1b[0m",
  red: "\x1b[31m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  blue: "\x1b[34m",
  cyan: "\x1b[36m",
};

function log(message, color = "reset") {
  const prefix = COLORS[color] || COLORS.reset;

  process.stdout.write(
    `${prefix}[MedOrbits PDF] ${message}${COLORS.reset}\n`,
  );
}

function fail(message) {
  log(message, "red");
}


// =============================================================================
// 03. ARGUMENT PARSING
// =============================================================================

function parseArguments(argv) {
  const options = {
    input: CONFIG.paths.input,

    output: CONFIG.paths.output,

    logo: CONFIG.paths.logo,

    url: null,

    recursive: false,

    force: false,

    watermark: true,

    header: true,

    footer: true,

    help: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];

    const next = argv[index + 1];

    switch (argument) {
      case "--input":
        options.input = resolve(requireValue(argument, next));
        index += 1;
        break;

      case "--output":
        options.output = resolve(requireValue(argument, next));
        index += 1;
        break;

      case "--logo":
        options.logo = resolve(requireValue(argument, next));
        index += 1;
        break;

      case "--url":
        options.url = requireValue(argument, next);
        index += 1;
        break;

      case "--recursive":
        options.recursive = true;
        break;

      case "--force":
        options.force = true;
        break;

      case "--no-watermark":
        options.watermark = false;
        break;

      case "--no-header":
        options.header = false;
        break;

      case "--no-footer":
        options.footer = false;
        break;

      case "--help":
      case "-h":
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
  if (!value || value.startsWith("--")) {
    throw new Error(`${argument} requires a value.`);
  }

  return value;
}


// =============================================================================
// 04. HELP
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

  --help
      Display this help message.

EXAMPLES

  node scripts/brand-pdfs.js

  node scripts/brand-pdfs.js --recursive

  node scripts/brand-pdfs.js \\
    --input downloads \\
    --output storage/branded-documents

  node scripts/brand-pdfs.js \\
    --url https://example.com/document.pdf

  node scripts/brand-pdfs.js \\
    --input downloads \\
    --output storage/branded-documents \\
    --logo assets/brand/medorbits-logo.png

SUPPORTED INPUTS

  PDF, DOC, DOCX, ODT, RTF, HTML, HTM,
  TXT, PNG, JPG, JPEG

IMPORTANT

  Original files are preserved.
  Branded PDFs are written separately.
  Third-party ownership and attribution are not transferred.

`);
}


// =============================================================================
// 05. DIRECTORY MANAGEMENT
// =============================================================================

async function ensureDirectory(directory) {
  await mkdir(directory, {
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
    relativePath === "" ||
    (
      relativePath !== ".." &&
      !relativePath.startsWith(`..${sep}`) &&
      !isAbsolute(relativePath)
    )
  );
}


// =============================================================================
// 06. SECURE DOCUMENT DOWNLOAD
// =============================================================================

function validateDownloadUrl(value) {
  const url = new URL(value);

  if (url.protocol !== "https:") {
    throw new Error("Only HTTPS document downloads are permitted.");
  }

  if (url.username || url.password) {
    throw new Error("URLs containing embedded credentials are prohibited.");
  }

  const hostname = url.hostname.toLowerCase();

  const blockedHosts = new Set([
    "localhost",
    "127.0.0.1",
    "::1",
    "0.0.0.0",
  ]);

  if (
    blockedHosts.has(hostname) ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal")
  ) {
    throw new Error("Local and internal download hosts are prohibited.");
  }

  return url;
}

function safeFilename(value) {
  const cleaned = basename(value)
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/[<>:"/\\|?*]/g, "_")
    .replace(/^\.+$/, "document")
    .trim();

  return cleaned.slice(0, 180) || "downloaded-document";
}

async function downloadDocument(urlValue, inputDirectory) {
  let currentUrl = validateDownloadUrl(urlValue);

  await ensureDirectory(inputDirectory);

  let response;

  for (
    let redirectCount = 0;
    redirectCount <= CONFIG.limits.maxRedirects;
    redirectCount += 1
  ) {
    response = await fetch(currentUrl, {
      method: "GET",

      redirect: "manual",

      signal: AbortSignal.timeout(
        CONFIG.limits.requestTimeoutMs,
      ),

      headers: {
        "User-Agent": "MedOrbits-Document-Processor/3.0",
        Accept: "application/pdf,application/octet-stream,*/*",
      },
    });

    if (
      response.status >= 300 &&
      response.status < 400
    ) {
      const location = response.headers.get("location");

      if (!location) {
        throw new Error("Download redirect has no destination.");
      }

      if (redirectCount === CONFIG.limits.maxRedirects) {
        throw new Error("Maximum download redirects exceeded.");
      }

      currentUrl = validateDownloadUrl(
        new URL(location, currentUrl).toString(),
      );

      continue;
    }

    break;
  }

  if (!response || !response.ok) {
    throw new Error(
      `Download failed: HTTP ${response?.status || "unknown"}`,
    );
  }

  const declaredLength = Number(
    response.headers.get("content-length") || 0,
  );

  if (
    declaredLength > CONFIG.limits.maxDownloadBytes
  ) {
    throw new Error("Downloaded document exceeds the size limit.");
  }

  const pathname = decodeURIComponent(
    currentUrl.pathname,
  );

  const filename = safeFilename(
    basename(pathname) || "downloaded-document",
  );

  const extension = extname(filename).toLowerCase();

  if (!CONFIG.supportedExtensions.has(extension)) {
    throw new Error(
      `Unsupported downloaded document format: ${extension || "unknown"}`,
    );
  }

  const destination = join(
    inputDirectory,
    filename,
  );

  if (await fileExists(destination)) {
    throw new Error(
      `Original file already exists: ${destination}. Use a different filename.`,
    );
  }

  const temporaryPath = `${destination}.download-${process.pid}`;

  let receivedBytes = 0;

  try {
    if (!response.body) {
      throw new Error("Download response contains no document data.");
    }

    const transform = new TransformStream({
      transform(chunk, controller) {
        receivedBytes += chunk.byteLength;

        if (
          receivedBytes > CONFIG.limits.maxDownloadBytes
        ) {
          throw new Error("Download exceeded the maximum allowed size.");
        }

        controller.enqueue(chunk);
      },
    });

    await pipeline(
      response.body,
      transform,
      createWriteStream(temporaryPath, {
        flags: "wx",
        mode: 0o600,
      }),
    );

    if (receivedBytes === 0) {
      throw new Error("Downloaded file is empty.");
    }

    await rename(temporaryPath, destination);

    log(`Original downloaded and saved: ${filename}`, "green");

    return destination;
  } catch (error) {
    await rm(temporaryPath, {
      force: true,
    });

    throw error;
  }
}


// =============================================================================
// 07. LOGO LOADING
// =============================================================================

async function loadLogo(logoPath) {
  if (!(await fileExists(logoPath))) {
    log(
      `Logo not found at ${logoPath}. Using text-only branding.`,
      "yellow",
    );

    return null;
  }

  const extension = extname(logoPath).toLowerCase();

  if (![".png", ".jpg", ".jpeg"].includes(extension)) {
    throw new Error(
      "The MedOrbits logo must be PNG or JPEG.",
    );
  }

  const bytes = await readFile(logoPath);

  return {
    bytes,
    extension,
  };
}

async function embedLogo(pdf, logo) {
  if (!logo) {
    return null;
  }

  if (logo.extension === ".png") {
    return pdf.embedPng(logo.bytes);
  }

  return pdf.embedJpg(logo.bytes);
}


// =============================================================================
// 08. PDF BRANDING
// =============================================================================

function wrapText(text, font, size, maximumWidth) {
  const words = String(text)
    .replace(/\s+/g, " ")
    .trim()
    .split(" ");

  const lines = [];

  let currentLine = "";

  for (const word of words) {
    const candidate = currentLine
      ? `${currentLine} ${word}`
      : word;

    if (
      font.widthOfTextAtSize(candidate, size) >
      maximumWidth &&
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

  page.drawText(CONFIG.company.website, {
    x: width - margin - fonts.regular.widthOfTextAtSize(
      CONFIG.company.website,
      8,
    ),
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

  page.drawText(
    CONFIG.company.copyright,
    {
      x: margin,
      y: footerY + 14,
      size: 7,
      font: fonts.bold,
      color: CONFIG.pdf.brandColor,
    },
  );

  page.drawText(
    "Original third-party rights and notices remain applicable.",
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

  const brandText = CONFIG.company.slogan;

  const brandWidth = fonts.bold.widthOfTextAtSize(
    brandText,
    6.5,
  );

  page.drawText(brandText, {
    x: width - margin - brandWidth,
    y: footerY + 3,
    size: 6.5,
    font: fonts.bold,
    color: CONFIG.pdf.accentColor,
  });
}

function drawWatermark(page, fonts) {
  const { width, height } = page.getSize();

  const watermark = "MEDORBITS";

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

async function brandPdf(inputPath, outputPath, options) {
  const inputBytes = await readFile(inputPath);

  const pdf = await PDFDocument.load(inputBytes, {
    updateMetadata: true,
  });

  pdf.setCreator("MedOrbits Document Branding Engine");
  pdf.setProducer("MedOrbits");
  pdf.setModificationDate(new Date());

  const fonts = {
    regular: await pdf.embedFont(StandardFonts.Helvetica),
    bold: await pdf.embedFont(StandardFonts.HelveticaBold),
  };

  const logoImage = await embedLogo(
    pdf,
    options.logo,
  );

  const pages = pdf.getPages();

  if (pages.length === 0) {
    throw new Error("The input PDF has no pages.");
  }

  const totalPages = pages.length;

  for (let index = 0; index < totalPages; index += 1) {
    const page = pages[index];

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
        index + 1,
        totalPages,
      );
    }
  }

  const outputBytes = await pdf.save({
    useObjectStreams: true,
    addDefaultPage: false,
  });

  await ensureDirectory(dirname(outputPath));

  writeFileSync(outputPath, outputBytes, {
    flag: options.force ? "w" : "wx",
    mode: 0o644,
  });

  return {
    pages: totalPages,
    bytes: outputBytes.length,
  };
}


// =============================================================================
// 09. TEXT-TO-PDF GENERATION
// =============================================================================

async function createTextPdf(inputPath, outputPath, options) {
  const text = await readFile(inputPath, "utf8");

  if (text.length > CONFIG.limits.maxTextCharacters) {
    throw new Error("Text document exceeds the configured character limit.");
  }

  const pdf = await PDFDocument.create();

  pdf.setTitle(basename(inputPath, extname(inputPath)));
  pdf.setAuthor(CONFIG.company.name);
  pdf.setCreator("MedOrbits Document Branding Engine");
  pdf.setProducer("MedOrbits");

  const fonts = {
    regular: await pdf.embedFont(StandardFonts.Helvetica),
    bold: await pdf.embedFont(StandardFonts.HelveticaBold),
  };

  const logoImage = await embedLogo(
    pdf,
    options.logo,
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

    return page;
  }

  createPage();

  const paragraphs = text.replace(/\r\n/g, "\n").split("\n");

  for (const paragraph of paragraphs) {
    const lines = paragraph
      ? wrapText(
          paragraph,
          fonts.regular,
          fontSize,
          pageWidth - margin * 2,
        )
      : [""];

    for (const line of lines) {
      if (cursorY < contentBottom) {
        if (options.footer) {
          drawFooter(
            page,
            fonts,
            pdf.getPageCount(),
            pdf.getPageCount() + 1,
          );
        }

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
    flag: options.force ? "w" : "wx",
    mode: 0o644,
  });

  return {
    pages: pages.length,
    bytes: bytes.length,
  };
}


// =============================================================================
// 10. IMAGE-TO-PDF CONVERSION
// =============================================================================

async function createImagePdf(inputPath, outputPath, options) {
  const bytes = await readFile(inputPath);

  const pdf = await PDFDocument.create();

  pdf.setTitle(basename(inputPath, extname(inputPath)));
  pdf.setAuthor(CONFIG.company.name);
  pdf.setCreator("MedOrbits Document Branding Engine");

  const extension = extname(inputPath).toLowerCase();

  const image = extension === ".png"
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

  const fonts = {
    regular: await pdf.embedFont(StandardFonts.Helvetica),
    bold: await pdf.embedFont(StandardFonts.HelveticaBold),
  };

  if (options.watermark) {
    drawWatermark(page, fonts);
  }

  if (options.header) {
    const logo = await embedLogo(pdf, options.logo);

    drawHeader(page, fonts, logo);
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
    flag: options.force ? "w" : "wx",
    mode: 0o644,
  });

  return {
    pages: 1,
    bytes: outputBytes.length,
  };
}


// =============================================================================
// 11. LIBREOFFICE CONVERSION
// =============================================================================

function runCommand(command, args, options = {}) {
  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(command, args, {
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
      ...options,
    });

    let stdout = "";
    let stderr = "";

    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString();
    });

    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });

    child.once("error", (error) => {
      rejectPromise(error);
    });

    child.once("close", (code) => {
      if (code !== 0) {
        rejectPromise(
          new Error(
            `${command} exited with code ${code}.\n${stderr || stdout}`,
          ),
        );

        return;
      }

      resolvePromise({
        stdout,
        stderr,
      });
    });
  });
}

async function convertWithLibreOffice(inputPath, temporaryDirectory) {
  const profileDirectory = join(
    temporaryDirectory,
    "libreoffice-profile",
  );

  await ensureDirectory(profileDirectory);

  const command = process.env.LIBREOFFICE_BIN || "soffice";

  const profileUrl = pathToFileURL(
    profileDirectory,
  ).toString();

  await runCommand(command, [
    "--headless",
    "--nologo",
    "--nodefault",
    "--nolockcheck",
    "--norestore",
    `-env:UserInstallation=${profileUrl}`,
    "--convert-to",
    "pdf",
    "--outdir",
    temporaryDirectory,
    inputPath,
  ], {
    timeout: 120_000,
  });

  const convertedPath = join(
    temporaryDirectory,
    `${basename(inputPath, extname(inputPath))}.pdf`,
  );

  if (!(await fileExists(convertedPath))) {
    throw new Error(
      `LibreOffice did not create the expected PDF: ${convertedPath}`,
    );
  }

  return convertedPath;
}


// =============================================================================
// 12. DOCUMENT OUTPUT NAMING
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
// 13. DOCUMENT PROCESSING
// =============================================================================

async function processDocument(inputPath, outputPath, options) {
  const extension = extname(inputPath).toLowerCase();

  if (!CONFIG.supportedExtensions.has(extension)) {
    throw new Error(`Unsupported format: ${extension}`);
  }

  if (
    !options.force &&
    await fileExists(outputPath)
  ) {
    log(
      `Skipping existing output: ${outputPath}`,
      "yellow",
    );

    return {
      skipped: true,
    };
  }

  await ensureDirectory(dirname(outputPath));

  const temporaryDirectory = await mkdtemp(
    join(tmpdir(), "medorbits-pdf-"),
  );

  try {
    let sourcePdf = inputPath;
    let result;

    if (extension === ".pdf") {
      result = await brandPdf(
        inputPath,
        outputPath,
        options,
      );
    } else if (extension === ".txt") {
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
      sourcePdf = await convertWithLibreOffice(
        inputPath,
        temporaryDirectory,
      );

      result = await brandPdf(
        sourcePdf,
        outputPath,
        options,
      );
    } else {
      throw new Error(`No converter is available for ${extension}.`);
    }

    return {
      ...result,
      outputPath,
      skipped: false,
    };
  } finally {
    await rm(temporaryDirectory, {
      recursive: true,
      force: true,
    });
  }
}


// =============================================================================
// 14. INPUT DISCOVERY
// =============================================================================

async function discoverDocuments(directory, recursive, outputDirectory) {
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
        entry.name === "node_modules" ||
        entry.name === ".git" ||
        entry.name === ".venv" ||
        entry.name === "__pycache__"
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

    if (
      entry.name.endsWith(".medorbits.pdf")
    ) {
      continue;
    }

    results.push(fullPath);
  }

  return results;
}


// =============================================================================
// 15. MAIN EXECUTION
// =============================================================================

async function main() {
  let options;

  try {
    options = parseArguments(
      process.argv.slice(2),
    );
  } catch (error) {
    fail(error.message);
    process.exitCode = 1;
    return;
  }

  if (options.help) {
    printHelp();
    return;
  }

  log("Starting document branding engine.", "cyan");

  log(`Version: ${CONFIG.version}`);

  await ensureDirectory(options.input);
  await ensureDirectory(options.output);

  if (
    isInsideDirectory(options.input, options.output) ||
    isInsideDirectory(options.output, options.input)
  ) {
    throw new Error(
      "Input and output directories must be separate and must not contain one another.",
    );
  }

  if (options.url) {
    await downloadDocument(
      options.url,
      options.input,
    );
  }

  options.logo = await loadLogo(
    options.logo,
  );

  const documents = await discoverDocuments(
    options.input,
    options.recursive,
    options.output,
  );

  if (documents.length === 0) {
    log("No supported documents were found.", "yellow");
    return;
  }

  log(`Found ${documents.length} document(s).`, "cyan");

  let successful = 0;
  let skipped = 0;
  let failed = 0;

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

      if (result.skipped) {
        skipped += 1;
        continue;
      }

      successful += 1;

      log(
        `Created ${result.outputPath}`,
        "green",
      );

      log(
        `${result.pages} page(s), ${result.bytes} bytes`,
        "blue",
      );
    } catch (error) {
      failed += 1;

      fail(
        `${basename(inputPath)}: ${error.message}`,
      );
    }
  }

  log("----------------------------------------");

  log(`Successful: ${successful}`, "green");
  log(`Skipped:    ${skipped}`, "yellow");
  log(`Failed:     ${failed}`, failed ? "red" : "green");

  log(`Output: ${options.output}`, "cyan");

  if (failed > 0) {
    process.exitCode = 1;
  }
}


// =============================================================================
// 16. PROCESS ENTRY POINT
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
