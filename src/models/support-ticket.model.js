'use strict';

/**
 * MedOrbits Global
 * File: src/models/support-ticket.model.js
 * Version: 3.2.2
 *
 * Purpose:
 * - Manage student and customer support tickets.
 * - Define ticket statuses, categories, and priorities.
 * - Support assignment and escalation workflows.
 * - Track responses, resolution, and closure.
 * - Provide filtering and reporting utilities.
 *
 * Architecture:
 * - ORM-independent domain model.
 * - Persistence belongs in support-ticket.repository.js.
 * - Authorization belongs in the service/controller layer.
 */

import { randomUUID } from 'node:crypto';

export const SUPPORT_TICKET_STATUS = Object.freeze({
  OPEN: 'open',
  IN_PROGRESS: 'in_progress',
  WAITING_FOR_USER: 'waiting_for_user',
  WAITING_FOR_TEAM: 'waiting_for_team',
  ESCALATED: 'escalated',
  RESOLVED: 'resolved',
  CLOSED: 'closed',
  CANCELLED: 'cancelled',
});

export const SUPPORT_TICKET_PRIORITY = Object.freeze({
  LOW: 'low',
  NORMAL: 'normal',
  HIGH: 'high',
  URGENT: 'urgent',
  CRITICAL: 'critical',
});

export const SUPPORT_TICKET_CATEGORIES = Object.freeze([
  'admission',
  'application',
  'neet',
  'counselling',
  'college',
  'course',
  'documents',
  'payment',
  'refund',
  'subscription',
  'technical',
  'account',
  'career',
  'job',
  'internship',
  'complaint',
  'other',
]);

export const SUPPORT_TICKET_CHANNELS = Object.freeze([
  'web',
  'email',
  'phone',
  'chat',
  'admin',
]);

export const SUPPORT_TICKET_ERRORS = Object.freeze({
  INVALID_TICKET: 'INVALID_SUPPORT_TICKET',
  INVALID_USER: 'INVALID_SUPPORT_TICKET_USER',
  INVALID_SUBJECT: 'INVALID_SUPPORT_TICKET_SUBJECT',
  INVALID_MESSAGE: 'INVALID_SUPPORT_TICKET_MESSAGE',
  INVALID_STATUS: 'INVALID_SUPPORT_TICKET_STATUS',
  INVALID_PRIORITY: 'INVALID_SUPPORT_TICKET_PRIORITY',
  INVALID_CATEGORY: 'INVALID_SUPPORT_TICKET_CATEGORY',
  INVALID_TRANSITION: 'INVALID_SUPPORT_TICKET_TRANSITION',
  INVALID_ASSIGNMENT: 'INVALID_SUPPORT_TICKET_ASSIGNMENT',
  INVALID_RESPONSE: 'INVALID_SUPPORT_TICKET_RESPONSE',
  TICKET_NOT_FOUND: 'SUPPORT_TICKET_NOT_FOUND',
});

export const SUPPORT_TICKET_CONFIG = Object.freeze({
  MAX_SUBJECT_LENGTH: 180,
  MAX_MESSAGE_LENGTH: 10000,
  MAX_RESPONSE_LENGTH: 10000,
  MAX_INTERNAL_NOTE_LENGTH: 5000,
  MAX_REFERENCE_LENGTH: 128,
  DEFAULT_PRIORITY: SUPPORT_TICKET_PRIORITY.NORMAL,
  DEFAULT_STATUS: SUPPORT_TICKET_STATUS.OPEN,
  DEFAULT_CHANNEL: 'web',
});

