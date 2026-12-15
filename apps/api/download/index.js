/**
 * MedOrbits Global -- Secure Document Download API
 * File: /apps/api/download/index.js
 * Version: 3.0.0
 *
 * Route: GET /api/download?id=<document-id>
 *
 * Requires trusted upstream authentication middleware to populate req.auth.
 * Requires a configured storage adapter:
 * globalThis.__MEDORBITS_STORAGE__.createSignedDownloadUrl()
 */

import * as HTTP from "../_lib/http.js";
import { query } from "../_lib/db.js";
import { AppError, errorHandler, sendSuccess } from "../_lib/errors.js";

const CONFIG = Object.freeze({
  SIGNED_URL_TTL_SECONDS: 300,
  MAX_FILE_NAME_LENGTH: 180,
  ALLOWED_STATUSES: ["ready", "available"],
});

function getPrincipal(req) {
  const auth = req.auth;

  if (!auth || typeof auth !== "object" || !auth.userId) {
    throw new AppError("Authentication required.", 401, "UNAUTHENTICATED");
  }

  return {
    userId: String(auth.userId),
    tenantId: auth.tenantId ? String(auth.tenantId) : null,
    roles: Array.isArray(auth.roles) ? auth.roles : [],
    permissions: Array.isArray(auth.permissions) ? auth.permissions : [],
  };
}

function authorizeDownload(principal, document) {
  const isAdmin = principal.roles.some((role) =>
    ["admin", "super_admin", "document_manager"].includes(role)
  );

  const hasPermission = principal.permissions.includes("documents:download");

  const isOwner = String(document.owner_id) === principal.userId;

  const sameTenant =
    !document.tenant_id ||
    (principal.tenantId &&
      String(document.tenant_id) === principal.tenantId);

  if (!sameTenant || (!isAdmin && !isOwner && !hasPermission)) {
    // Avoid revealing whether another user's document exists.
    throw new AppError("Document not found.", 404, "DOCUMENT_NOT_FOUND");
  }
}

function validateDocumentId(value) {
  if (
    typeof value !== "string" ||
    value.length > 80 ||
    !/^[a-zA-Z0-9_-]+$/.test(value)
  ) {
    throw new AppError("A valid document ID is required.", 400, "INVALID_DOCUMENT_ID");
  }

  return value;
}

function sanitizeFileName(value) {
  const name = String(value || "document")
    .replace(/[\/\\\r\n"]/g, "_")
    .replace(/[^\w.\- ()]/g, "_")
    .slice(0, CONFIG.MAX_FILE_NAME_LENGTH);

  return name || "document";
}

function getStorageAdapter() {
  const adapter = globalThis.__MEDORBITS_STORAGE__;

  if (!adapter || typeof adapter.createSignedDownloadUrl !== "function") {
    throw new AppError(
      "Document storage is not configured.",
      503,
      "STORAGE_UNAVAILABLE"
    );
  }

  return adapter;
}

export default async function downloadHandler(req, res) {
  try {
    HTTP.prepareRequest(req, res);

    if (!HTTP.requireMethod(req, res, ["GET"])) return;

    const principal = getPrincipal(req);
    const documentId = validateDocumentId(req.query?.id);

    const result = await query(
      `SELECT
         id,
         owner_id,
         tenant_id,
         storage_key,
         file_name,
         mime_type,
         status
       FROM documents
       WHERE id = $1
       LIMIT 1`,
      [documentId]
    );

    const document = result.rows?.[0];

    if (!document || !CONFIG.ALLOWED_STATUSES.includes(document.status)) {
      throw new AppError("Document not found.", 404, "DOCUMENT_NOT_FOUND");
    }

    authorizeDownload(principal, document);

    if (!document.storage_key || typeof document.storage_key !== "string") {
      throw new AppError(
        "Document storage reference is unavailable.",
        503,
        "DOCUMENT_STORAGE_REFERENCE_MISSING"
      );
    }

    const storage = getStorageAdapter();

    const signedUrl = await storage.createSignedDownloadUrl({
      key: document.storage_key,
      expiresIn: CONFIG.SIGNED_URL_TTL_SECONDS,
      responseContentDisposition:
        `attachment; filename="${sanitizeFileName(document.file_name)}"`,
      responseContentType: document.mime_type || "application/octet-stream",
    });

    if (
      typeof signedUrl !== "string" ||
      !/^https:\/\//i.test(signedUrl)
    ) {
      throw new AppError(
        "Unable to create a secure download link.",
        503,
        "SIGNED_URL_CREATION_FAILED"
      );
    }

    // Record the download-link issuance without storing the signed URL.
    await query(
      `INSERT INTO document_download_audit
         (document_id, user_id, tenant_id, action, created_at)
       VALUES ($1, $2, $3, $4, NOW())`,
      [document.id, principal.userId, principal.tenantId, "signed_url_issued"]
    );

    return sendSuccess(
      res,
      {
        documentId: String(document.id),
        fileName: sanitizeFileName(document.file_name),
        downloadUrl: signedUrl,
        expiresIn: CONFIG.SIGNED_URL_TTL_SECONDS,
      },
      "Secure download link generated.",
      200
    );
  } catch (error) {
    return errorHandler(error, req, res);
  }
}
