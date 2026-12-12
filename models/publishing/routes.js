import express from "express";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";

import PublishingContent from "../../models/publishing/content.js";
import PublishingAudit from "../../models/publishing/audit.js";

const router = express.Router();

const MAX_PAGE_SIZE = 50;
const MAX_REVISIONS = 50;
const ALLOWED_ROLES = new Set(["admin", "editor"]);

function getJwtSecret() {
  return process.env.PUBLISHING_JWT_SECRET || process.env.JWT_SECRET;
}

function getActorId(payload) {
  const value = payload?.sub ?? payload?.id ?? payload?._id ?? payload?.user?.id;

  return typeof value === "string" && value.trim()
    ? value.trim()
    : null;
}

function getRole(payload) {
  const role = payload?.role ?? payload?.user?.role;

  return typeof role === "string" ? role.toLowerCase().trim() : "";
}

function authenticate(req, res, next) {
  const secret = getJwtSecret();

  if (!secret) {
    return res.status(503).json({
      success: false,
      message: "Publishing authentication is not configured."
    });
  }

  const authorization = req.headers.authorization || "";
  const [scheme, token] = authorization.split(" ");

  if (scheme?.toLowerCase() !== "bearer" || !token) {
    return res.status(401).json({
      success: false,
      message: "Authentication is required."
    });
  }

  try {
    const payload = jwt.verify(token, secret, {
      algorithms: ["HS256"]
    });

    const actorId = getActorId(payload);
    const role = getRole(payload);

    if (!actorId || !ALLOWED_ROLES.has(role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have publishing permissions."
      });
    }

    req.publishingUser = { id: actorId, role };
    return next();
  } catch {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired authentication token."
    });
  }
}

function requireDatabase(req, res, next) {
  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({
      success: false,
      message: "Publishing database is unavailable."
    });
  }

  return next();
}

function normalizeText(value, maxLength) {
  if (typeof value !== "string") return null;
  return value.trim().slice(0, maxLength);
}

function makeSlug(value) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 190);
}

function normalizeTags(value) {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) return null;

  const tags = value
    .filter((tag) => typeof tag === "string")
    .map((tag) => tag.trim().slice(0, 40))
    .filter(Boolean);

  return [...new Set(tags)].slice(0, 20);
}

function pagination(query) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const requestedLimit = Number.parseInt(query.limit, 10) || 10;
  const limit = Math.min(MAX_PAGE_SIZE, Math.max(1, requestedLimit));

  return {
    page,
    limit,
    skip: (page - 1) * limit
  };
}

function canEdit(document, user) {
  return user.role === "admin" || document.authorId === user.id;
}

function setNoStore(res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Pragma", "no-cache");
}

async function writeAudit(req, content, action, previousStatus) {
  await PublishingAudit.create({
    contentId: content._id,
    actorId: req.publishingUser.id,
    action,
    previousStatus: previousStatus ?? null,
    newStatus: content.status,
    requestId: req.id || req.headers["x-request-id"] || null
  });
}

function handleDatabaseError(error, res) {
  if (error?.code === 11000) {
    return res.status(409).json({
      success: false,
      message: "That slug is already in use. Choose another title or slug."
    });
  }

  if (error?.name === "VersionError") {
    return res.status(409).json({
      success: false,
      message: "This content was changed by another editor. Reload and try again."
    });
  }

  if (error?.name === "ValidationError" || error?.name === "CastError") {
    return res.status(400).json({
      success: false,
      message: "The submitted content is invalid."
    });
  }

  return res.status(500).json({
    success: false,
    message: "The publishing operation could not be completed."
  });
}

/*
 * PUBLIC CONTENT
 * Only published content is exposed.
 */