const ALLOWED_TRANSITIONS = Object.freeze({
  [SUPPORT_TICKET_STATUS.OPEN]: Object.freeze([
    SUPPORT_TICKET_STATUS.IN_PROGRESS,
    SUPPORT_TICKET_STATUS.WAITING_FOR_USER,
    SUPPORT_TICKET_STATUS.WAITING_FOR_TEAM,
    SUPPORT_TICKET_STATUS.ESCALATED,
    SUPPORT_TICKET_STATUS.RESOLVED,
    SUPPORT_TICKET_STATUS.CANCELLED,
  ]),

  [SUPPORT_TICKET_STATUS.IN_PROGRESS]: Object.freeze([
    SUPPORT_TICKET_STATUS.WAITING_FOR_USER,
    SUPPORT_TICKET_STATUS.WAITING_FOR_TEAM,
    SUPPORT_TICKET_STATUS.ESCALATED,
    SUPPORT_TICKET_STATUS.RESOLVED,
    SUPPORT_TICKET_STATUS.CANCELLED,
  ]),

  [SUPPORT_TICKET_STATUS.WAITING_FOR_USER]: Object.freeze([
    SUPPORT_TICKET_STATUS.OPEN,
    SUPPORT_TICKET_STATUS.IN_PROGRESS,
    SUPPORT_TICKET_STATUS.ESCALATED,
    SUPPORT_TICKET_STATUS.CANCELLED,
  ]),

  [SUPPORT_TICKET_STATUS.WAITING_FOR_TEAM]: Object.freeze([
    SUPPORT_TICKET_STATUS.IN_PROGRESS,
    SUPPORT_TICKET_STATUS.ESCALATED,
    SUPPORT_TICKET_STATUS.RESOLVED,
    SUPPORT_TICKET_STATUS.CANCELLED,
  ]),

  [SUPPORT_TICKET_STATUS.ESCALATED]: Object.freeze([
    SUPPORT_TICKET_STATUS.IN_PROGRESS,
    SUPPORT_TICKET_STATUS.WAITING_FOR_USER,
    SUPPORT_TICKET_STATUS.WAITING_FOR_TEAM,
    SUPPORT_TICKET_STATUS.RESOLVED,
    SUPPORT_TICKET_STATUS.CANCELLED,
  ]),

  [SUPPORT_TICKET_STATUS.RESOLVED]: Object.freeze([
    SUPPORT_TICKET_STATUS.OPEN,
    SUPPORT_TICKET_STATUS.CLOSED,
  ]),

  [SUPPORT_TICKET_STATUS.CLOSED]: Object.freeze([]),

  [SUPPORT_TICKET_STATUS.CANCELLED]: Object.freeze([]),
});

function isPlainObject(value) {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);

  return (
    prototype === Object.prototype ||
    prototype === null
  );
}

function normalizeText(value) {
  return String(value ?? '')
    .normalize('NFKC')
    .trim()
    .replace(/\s+/g, ' ');
}

function normalizeIdentifier(value, errorCode) {
  if (
    typeof value !== 'string' ||
    !value.trim() ||
    value.length > SUPPORT_TICKET_CONFIG.MAX_REFERENCE_LENGTH
  ) {
    throw new TypeError(errorCode);
  }

  return value.trim();
}

function normalizeSubject(subject) {
  if (typeof subject !== 'string') {
    throw new TypeError(
      SUPPORT_TICKET_ERRORS.INVALID_SUBJECT,
    );
  }

  const value = normalizeText(subject);

  if (
    !value ||
    value.length > SUPPORT_TICKET_CONFIG.MAX_SUBJECT_LENGTH
  ) {
    throw new RangeError(
      SUPPORT_TICKET_ERRORS.INVALID_SUBJECT,
    );
  }

  return value;
}

function normalizeMessage(message, maxLength = SUPPORT_TICKET_CONFIG.MAX_MESSAGE_LENGTH) {
  if (typeof message !== 'string') {
    throw new TypeError(
      SUPPORT_TICKET_ERRORS.INVALID_MESSAGE,
    );
  }

  const value = message.normalize('NFKC').trim();

  if (!value || value.length > maxLength) {
    throw new RangeError(
      SUPPORT_TICKET_ERRORS.INVALID_MESSAGE,
    );
  }

  return value;
}

function normalizeStatus(status) {
  const value = status ?? SUPPORT_TICKET_CONFIG.DEFAULT_STATUS;

  if (!Object.values(SUPPORT_TICKET_STATUS).includes(value)) {
    throw new TypeError(SUPPORT_TICKET_ERRORS.INVALID_STATUS);
  }

  return value;
}

function normalizePriority(priority) {
  const value = priority ?? SUPPORT_TICKET_CONFIG.DEFAULT_PRIORITY;

  if (!Object.values(SUPPORT_TICKET_PRIORITY).includes(value)) {
    throw new TypeError(SUPPORT_TICKET_ERRORS.INVALID_PRIORITY);
  }

  return value;
}

function normalizeCategory(category) {
  if (
    typeof category !== 'string' ||
    !SUPPORT_TICKET_CATEGORIES.includes(category.trim().toLowerCase())
  ) {
    throw new TypeError(SUPPORT_TICKET_ERRORS.INVALID_CATEGORY);
  }

  return category.trim().toLowerCase();
}

