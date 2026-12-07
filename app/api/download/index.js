
/**
 * MedOrbits -- Secure Download API
 * File: /app/api/download/index.js
 *
 * Runtime: Node.js >= 22
 */

import { Router } from "express";
import path from "node:path";
import fs from "node:fs/promises";
import { query } from "../__lib/db.js";

const router = Router();

const STORAGE_ROOT = path.resolve(
  process.env.PRIVATE_STORAGE_PATH || "./storage/private"
);

const MIME_TYPES = {
  ".pdf": "application/pdf",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

function isAuthenticated(req, res, next) {
  if (!req.user?.id) {
    return res.status(401).json({
      error: "Authentication required.",
    });
  }

  next();
}

function safeStoragePath(storageKey) {
  if (
    typeof storageKey !== "string" ||
    !storageKey ||
    path.isAbsolute(storageKey) ||
    storageKey.includes("\0")
  ) {
    return null;
  }

  const resolved = path.resolve(STORAGE_ROOT, storageKey);
  const relative = path.relative(STORAGE_ROOT, resolved);

  if (
    relative.startsWith("..") ||
    path.isAbsolute(relative)
  ) {
    return null;
  }

  return resolved;
}

/**
 * GET /:documentId
 *
 * Downloads a document only when the authenticated user
 * owns the associated application.
 */
router.get("/:documentId", isAuthenticated, async (req, res) => {
  try {
    const { documentId } = req.params;

    if (!/^[0-9a-f-]{36}$/i.test(documentId)) {
      return res.status(400).json({
        error: "Invalid document ID.",
      });
    }

    const result = await query(
      `SELECT
         d.id,
         d.storage_key,
         d.original_filename,
         a.user_id
       FROM application_documents d
       INNER JOIN applications a
         ON a.id = d.application_id
       WHERE d.id = $1
       LIMIT 1`,
      [documentId]
    );

    const document = result.rows?.[0];

    if (!document || document.user_id !== req.user.id) {
      return res.status(404).json({
        error: "Document not found.",
      });
    }

    const filePath = safeStoragePath(document.storage_key);

    if (!filePath) {
      return res.status(400).json({
        error: "Invalid document storage path.",
      });
    }

    const fileStat = await fs.lstat(filePath);

    if (!fileStat.isFile() || fileStat.isSymbolicLink()) {
      return res.status(404).json({
        error: "File not found.",
      });
    }

    const extension = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[extension];

    if (!contentType) {
      return res.status(415).json({
        error: "File type is not supported.",
      });
    }

    const filename = path.basename(
      document.original_filename || "document"
    ).replace(/["\\\r\n]/g, "_");

    res.setHeader("Content-Type", contentType);
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${filename}"`
    );
    res.setHeader("Content-Length", fileStat.size);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, no-store");

    return res.sendFile(filePath, (error) => {
      if (error && !res.headersSent) {
        res.status(500).json({
          error: "Unable to download document.",
        });
      }
    });
  } catch (error) {
    if (error.code === "ENOENT") {
      return res.status(404).json({
        error: "File not found.",
      });
    }

    console.error("[Download API] Download failed:", error.message);

    if (!res.headersSent) {
      return res.status(500).json({
        error: "Unable to process download request.",
      });
    }
  }
});

export default router;
