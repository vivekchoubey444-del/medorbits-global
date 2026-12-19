'use strict';

/**
 * =============================================================================
 * MEDORBITS -- SUPPORT CONTROLLER
 * =============================================================================
 *
 * File: src/controllers/support.controller.js
 * Version: 1.0.0
 *
 * Responsibilities:
 *   - Create support tickets.
 *   - Retrieve authenticated user's support tickets.
 *   - Retrieve individual support tickets.
 *   - Submit ticket replies.
 *   - Update ticket status through administrative workflows.
 *   - Support pagination and filtering.
 *
 * Security:
 *   - Authentication required for user operations.
 *   - Users can access only their own tickets.
 *   - Administrative permissions enforced by route middleware.
 *   - Ownership identifiers are never accepted from request bodies.
 *   - Internal notes are never exposed to ordinary users.
 *   - Ticket content is treated as untrusted input.
 *   - No direct database access in the controller.
 *
 * Repository contract:
 *   createTicket(data)
 *   findMany(options)
 *   findById(ticketId)
 *   findByIdForUser(ticketId, userId)
 *   createReply(data)
 *   findReplies(ticketId, options)
 *   updateStatus(ticketId, data)
 *
 * IMPORTANT:
 *   Repository method names are integration contracts. Adapt them to the
 *   actual MedOrbits repository implementation.
 * =============================================================================
 */

const HTTP_STATUS = Object.freeze({
  OK: 200,
  CREATED: 201,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  INTERNAL_SERVER_ERROR: 500,
});

const TICKET_STATUS = Object.freeze({
  OPEN: 'open',
  IN_PROGRESS: 'in_progress',
  WAITING_FOR_USER: 'waiting_for_user',
  RESOLVED: 'resolved',
  CLOSED: 'closed',
});

const TICKET_PRIORITY = Object.freeze({
  LOW: 'low',
  NORMAL: 'normal',
  HIGH: 'high',
  URGENT: 'urgent',
});

const TICKET_CATEGORIES = Object.freeze([
  'admission',
  'application',
  'counselling',
  'payment',
  'document',
  'account',
  'technical',
  'course',
  'scholarship',
  'job',
  'internship',
  'other',
]);

const TICKET_STATUSES = Object.freeze(
  Object.values(TICKET_STATUS)
);

const TICKET_PRIORITIES = Object.freeze(
  Object.values(TICKET_PRIORITY)
);

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 15;
const MAX_LIMIT = 100;

const MAX_SUBJECT_LENGTH = 150;
const MAX_MESSAGE_LENGTH = 5000;
const MAX_REPLY_LENGTH = 5000;
const MAX_ID_LENGTH = 128;
const MAX_ATTACHMENT_COUNT = 5;

const SENSITIVE_KEYS = new Set([
  'password',
  'passwordhash',
  'token',
  'accesstoken',
  'refreshtoken',
  'secret',
  'clientsecret',
  'apikey',
  'authorization',
  'cookie',
  'sessiontoken',
  'otp',
  'privatekey',
]);

/**
 * Send a consistent API response.
 *
 * @param {object} res
 * @param {number} status
 * @param {string} code
 * @param {string} message
 * @param {object} [data]
 * @returns {object}
 */
function sendResponse(res, status, code, message, data) {
  const response = {
    success: status >= 200 && status < 300,
    code,
    message,
  };

  if (data !== undefined) {
    response.data = data;
  }

  return res.status(status).json(response);
}

/**
 * Normalize an identifier.
 *
 * @param {unknown} value
 * @returns {string|null}
 */
function normalizeIdentifier(value) {
  if (typeof value !== 'string') {
    return null;
  }

  const identifier = value.trim();

  if (
    !identifier ||
    identifier.length > MAX_ID_LENGTH ||
    /[\u0000-\u001f\u007f]/.test(identifier)
  ) {
    return null;
  }

  return identifier;
}

/**
 * Normalize text input.
 *
 * @param {unknown} value
 * @param {number} minimum
 * @param {number} maximum
 * @returns {string|null}
 */
function normalizeText(value, minimum, maximum) {
  if (typeof value !== 'string') {
    return null;
  }

  const normalized = value.trim();

  if (
    normalized.length < minimum ||
    normalized.length > maximum ||
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(normalized)
  ) {
    return null;
  }

  return normalized;
}