function normalizeChannel(channel) {
  const value = channel ?? SUPPORT_TICKET_CONFIG.DEFAULT_CHANNEL;

  if (
    typeof value !== 'string' ||
    !SUPPORT_TICKET_CHANNELS.includes(value.trim().toLowerCase())
  ) {
    throw new TypeError(SUPPORT_TICKET_ERRORS.INVALID_TICKET);
  }

  return value.trim().toLowerCase();
}

function normalizeEmail(email) {
  if (email === undefined || email === null || email === '') {
    return null;
  }

  if (
    typeof email !== 'string' ||
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
  ) {
    throw new TypeError('Invalid support contact email.');
  }

  return email.trim().toLowerCase();
}

function normalizeOptionalDate(value, fieldName) {
  if (value === undefined || value === null) {
    return null;
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    throw new TypeError(`Invalid ${fieldName}.`);
  }

  return date.toISOString();
}

/**
 * Create a support ticket.
 */
export function createSupportTicket(input = {}) {
  if (!isPlainObject(input)) {
    throw new TypeError(SUPPORT_TICKET_ERRORS.INVALID_TICKET);
  }

  const now = new Date().toISOString();

  return {
    id: input.id
      ? normalizeIdentifier(
          input.id,
          SUPPORT_TICKET_ERRORS.INVALID_TICKET,
        )
      : randomUUID(),

    ticketNumber: input.ticketNumber
      ? normalizeIdentifier(
          input.ticketNumber,
          SUPPORT_TICKET_ERRORS.INVALID_TICKET,
        )
      : null,

    userId: normalizeIdentifier(
      input.userId,
      SUPPORT_TICKET_ERRORS.INVALID_USER,
    ),

    subject: normalizeSubject(input.subject),

    description: normalizeMessage(input.description),

    category: normalizeCategory(input.category),

    priority: normalizePriority(input.priority),

    status: normalizeStatus(input.status),

    channel: normalizeChannel(input.channel),

    contactEmail: normalizeEmail(input.contactEmail),

    assignedTo: null,
    assignedTeam: null,

    responses: [],
    internalNotes: [],

    attachments: [],

    tags: [],

    relatedEntity: normalizeRelatedEntity(input.relatedEntity),

    escalation: {
      isEscalated: false,
      escalatedBy: null,
      escalatedAt: null,
      reason: null,
    },

    resolution: null,

    createdAt: now,
    updatedAt: now,
    firstResponseAt: null,
    resolvedAt: null,
    closedAt: null,
    dueAt: normalizeOptionalDate(input.dueAt, 'due date'),
  };
}

/**
 * Normalize a related entity reference.
 */
export function normalizeRelatedEntity(entity) {
  if (entity === undefined || entity === null) {
    return null;
  }

  if (!isPlainObject(entity)) {
    throw new TypeError(SUPPORT_TICKET_ERRORS.INVALID_TICKET);
  }

  const allowedTypes = [
    'application',
    'admission',
    'payment',
    'subscription',
    'document',
    'course',
    'college',
    'job',
    'internship',
  ];

  if (!allowedTypes.includes(entity.type)) {
    throw new TypeError(SUPPORT_TICKET_ERRORS.INVALID_TICKET);
  }

  return Object.freeze({
    type: entity.type,
    id: normalizeIdentifier(
      entity.id,
      SUPPORT_TICKET_ERRORS.INVALID_TICKET,
    ),
  });
}

/**
 * Validate a support ticket.
 */
export function validateSupportTicket(ticket) {
  if (!isPlainObject(ticket)) {
    throw new TypeError(SUPPORT_TICKET_ERRORS.INVALID_TICKET);
  }

  normalizeIdentifier(
    ticket.id,
    SUPPORT_TICKET_ERRORS.INVALID_TICKET,
  );

  normalizeIdentifier(
    ticket.userId,
    SUPPORT_TICKET_ERRORS.INVALID_USER,
  );

  normalizeSubject(ticket.subject);
  normalizeMessage(ticket.description);
  normalizeCategory(ticket.category);
  normalizePriority(ticket.priority);
  normalizeStatus(ticket.status);
  normalizeChannel(ticket.channel);

  if (
    !Array.isArray(ticket.responses) ||
    !Array.isArray(ticket.internalNotes) ||
    !Array.isArray(ticket.attachments) ||
    !Array.isArray(ticket.tags)
  ) {
    throw new TypeError(SUPPORT_TICKET_ERRORS.INVALID_TICKET);
  }

  return true;
}