router.get("/public", requireDatabase, async (req, res) => {
  try {
    const { page, limit, skip } = pagination(req.query);
    const filter = { status: "published" };

    if (typeof req.query.category === "string") {
      filter.category = req.query.category.trim().slice(0, 80);
    }

    const [items, total] = await Promise.all([
      PublishingContent.find(filter)
        .select(
          "title slug summary category tags seoTitle seoDescription publishedAt createdAt updatedAt"
        )
        .sort({ publishedAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      PublishingContent.countDocuments(filter)
    ]);

    res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=120");

    return res.json({
      success: true,
      data: items,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    return handleDatabaseError(error, res);
  }
});

router.get("/public/:slug", requireDatabase, async (req, res) => {
  try {
    const slug = makeSlug(req.params.slug);

    const item = await PublishingContent.findOne({
      slug,
      status: "published"
    })
      .select(
        "title slug summary bodyMarkdown category tags seoTitle seoDescription publishedAt createdAt updatedAt"
      )
      .lean();

    if (!item) {
      return res.status(404).json({
        success: false,
        message: "Published content not found."
      });
    }

    res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=120");

    return res.json({
      success: true,
      data: item
    });
  } catch (error) {
    return handleDatabaseError(error, res);
  }
});

/*
 * ADMINISTRATIVE CONTENT
 * All routes below require a valid admin/editor JWT.
 */

router.use("/admin", authenticate, requireDatabase);

router.get("/admin", async (req, res) => {
  setNoStore(res);

  try {
    const { page, limit, skip } = pagination(req.query);
    const filter = {};

    if (["draft", "published", "archived"].includes(req.query.status)) {
      filter.status = req.query.status;
    }

    if (req.publishingUser.role !== "admin") {
      filter.authorId = req.publishingUser.id;
    }

    const [items, total] = await Promise.all([
      PublishingContent.find(filter)
        .select("-revisions")
        .sort({ updatedAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      PublishingContent.countDocuments(filter)
    ]);

    return res.json({
      success: true,
      data: items,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    return handleDatabaseError(error, res);
  }
});

router.get("/admin/:id", async (req, res) => {
  setNoStore(res);

  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid content ID."
      });
    }

    const item = await PublishingContent.findById(req.params.id);

    if (!item) {
      return res.status(404).json({
        success: false,
        message: "Content not found."
      });
    }

    if (!canEdit(item, req.publishingUser)) {
      return res.status(403).json({
        success: false,
        message: "You cannot access this content."
      });
    }

    return res.json({
      success: true,
      data: item
    });
  } catch (error) {
    return handleDatabaseError(error, res);
  }
});

router.post("/admin", async (req, res) => {
  setNoStore(res);

  try {
    const title = normalizeText(req.body?.title, 180);
    const bodyMarkdown = normalizeText(req.body?.bodyMarkdown, 500000);

    if (!title || !bodyMarkdown) {
      return res.status(400).json({
        success: false,
        message: "Title and bodyMarkdown are required."
      });
    }

    const requestedSlug = normalizeText(req.body?.slug, 200);
    const slug = makeSlug(requestedSlug || title);

    if (!slug) {
      return res.status(400).json({
        success: false,
        message: "A valid content slug could not be generated."
      });
    }

    const tags = normalizeTags(req.body?.tags);

    if (tags === null) {
      return res.status(400).json({
        success: false,
        message: "Tags must be an array of strings."
      });
    }

    const item = await PublishingContent.create({
      title,
      slug,
      bodyMarkdown,
      summary: normalizeText(req.body?.summary ?? "", 500) ?? "",
      category: normalizeText(req.body?.category ?? "General", 80) || "General",
      tags: tags ?? [],
      seoTitle: normalizeText(req.body?.seoTitle ?? "", 180) ?? "",
      seoDescription: normalizeText(req.body?.seoDescription ?? "", 320) ?? "",
      status: "draft",
      authorId: req.publishingUser.id,
      lastEditedBy: req.publishingUser.id
    });

    await writeAudit(req, item, "created", null);

    return res.status(201).json({
      success: true,
      message: "Draft created successfully.",
      data: item
    });
  } catch (error) {
    return handleDatabaseError(error, res);
  }
});

router.patch("/admin/:id", async (req, res) => {
  setNoStore(res);

  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid content ID."
      });
    }

    const item = await PublishingContent.findById(req.params.id);

    if (!item) {
      return res.status(404).json({
        success: false,
        message: "Content not found."
      });
    }

    if (!canEdit(item, req.publishingUser)) {
      return res.status(403).json({
        success: false,
        message: "You cannot edit this content."
      });
    }

    const body = req.body || {};
    const previousStatus = item.status;

    const allowedFields = [
      "title",
      "slug",
      "summary",
      "bodyMarkdown",
      "category",
      "seoTitle",
      "seoDescription"
    ];

    const hasAllowedField = allowedFields.some((field) =>
      Object.hasOwn(body, field)
    ) || Object.hasOwn(body, "tags");

    if (!hasAllowedField) {
      return res.status(400).json({
        success: false,
        message: "No editable fields were supplied."
      });
    }

    if (item.revisions.length >= MAX_REVISIONS) {
      item.revisions.shift();
    }

    item.revisions.push({
      title: item.title,
      summary: item.summary,
      bodyMarkdown: item.bodyMarkdown,
      editedBy: req.publishingUser.id,
      editedAt: new Date()
    });

    if (Object.hasOwn(body, "title")) {
      const value = normalizeText(body.title, 180);
      if (!value) {
        return res.status(400).json({
          success: false,
          message: "Title cannot be empty."
        });
      }
      item.title = value;
    }

    if (Object.hasOwn(body, "slug")) {
      const value = normalizeText(body.slug, 200);
      const slug = makeSlug(value || "");

      if (!slug) {
        return res.status(400).json({
          success: false,
          message: "Slug cannot be empty."
        });
      }

      item.slug = slug;
    }

    if (Object.hasOwn(body, "summary")) {
      item.summary = normalizeText(body.summary, 500) ?? "";
    }

    if (Object.hasOwn(body, "bodyMarkdown")) {
      const value = normalizeText(body.bodyMarkdown, 500000);
      if (!value) {
        return res.status(400).json({
          success: false,
          message: "Content body cannot be empty."
        });
      }
      item.bodyMarkdown = value;
    }

    if (Object.hasOwn(body, "category")) {
      item.category = normalizeText(body.category, 80) || "General";
    }

    if (Object.hasOwn(body, "seoTitle")) {
      item.seoTitle = normalizeText(body.seoTitle, 180) ?? "";
    }

    if (Object.hasOwn(body, "seoDescription")) {
      item.seoDescription = normalizeText(body.seoDescription, 320) ?? "";
    }

    if (Object.hasOwn(body, "tags")) {
      const tags = normalizeTags(body.tags);

      if (tags === null) {
        return res.status(400).json({
          success: false,
          message: "Tags must be an array of strings."
        });
      }

      item.tags = tags;
    }

    item.lastEditedBy = req.publishingUser.id;

    await item.save();
    await writeAudit(req, item, "updated", previousStatus);

    return res.json({
      success: true,
      message: "Content updated successfully.",
      data: item
    });
  } catch (error) {
    return handleDatabaseError(error, res);
  }
});