/**
 * Parse a positive integer.
 *
 * @param {unknown} value
 * @param {number} fallback
 * @param {number} maximum
 * @returns {number|null}
 */
function parsePositiveInteger(
  value,
  fallback,
  maximum = Number.MAX_SAFE_INTEGER
) {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }

  const parsed = Number(value);

  if (
    !Number.isSafeInteger(parsed) ||
    parsed < 1 ||
    parsed > maximum
  ) {
    return null;
  }

  return parsed;
}

/**
 * Resolve authenticated user identity.
 *
 * @param {object} req
 * @returns {string|null}
 */
function getAuthenticatedUserId(req) {
  return normalizeIdentifier(
    req.user?.id ??
    req.user?._id ??
    req.user?.userId
  );
}

/**
 * Validate ticket category.
 *
 * @param {unknown} value
 * @returns {string|null}
 */
function normalizeCategory(value) {
  if (typeof value !== 'string') {
    return null;
  }

  const category = value.trim().toLowerCase();

  return TICKET_CATEGORIES.includes(category)
    ? category
    : null;
}

/**
 * Validate ticket priority.
 *
 * Public users cannot assign priority.
 *
 * @param {unknown} value
 * @returns {string|null}
 */
function normalizePriority(value) {
  if (typeof value !== 'string') {
    return null;
  }

  const priority = value.trim().toLowerCase();

  return TICKET_PRIORITIES.includes(priority)
    ? priority
    : null;
}

/**
 * Validate ticket status.
 *
 * @param {unknown} value
 * @returns {string|null}
 */
function normalizeStatus(value) {
  if (typeof value !== 'string') {
    return null;
  }

  const status = value.trim().toLowerCase();

  return TICKET_STATUSES.includes(status)
    ? status
    : null;
}

/**
 * Recursively redact sensitive fields.
 *
 * @param {unknown} value
 * @param {number} depth
 * @returns {unknown}
 */
function redactSensitiveData(value, depth = 0) {
  if (depth > 10) {
    return '[MAX_DEPTH_EXCEEDED]';
  }

  if (Array.isArray(value)) {
    return value.map((item) =>
      redactSensitiveData(item, depth + 1)
    );
  }

  if (!value || typeof value !== 'object') {
    return value;
  }

  const result = {};

  for (const [key, item] of Object.entries(value)) {
    const normalizedKey = key
      .replace(/[^a-z0-9]/gi, '')
      .toLowerCase();

    if (SENSITIVE_KEYS.has(normalizedKey)) {
      result[key] = '[REDACTED]';
      continue;
    }

    result[key] = redactSensitiveData(
      item,
      depth + 1
    );
  }

  return result;
}

/**
 * Serialize a support ticket.
 *
 * Internal fields are excluded from ordinary user responses.
 *
 * @param {object} ticket
 * @param {boolean} includeInternal
 * @returns {object|null}
 */
function serializeTicket(ticket, includeInternal = false) {
  if (
    !ticket ||
    typeof ticket !== 'object' ||
    Array.isArray(ticket)
  ) {
    return null;
  }

  const output = {
    id: ticket.id ?? ticket._id ?? null,
    ticket_number: ticket.ticket_number ?? null,
    subject: ticket.subject ?? null,
    category: ticket.category ?? null,
    status: ticket.status ?? null,
    priority: ticket.priority ?? null,
    created_at: ticket.created_at ?? null,
    updated_at: ticket.updated_at ?? null,
    resolved_at: ticket.resolved_at ?? null,
    closed_at: ticket.closed_at ?? null,
  };

  if (includeInternal) {
    output.assigned_to = ticket.assigned_to ?? null;
    output.internal_notes = ticket.internal_notes ?? [];
  }

  return redactSensitiveData(output);
}

/**
 * Serialize a ticket reply.
 *
 * Internal replies are excluded unless explicitly requested by an
 * authorized administrator.
 *
 * @param {object} reply
 * @param {boolean} includeInternal
 * @returns {object|null}
 */