/**
 * Update editable ticket fields.
 */
export function updateSupportTicket(ticket, updates = {}) {
  validateSupportTicket(ticket);

  if (!isPlainObject(updates)) {
    throw new TypeError(SUPPORT_TICKET_ERRORS.INVALID_TICKET);
  }

  const allowedFields = new Set([
    'subject',
    'description',
    'category',
    'priority',
    'contactEmail',
    'dueAt',
    'tags',
  ]);

  const invalidFields = Object.keys(updates).filter(
    (field) => !allowedFields.has(field),
  );

  if (invalidFields.length > 0) {
    throw new TypeError(
      `Unsupported ticket fields: ${invalidFields.join(', ')}`,
    );
  }

  const updated = {
    ...ticket,
    escalation: { ...ticket.escalation },
    resolution: ticket.resolution
      ? { ...ticket.resolution }
      : null,
  };

  if (Object.hasOwn(updates, 'subject')) {
    updated.subject = normalizeSubject(updates.subject);
  }

  if (Object.hasOwn(updates, 'description')) {
    updated.description = normalizeMessage(updates.description);
  }

  if (Object.hasOwn(updates, 'category')) {
    updated.category = normalizeCategory(updates.category);
  }

  if (Object.hasOwn(updates, 'priority')) {
    updated.priority = normalizePriority(updates.priority);
  }

  if (Object.hasOwn(updates, 'contactEmail')) {
    updated.contactEmail = normalizeEmail(updates.contactEmail);
  }

  if (Object.hasOwn(updates, 'dueAt')) {
    updated.dueAt = normalizeOptionalDate(
      updates.dueAt,
      'due date',
    );
  }

  if (Object.hasOwn(updates, 'tags')) {
    if (!Array.isArray(updates.tags)) {
      throw new TypeError(SUPPORT_TICKET_ERRORS.INVALID_TICKET);
    }

    updated.tags = [...new Set(
      updates.tags.map((tag) => {
        if (typeof tag !== 'string' || !normalizeText(tag)) {
          throw new TypeError(SUPPORT_TICKET_ERRORS.INVALID_TICKET);
        }

        return normalizeText(tag).slice(0, 50);
      }),
    )];
  }

  updated.updatedAt = new Date().toISOString();

  return updated;
}

/**
 * Assign a ticket to a support agent or team.
 */
