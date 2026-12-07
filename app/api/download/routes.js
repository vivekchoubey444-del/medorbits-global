
/**
 * MedOrbits -- Secure Download API
 * File: app/api/download/routes.js
 *
 * Next.js App Router:
 * Recommended filename: route.js
 *
 * Runtime: Node.js >= 22
 *
 * Environment:
 *   DOWNLOAD_ROOT
 *   DOWNLOAD_ALLOWLIST
 *   ALLOWED_ORIGINS
 *
 * Endpoint:
 *   GET /api/download?file=admission-guide.pdf
 */

import { NextResponse } from "next/server";
import path from "node:path";
import fs from "node:fs/promises";
import { constants } from "node:fs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_FILE_SIZE = 25 * 1024 * 1024;

const MIME_TYPES = new Map([
  [".pdf", "application/pdf"],
  [".png", "image/png"],
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
  [".webp", "image/webp"],
  [".csv", "text/csv; charset=utf-8"],
  [".txt", "text/plain; charset=utf-8"],
  [".json", "application/json"],
  [
    ".docx",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ],
  [
    ".xlsx",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ],
]);

function jsonError(message, status) {
  return NextResponse.json(
    {
      success: false,
      error: message,
    },
    {
      status,
      headers: {
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    },
  );
}

function getAllowedOrigins() {
  return (process.env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
}

function isOriginAllowed(request) {
  const origin = request.headers.get("origin");

  if (!origin) return true;

  const allowedOrigins = getAllowedOrigins();

  return (
    allowedOrigins.length === 0 ||
    allowedOrigins.includes(origin)
  );
}

function isSafeFilename(filename) {
  return (
    typeof filename === "string" &&
    filename.length > 0 &&
    filename.length <= 180 &&
    filename === path.basename(filename) &&
    !filename.includes("..") &&
    !filename.includes("/") &&
    !filename.includes("\\") &&
    !filename.includes("\0") &&
    /^[A-Za-z0-9][A-Za-z0-9._ -]*$/.test(filename)
  );
}

function getAllowlist() {
  return new Set(
    (process.env.DOWNLOAD_ALLOWLIST || "")
      .split(",")
      .map((filename) => filename.trim())
      .filter(Boolean),
  );
}

function getDownloadRoot() {
  return path.resolve(
    process.env.DOWNLOAD_ROOT ||
      path.join(process.cwd(), "private-downloads"),
  );
}

async function readSecureFile(filename) {
  const configuredRoot = getDownloadRoot();
  const root = await fs.realpath(configuredRoot);

  const candidate = path.resolve(root, filename);

  if (path.dirname(candidate) !== root) {
    throw Object.assign(new Error("Invalid file path"), {
      code: "INVALID_PATH",
    });
  }

  const resolvedFile = await fs.realpath(candidate);

  if (path.dirname(resolvedFile) !== root) {
    throw Object.assign(new Error("Invalid file path"), {
      code: "INVALID_PATH",
    });
  }

  // Reject symbolic links at the final file component.
  const handle = await fs.open(
    resolvedFile,
    constants.O_RDONLY | constants.O_NOFOLLOW,
  );

  try {
    const fileStats = await handle.stat();

    if (!fileStats.isFile()) {
      throw Object.assign(new Error("Not a regular file"), {
        code: "INVALID_FILE",
      });
    }

    if (fileStats.size > MAX_FILE_SIZE) {
      throw Object.assign(new Error("File too large"), {
        code: "FILE_TOO_LARGE",
      });
    }

    const data = await handle.readFile();

    return {
      data,
      size: fileStats.size,
    };
  } finally {
    await handle.close();
  }
}

export async function GET(request) {
  if (!isOriginAllowed(request)) {
    return jsonError("Origin not allowed.", 403);
  }

  const url = new URL(request.url);
  const filename = url.searchParams.get("file");

  if (!isSafeFilename(filename)) {
    return jsonError("A valid filename is required.", 400);
  }

  const allowlist = getAllowlist();

  if (
    allowlist.size > 0 &&
    !allowlist.has(filename)
  ) {
    return jsonError("File not found.", 404);
  }

  const extension = path.extname(filename).toLowerCase();
  const contentType = MIME_TYPES.get(extension);

  if (!contentType) {
    return jsonError("File type is not permitted.", 415);
  }

  try {
    const { data, size } = await readSecureFile(filename);

    return new NextResponse(data, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Length": String(size),
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
      },
    });
  } catch (error) {
    if (
      error.code === "ENOENT" ||
      error.code === "ENOTDIR" ||
      error.code === "ELOOP" ||
      error.code === "INVALID_PATH" ||
      error.code === "INVALID_FILE"
    ) {
      return jsonError("File not found.", 404);
    }

    if (error.code === "FILE_TOO_LARGE") {
      return jsonError(
        "File exceeds the 25 MB download limit.",
        413,
      );
    }

    console.error(
      "[MedOrbits Download API]",
      error.message,
    );

    return jsonError("Unable to process download.", 500);
  }
}

export async function POST() {
  return jsonError("Method not allowed.", 405);
}

export async function PUT() {
  return jsonError("Method not allowed.", 405);
}

export async function PATCH() {
  return jsonError("Method not allowed.", 405);
}

export async function DELETE() {
  return jsonError("Method not allowed.", 405);
}