function serializeReply(reply, includeInternal = false) {
  if (
    !reply ||
    typeof reply !== 'object' ||
    Array.isArray(reply)
  ) {
    return null;
  }

  if (
    reply.is_internal === true &&
    includeInternal !== true
  ) {
    return null;
  }

  return redactSensitiveData({
    id: reply.id ?? reply._id ?? null,
    ticket_id: reply.ticket_id ?? null,
    message: reply.message ?? null,
    author: reply.author
      ? {
          id: reply.author.id ?? reply.author._id ?? null,
          display_name: reply.author.display_name ?? null,
          role: reply.author.role ?? null,
        }
      : null,
    is_internal: includeInternal
      ? reply.is_internal === true
      : undefined,
    created_at: reply.created_at ?? null,
  });
}

/**
 * Validate ticket creation payload.
 *
 * @param {object} body
 * @returns {{data: object|null, error: string|null}}
 */
function validateTicketPayload(body = {}) {
  if (
    !body ||
    typeof body !== 'object' ||
    Array.isArray(body)
  ) {
    return {
      data: null,
      error: 'Invalid support ticket payload.',
    };
  }

  const subject = normalizeText(
    body.subject,
    5,
    MAX_SUBJECT_LENGTH
  );

  if (!subject) {
    return {
      data: null,
      error: 'Subject must contain 5 to 150 characters.',
    };
  }

  const message = normalizeText(
    body.message,
    10,
    MAX_MESSAGE_LENGTH
  );

  if (!message) {
    return {
      data: null,
      error: 'Message must contain 10 to 5000 characters.',
    };
  }

  const category = normalizeCategory(
    body.category
  );

  if (!category) {
    return {
      data: null,
      error: 'Invalid support category.',
    };
  }

  const attachmentIds = body.attachment_ids ?? [];

  if (
    !Array.isArray(attachmentIds) ||
    attachmentIds.length > MAX_ATTACHMENT_COUNT
  ) {
    return {
      data: null,
      error: `A maximum of ${MAX_ATTACHMENT_COUNT} attachments is allowed.`,
    };
  }

  const normalizedAttachmentIds = [];

  for (const attachmentId of attachmentIds) {
    const normalized = normalizeIdentifier(
      attachmentId
    );

    if (
      !normalized ||
      normalizedAttachmentIds.includes(normalized)
    ) {
      return {
        data: null,
        error: 'Invalid or duplicate attachment identifier.',
      };
    }

    normalizedAttachmentIds.push(normalized);
  }

  return {
    data: {
      subject,
      message,
      category,
      attachment_ids: normalizedAttachmentIds,
    },
    error: null,
  };
}

/**
 * Validate ticket reply payload.
 *
 * @param {object} body
 * @returns {{data: object|null, error: string|null}}
 */
function validateReplyPayload(body = {}) {
  if (
    !body ||
    typeof body !== 'object' ||
    Array.isArray(body)
  ) {
    return {
      data: null,
      error: 'Invalid reply payload.',
    };
  }

  const message = normalizeText(
    body.message,
    1,
    MAX_REPLY_LENGTH
  );

  if (!message) {
    return {
      data: null,
      error: 'Reply must contain between 1 and 5000 characters.',
    };
  }

  return {
    data: { message },
    error: null,
  };
}

/**
 * Create support controller.
 *
 * Required repository methods:
 *
 * createTicket(data)
 * findMany(options)
 * findById(ticketId)
 * findByIdForUser(ticketId, userId)
 * createReply(data)
 * findReplies(ticketId, options)
 * updateStatus(ticketId, data)
 *
 * @param {object} dependencies
 * @param {object} dependencies.supportRepository
 * @param {object} [dependencies.logger]
 * @returns {object}
 */