export function assignSupportTicket(
  ticket,
  { assignedTo = null, assignedTeam = null } = {},
) {
  validateSupportTicket(ticket);

  if (assignedTo !== null) {
    assignedTo = normalizeIdentifier(
      assignedTo,
      SUPPORT_TICKET_ERRORS.INVALID_ASSIGNMENT,
    );
  }

  if (assignedTeam !== null) {
    assignedTeam = normalizeIdentifier(
      assignedTeam,
      SUPPORT_TICKET_ERRORS.INVALID_ASSIGNMENT,
    );
  }

  if (!assignedTo && !assignedTeam) {
    throw new TypeError(SUPPORT_TICKET_ERRORS.INVALID_ASSIGNMENT);
  }

  return {
    ...ticket,
    assignedTo,
    assignedTeam,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Transition a ticket to another status.
 */
export function transitionSupportTicket(
  ticket,
  nextStatus,
  actorId,
  reason = null,
) {
  validateSupportTicket(ticket);

  const currentStatus = normalizeStatus(ticket.status);
  const targetStatus = normalizeStatus(nextStatus);

  if (
    !ALLOWED_TRANSITIONS[currentStatus].includes(targetStatus)
  ) {
    throw new Error(
      SUPPORT_TICKET_ERRORS.INVALID_TRANSITION,
    );
  }

  const actor = normalizeIdentifier(
    actorId,
    SUPPORT_TICKET_ERRORS.INVALID_USER,
  );

  const now = new Date().toISOString();

  const updated = {
    ...ticket,
    status: targetStatus,
    updatedAt: now,
  };

  if (targetStatus === SUPPORT_TICKET_STATUS.RESOLVED) {
    updated.resolvedAt = now;
    updated.resolution = {
      resolvedBy: actor,
      reason: reason === null
        ? null
        : normalizeMessage(
            reason,
            SUPPORT_TICKET_CONFIG.MAX_INTERNAL_NOTE_LENGTH,
          ),
      resolvedAt: now,
    };
  }

  if (targetStatus === SUPPORT_TICKET_STATUS.CLOSED) {
    updated.closedAt = now;
  }

  return updated;
}

/**
 * Add a public response.
 */
export function addSupportResponse(
  ticket,
  { authorId, message, authorType = 'agent' } = {},
) {
  validateSupportTicket(ticket);

  if (
    !['user', 'agent', 'system'].includes(authorType)
  ) {
    throw new TypeError(SUPPORT_TICKET_ERRORS.INVALID_RESPONSE);
  }

  if (
    ticket.status === SUPPORT_TICKET_STATUS.CLOSED ||
    ticket.status === SUPPORT_TICKET_STATUS.CANCELLED
  ) {
    throw new Error(SUPPORT_TICKET_ERRORS.INVALID_RESPONSE);
  }

  const now = new Date().toISOString();

  const response = Object.freeze({
    id: randomUUID(),
    authorId: normalizeIdentifier(
      authorId,
      SUPPORT_TICKET_ERRORS.INVALID_USER,
    ),
    authorType,
    message: normalizeMessage(
      message,
      SUPPORT_TICKET_CONFIG.MAX_RESPONSE_LENGTH,
    ),
    createdAt: now,
  });

  const updated = {
    ...ticket,
    responses: [...ticket.responses, response],
    updatedAt: now,
  };

  if (!ticket.firstResponseAt && authorType === 'agent') {
    updated.firstResponseAt = now;
  }

  if (authorType === 'user' &&
      ticket.status === SUPPORT_TICKET_STATUS.WAITING_FOR_USER) {
    updated.status = SUPPORT_TICKET_STATUS.IN_PROGRESS;
  }

  return updated;
}

/**
 * Add a private internal note.
 *
 * Internal notes must never be included in public ticket responses.
 */
export function addInternalNote(
  ticket,
  { authorId, message } = {},
) {
  validateSupportTicket(ticket);

  const note = Object.freeze({
    id: randomUUID(),
    authorId: normalizeIdentifier(
      authorId,
      SUPPORT_TICKET_ERRORS.INVALID_USER,
    ),
    message: normalizeMessage(
      message,
      SUPPORT_TICKET_CONFIG.MAX_INTERNAL_NOTE_LENGTH,
    ),
    createdAt: new Date().toISOString(),
    visibility: 'internal',
  });

  return {
    ...ticket,
    internalNotes: [...ticket.internalNotes, note],
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Escalate a support ticket.
 */
export function escalateSupportTicket(
  ticket,
  { actorId, reason } = {},
) {
  validateSupportTicket(ticket);

  if (
    ticket.status === SUPPORT_TICKET_STATUS.CLOSED ||
    ticket.status === SUPPORT_TICKET_STATUS.CANCELLED
  ) {
    throw new Error(SUPPORT_TICKET_ERRORS.INVALID_TRANSITION);
  }

  const now = new Date().toISOString();

  return {
    ...ticket,
    status: SUPPORT_TICKET_STATUS.ESCALATED,
    priority: SUPPORT_TICKET_PRIORITY.URGENT,
    escalation: {
      isEscalated: true,
      escalatedBy: normalizeIdentifier(
        actorId,
        SUPPORT_TICKET_ERRORS.INVALID_USER,
      ),
      escalatedAt: now,
      reason: normalizeMessage(
        reason,
        SUPPORT_TICKET_CONFIG.MAX_INTERNAL_NOTE_LENGTH,
      ),
    },
    updatedAt: now,
  };
}

/**
 * Filter support tickets.
 */
export function filterSupportTickets(tickets, filters = {}) {
  if (!Array.isArray(tickets) || !isPlainObject(filters)) {
    throw new TypeError(SUPPORT_TICKET_ERRORS.INVALID_TICKET);
  }

  return tickets.filter((ticket) => {
    if (!isPlainObject(ticket)) return false;

    if (filters.userId && ticket.userId !== filters.userId) {
      return false;
    }

    if (
      filters.assignedTo &&
      ticket.assignedTo !== filters.assignedTo
    ) {
      return false;
    }

    if (
      filters.assignedTeam &&
      ticket.assignedTeam !== filters.assignedTeam
    ) {
      return false;
    }

    if (
      filters.status &&
      ticket.status !== filters.status
    ) {
      return false;
    }

    if (
      filters.priority &&
      ticket.priority !== filters.priority
    ) {
      return false;
    }

    if (
      filters.category &&
      ticket.category !== filters.category
    ) {
      return false;
    }

    if (
      filters.channel &&
      ticket.channel !== filters.channel
    ) {
      return false;
    }

    if (
      filters.escalated === true &&
      ticket.escalation?.isEscalated !== true
    ) {
      return false;
    }

    return true;
  });
}

/**
 * Sort tickets by supported fields.
 */
export function sortSupportTickets(
  tickets,
  field = 'createdAt',
  order = 'desc',
) {
  if (!Array.isArray(tickets)) {
    throw new TypeError(SUPPORT_TICKET_ERRORS.INVALID_TICKET);
  }

  const allowedFields = new Set([
    'createdAt',
    'updatedAt',
    'dueAt',
    'priority',
  ]);

  if (
    !allowedFields.has(field) ||
    !['asc', 'desc'].includes(order)
  ) {
    throw new TypeError(SUPPORT_TICKET_ERRORS.INVALID_TICKET);
  }

  const priorityRank = {
    low: 1,
    normal: 2,
    high: 3,
    urgent: 4,
    critical: 5,
  };

  const direction = order === 'asc' ? 1 : -1;

  return [...tickets].sort((a, b) => {
    let first;
    let second;

    if (field === 'priority') {
      first = priorityRank[a.priority] ?? 0;
      second = priorityRank[b.priority] ?? 0;
    } else {
      first = a[field] ? Date.parse(a[field]) : 0;
      second = b[field] ? Date.parse(b[field]) : 0;
    }

    return (first - second) * direction;
  });
}

/**
 * Calculate ticket statistics.
 */
export function getSupportTicketStatistics(tickets) {
  if (!Array.isArray(tickets)) {
    throw new TypeError(SUPPORT_TICKET_ERRORS.INVALID_TICKET);
  }

  const statistics = {
    total: tickets.length,
    byStatus: {},
    byPriority: {},
    byCategory: {},
    escalated: 0,
    unassigned: 0,
    overdue: 0,
  };

  const now = Date.now();

  for (const status of Object.values(SUPPORT_TICKET_STATUS)) {
    statistics.byStatus[status] = 0;
  }

  for (const priority of Object.values(SUPPORT_TICKET_PRIORITY)) {
    statistics.byPriority[priority] = 0;
  }

  for (const category of SUPPORT_TICKET_CATEGORIES) {
    statistics.byCategory[category] = 0;
  }

  for (const ticket of tickets) {
    if (!isPlainObject(ticket)) continue;

    if (Object.hasOwn(statistics.byStatus, ticket.status)) {
      statistics.byStatus[ticket.status] += 1;
    }

    if (Object.hasOwn(statistics.byPriority, ticket.priority)) {
      statistics.byPriority[ticket.priority] += 1;
    }

    if (Object.hasOwn(statistics.byCategory, ticket.category)) {
      statistics.byCategory[ticket.category] += 1;
    }

    if (ticket.escalation?.isEscalated === true) {
      statistics.escalated += 1;
    }

    if (!ticket.assignedTo && !ticket.assignedTeam) {
      statistics.unassigned += 1;
    }

    if (
      ticket.dueAt &&
      Date.parse(ticket.dueAt) < now &&
      ![
        SUPPORT_TICKET_STATUS.RESOLVED,
        SUPPORT_TICKET_STATUS.CLOSED,
        SUPPORT_TICKET_STATUS.CANCELLED,
      ].includes(ticket.status)
    ) {
      statistics.overdue += 1;
    }
  }

  return Object.freeze({
    ...statistics,
    byStatus: Object.freeze(statistics.byStatus),
    byPriority: Object.freeze(statistics.byPriority),
    byCategory: Object.freeze(statistics.byCategory),
  });
}

export default Object.freeze({
  SUPPORT_TICKET_STATUS,
  SUPPORT_TICKET_PRIORITY,
  SUPPORT_TICKET_CATEGORIES,
  SUPPORT_TICKET_CHANNELS,
  SUPPORT_TICKET_ERRORS,
  SUPPORT_TICKET_CONFIG,
  createSupportTicket,
  normalizeRelatedEntity,
  validateSupportTicket,
  updateSupportTicket,
  assignSupportTicket,
  transitionSupportTicket,
  addSupportResponse,
  addInternalNote,
  escalateSupportTicket,
  filterSupportTickets,
  sortSupportTickets,
  getSupportTicketStatistics,
});