router.post("/admin/:id/publish", async (req, res) => {
  setNoStore(res);

  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid content ID."
      });
    }

    const item = await PublishingContent.findById(req.params.id);

    if (!item) {
      return res.status(404).json({
        success: false,
        message: "Content not found."
      });
    }

    if (!canEdit(item, req.publishingUser)) {
      return res.status(403).json({
        success: false,
        message: "You cannot publish this content."
      });
    }

    if (!item.title || !item.slug || !item.bodyMarkdown) {
      return res.status(400).json({
        success: false,
        message: "Complete the title, slug and body before publishing."
      });
    }

    const previousStatus = item.status;

    item.status = "published";
    item.publishedAt = new Date();
    item.lastEditedBy = req.publishingUser.id;

    await item.save();
    await writeAudit(req, item, "published", previousStatus);

    return res.json({
      success: true,
      message: "Content published successfully.",
      data: item
    });
  } catch (error) {
    return handleDatabaseError(error, res);
  }
});

router.post("/admin/:id/unpublish", async (req, res) => {
  setNoStore(res);

  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid content ID."
      });
    }

    const item = await PublishingContent.findById(req.params.id);

    if (!item) {
      return res.status(404).json({
        success: false,
        message: "Content not found."
      });
    }

    if (!canEdit(item, req.publishingUser)) {
      return res.status(403).json({
        success: false,
        message: "You cannot unpublish this content."
      });
    }

    const previousStatus = item.status;

    item.status = "draft";
    item.publishedAt = null;
    item.lastEditedBy = req.publishingUser.id;

    await item.save();
    await writeAudit(req, item, "unpublished", previousStatus);

    return res.json({
      success: true,
      message: "Content returned to draft.",
      data: item
    });
  } catch (error) {
    return handleDatabaseError(error, res);
  }
});

router.post("/admin/:id/archive", async (req, res) => {
  setNoStore(res);

  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid content ID."
      });
    }

    const item = await PublishingContent.findById(req.params.id);

    if (!item) {
      return res.status(404).json({
        success: false,
        message: "Content not found."
      });
    }

    if (!canEdit(item, req.publishingUser)) {
      return res.status(403).json({
        success: false,
        message: "You cannot archive this content."
      });
    }

    const previousStatus = item.status;

    item.status = "archived";
    item.publishedAt = null;
    item.lastEditedBy = req.publishingUser.id;

    await item.save();
    await writeAudit(req, item, "archived", previousStatus);

    return res.json({
      success: true,
      message: "Content archived successfully.",
      data: item
    });
  } catch (error) {
    return handleDatabaseError(error, res);
  }
});

export default router;