function createSupportController({
  supportRepository,
  logger = console,
} = {}) {
  const requiredMethods = [
    'createTicket',
    'findMany',
    'findById',
    'findByIdForUser',
    'createReply',
    'findReplies',
    'updateStatus',
  ];

  if (
    !supportRepository ||
    requiredMethods.some(
      (method) =>
        typeof supportRepository[method] !== 'function'
    )
  ) {
    throw new TypeError(
      'Support repository does not implement the required methods.'
    );
  }

  /**
   * POST /api/support/tickets
   *
   * Create a support ticket for the authenticated user.
   */
  async function createTicket(req, res, next) {
    try {
      const userId = getAuthenticatedUserId(req);

      if (!userId) {
        return sendResponse(
          res,
          HTTP_STATUS.UNAUTHORIZED,
          'AUTHENTICATION_REQUIRED',
          'Authentication is required.'
        );
      }

      const { data, error } = validateTicketPayload(
        req.body
      );

      if (error) {
        return sendResponse(
          res,
          HTTP_STATUS.BAD_REQUEST,
          'INVALID_TICKET',
          error
        );
      }

      const ticket = await supportRepository.createTicket({
        user_id: userId,
        subject: data.subject,
        message: data.message,
        category: data.category,
        attachment_ids: data.attachment_ids,
        status: TICKET_STATUS.OPEN,
        priority: TICKET_PRIORITY.NORMAL,
      });

      if (!ticket) {
        throw new Error(
          'Support repository returned no ticket.'
        );
      }

      logger.info?.('[Support] Ticket created.', {
        ticketId: ticket.id ?? ticket._id,
        requestId: req.id,
      });

      return sendResponse(
        res,
        HTTP_STATUS.CREATED,
        'SUPPORT_TICKET_CREATED',
        'Support ticket created successfully.',
        {
          ticket: serializeTicket(ticket),
        }
      );
    } catch (error) {
      logger.error?.('[Support] Ticket creation failed.', {
        requestId: req.id,
        errorName: error?.name ?? 'UnknownError',
      });

      return next(error);
    }
  }

  /**
   * GET /api/support/tickets
   *
   * Retrieve authenticated user's support tickets.
   */
  async function listMyTickets(req, res, next) {
    try {
      const userId = getAuthenticatedUserId(req);

      if (!userId) {
        return sendResponse(
          res,
          HTTP_STATUS.UNAUTHORIZED,
          'AUTHENTICATION_REQUIRED',
          'Authentication is required.'
        );
      }

      const page = parsePositiveInteger(
        req.query?.page,
        DEFAULT_PAGE
      );

      const limit = parsePositiveInteger(
        req.query?.limit,
        DEFAULT_LIMIT,
        MAX_LIMIT
      );

      if (page === null || limit === null) {
        return sendResponse(
          res,
          HTTP_STATUS.BAD_REQUEST,
          'INVALID_PAGINATION',
          'Invalid pagination parameters.'
        );
      }

      const filters = {};

      if (req.query?.status !== undefined) {
        const status = normalizeStatus(
          req.query.status
        );

        if (!status) {
          return sendResponse(
            res,
            HTTP_STATUS.BAD_REQUEST,
            'INVALID_STATUS',
            'Invalid support ticket status.'
          );
        }

        filters.status = status;
      }

      if (req.query?.category !== undefined) {
        const category = normalizeCategory(
          req.query.category
        );

        if (!category) {
          return sendResponse(
            res,
            HTTP_STATUS.BAD_REQUEST,
            'INVALID_CATEGORY',
            'Invalid support category.'
          );
        }

        filters.category = category;
      }

      const offset = (page - 1) * limit;

      if (!Number.isSafeInteger(offset)) {
        return sendResponse(
          res,
          HTTP_STATUS.BAD_REQUEST,
          'INVALID_PAGINATION',
          'Requested page is out of range.'
        );
      }

      const result = await supportRepository.findMany({
        userId,
        filters,
        page,
        limit,
        offset,
        sortBy: 'created_at',
        sortOrder: 'desc',
        includeInternal: false,
      });

      if (
        !result ||
        !Array.isArray(result.records) ||
        !Number.isSafeInteger(result.total) ||
        result.total < 0
      ) {
        throw new TypeError(
          'Support repository returned an invalid result.'
        );
      }

      return sendResponse(
        res,
        HTTP_STATUS.OK,
        'SUPPORT_TICKETS_RETRIEVED',
        'Support tickets retrieved successfully.',
        {
          tickets: result.records.map((ticket) =>
            serializeTicket(ticket)
          ),
          pagination: {
            page,
            limit,
            total: result.total,
            totalPages: Math.ceil(result.total / limit),
            hasNextPage: offset + limit < result.total,
            hasPreviousPage: page > 1,
          },
        }
      );
    } catch (error) {
      logger.error?.('[Support] Ticket list failed.', {
        requestId: req.id,
        errorName: error?.name ?? 'UnknownError',
      });

      return next(error);
    }
  }

  /**
   * GET /api/support/tickets/:id
   *
   * Retrieve one ticket belonging to the authenticated user.
   */
  async function getMyTicket(req, res, next) {
    try {
      const userId = getAuthenticatedUserId(req);

      if (!userId) {
        return sendResponse(
          res,
          HTTP_STATUS.UNAUTHORIZED,
          'AUTHENTICATION_REQUIRED',
          'Authentication is required.'
        );
      }

      const ticketId = normalizeIdentifier(
        req.params?.id
      );

      if (!ticketId) {
        return sendResponse(
          res,
          HTTP_STATUS.BAD_REQUEST,
          'INVALID_TICKET_ID',
          'Invalid support ticket identifier.'
        );
      }

      const ticket =
        await supportRepository.findByIdForUser(
          ticketId,
          userId
        );

      if (!ticket) {
        return sendResponse(
          res,
          HTTP_STATUS.NOT_FOUND,
          'SUPPORT_TICKET_NOT_FOUND',
          'Support ticket was not found.'
        );
      }

      const replies = await supportRepository.findReplies(
        ticketId,
        {
          includeInternal: false,
        }
      );

      if (!Array.isArray(replies)) {
        throw new TypeError(
          'Support repository returned invalid replies.'
        );
      }

      return sendResponse(
        res,
        HTTP_STATUS.OK,
        'SUPPORT_TICKET_RETRIEVED',
        'Support ticket retrieved successfully.',
        {
          ticket: serializeTicket(ticket),
          replies: replies
            .map((reply) => serializeReply(reply))
            .filter(Boolean),
        }
      );
    } catch (error) {
      logger.error?.('[Support] Ticket detail failed.', {
        requestId: req.id,
        errorName: error?.name ?? 'UnknownError',
      });

      return next(error);
    }
  }

  /**
   * POST /api/support/tickets/:id/replies
   *
   * Submit a reply to an owned support ticket.
   */
  async function addReply(req, res, next) {
    try {
      const userId = getAuthenticatedUserId(req);

      if (!userId) {
        return sendResponse(
          res,
          HTTP_STATUS.UNAUTHORIZED,
          'AUTHENTICATION_REQUIRED',
          'Authentication is required.'
        );
      }

      const ticketId = normalizeIdentifier(
        req.params?.id
      );

      if (!ticketId) {
        return sendResponse(
          res,
          HTTP_STATUS.BAD_REQUEST,
          'INVALID_TICKET_ID',
          'Invalid support ticket identifier.'
        );
      }

      const { data, error } = validateReplyPayload(
        req.body
      );

      if (error) {
        return sendResponse(
          res,
          HTTP_STATUS.BAD_REQUEST,
          'INVALID_REPLY',
          error
        );
      }

      const ticket =
        await supportRepository.findByIdForUser(
          ticketId,
          userId
        );

      if (!ticket) {
        return sendResponse(
          res,
          HTTP_STATUS.NOT_FOUND,
          'SUPPORT_TICKET_NOT_FOUND',
          'Support ticket was not found.'
        );
      }

      if (
        ticket.status === TICKET_STATUS.CLOSED ||
        ticket.status === TICKET_STATUS.RESOLVED
      ) {
        return sendResponse(
          res,
          HTTP_STATUS.CONFLICT,
          'TICKET_NOT_REPLYABLE',
          'This ticket is closed or resolved.'
        );
      }

      const reply = await supportRepository.createReply({
        ticket_id: ticketId,
        author_id: userId,
        message: data.message,
        is_internal: false,
      });

      if (!reply) {
        throw new Error(
          'Support repository returned no reply.'
        );
      }

      return sendResponse(
        res,
        HTTP_STATUS.CREATED,
        'SUPPORT_REPLY_CREATED',
        'Reply submitted successfully.',
        {
          reply: serializeReply(reply),
        }
      );
    } catch (error) {
      logger.error?.('[Support] Reply creation failed.', {
        requestId: req.id,
        errorName: error?.name ?? 'UnknownError',
      });

      return next(error);
    }
  }

  /**
   * PATCH /api/support/tickets/:id/status
   *
   * Administrative ticket status update.
   *
   * The route must require administrator authorization.
   */
  async function updateStatus(req, res, next) {
    try {
      const administratorId = getAuthenticatedUserId(req);

      if (!administratorId) {
        return sendResponse(
          res,
          HTTP_STATUS.UNAUTHORIZED,
          'AUTHENTICATION_REQUIRED',
          'Administrator authentication is required.'
        );
      }

      const ticketId = normalizeIdentifier(
        req.params?.id
      );

      if (!ticketId) {
        return sendResponse(
          res,
          HTTP_STATUS.BAD_REQUEST,
          'INVALID_TICKET_ID',
          'Invalid support ticket identifier.'
        );
      }

      const status = normalizeStatus(
        req.body?.status
      );

      if (!status) {
        return sendResponse(
          res,
          HTTP_STATUS.BAD_REQUEST,
          'INVALID_STATUS',
          'Invalid support ticket status.'
        );
      }

      const ticket = await supportRepository.findById(
        ticketId
      );

      if (!ticket) {
        return sendResponse(
          res,
          HTTP_STATUS.NOT_FOUND,
          'SUPPORT_TICKET_NOT_FOUND',
          'Support ticket was not found.'
        );
      }

      const allowedTransitions = {
        [TICKET_STATUS.OPEN]: [
          TICKET_STATUS.IN_PROGRESS,
          TICKET_STATUS.WAITING_FOR_USER,
          TICKET_STATUS.RESOLVED,
          TICKET_STATUS.CLOSED,
        ],
        [TICKET_STATUS.IN_PROGRESS]: [
          TICKET_STATUS.WAITING_FOR_USER,
          TICKET_STATUS.RESOLVED,
          TICKET_STATUS.CLOSED,
          TICKET_STATUS.OPEN,
        ],
        [TICKET_STATUS.WAITING_FOR_USER]: [
          TICKET_STATUS.IN_PROGRESS,
          TICKET_STATUS.RESOLVED,
          TICKET_STATUS.CLOSED,
        ],
        [TICKET_STATUS.RESOLVED]: [
          TICKET_STATUS.OPEN,
          TICKET_STATUS.CLOSED,
        ],
        [TICKET_STATUS.CLOSED]: [],
      };

      if (
        ticket.status !== status &&
        !allowedTransitions[ticket.status]?.includes(status)
      ) {
        return sendResponse(
          res,
          HTTP_STATUS.CONFLICT,
          'INVALID_STATUS_TRANSITION',
          'This support ticket status transition is not permitted.'
        );
      }

      const updatedTicket =
        await supportRepository.updateStatus(
          ticketId,
          {
            status,
            updated_by: administratorId,
            resolved_at:
              status === TICKET_STATUS.RESOLVED
                ? new Date()
                : null,
            closed_at:
              status === TICKET_STATUS.CLOSED
                ? new Date()
                : null,
          }
        );

      if (!updatedTicket) {
        return sendResponse(
          res,
          HTTP_STATUS.NOT_FOUND,
          'SUPPORT_TICKET_NOT_FOUND',
          'Support ticket could not be updated.'
        );
      }

      logger.info?.('[Support] Ticket status updated.', {
        ticketId,
        administratorId,
        previousStatus: ticket.status,
        status,
        requestId: req.id,
      });

      return sendResponse(
        res,
        HTTP_STATUS.OK,
        'SUPPORT_TICKET_STATUS_UPDATED',
        'Support ticket status updated successfully.',
        {
          ticket: serializeTicket(updatedTicket),
        }
      );
    } catch (error) {
      logger.error?.('[Support] Status update failed.', {
        requestId: req.id,
        errorName: error?.name ?? 'UnknownError',
      });

      return next(error);
    }
  }

  return Object.freeze({
    createTicket,
    listMyTickets,
    getMyTicket,
    addReply,
    updateStatus,
  });
}

module.exports = {
  HTTP_STATUS,
  TICKET_STATUS,
  TICKET_PRIORITY,
  TICKET_CATEGORIES,
  createSupportController,
  normalizeIdentifier,
  normalizeText,
  parsePositiveInteger,
  normalizeCategory,
  normalizePriority,
  normalizeStatus,
  getAuthenticatedUserId,
  validateTicketPayload,
  validateReplyPayload,
  serializeTicket,
  serializeReply,
};
