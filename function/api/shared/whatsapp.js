'use strict';

/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: /function/api/shared/whatsapp.js
 * Version: 3.2.2
 *
 * Purpose:
 *   Shared WhatsApp Business Cloud API integration.
 *
 * Features:
 *   - WhatsApp text messages
 *   - WhatsApp template messages
 *   - E.164 phone normalization
 *   - Meta webhook signature verification
 *   - Webhook event extraction
 *   - Delivery status extraction
 *   - Request timeout and error handling
 *
 * Required environment variables:
 *   WHATSAPP_ACCESS_TOKEN
 *   WHATSAPP_PHONE_NUMBER_ID
 *   WHATSAPP_GRAPH_API_VERSION
 *   WHATSAPP_APP_SECRET (for webhook signature verification)
 *
 * Security:
 *   - Never expose access tokens to clients.
 *   - Never log message credentials or personal data.
 *   - Verify webhook signatures against the raw request body.
 *   - Do not treat a successful API submission as message delivery.
 * =============================================================================
 */

const crypto = require('node:crypto');

const DEFAULT_TIMEOUT = 15000;
const DEFAULT_LANGUAGE = 'en';
const MAX_MESSAGE_LENGTH = 4096;

const GRAPH_API_BASE = 'https://graph.facebook.com';

class WhatsAppError extends Error {
  constructor(message, options = {}) {
    super(message);

    this.name = 'WhatsAppError';
    this.code = options.code || 'WHATSAPP_ERROR';
    this.statusCode = options.statusCode || 502;
    this.providerCode = options.providerCode || null;
    this.retryable = options.retryable === true;
  }
}

/**
 * Read WhatsApp configuration from environment variables.
 */
function getConfig(overrides = {}) {
  const config = {
    accessToken:
      overrides.accessToken ||
      process.env.WHATSAPP_ACCESS_TOKEN,

    phoneNumberId:
      overrides.phoneNumberId ||
      process.env.WHATSAPP_PHONE_NUMBER_ID,

    graphApiVersion:
      overrides.graphApiVersion ||
      process.env.WHATSAPP_GRAPH_API_VERSION,

    appSecret:
      overrides.appSecret ||
      process.env.WHATSAPP_APP_SECRET,

    timeout:
      overrides.timeout ??
      DEFAULT_TIMEOUT,
  };

  if (!config.accessToken) {
    throw new WhatsAppError(
      'WhatsApp access token is not configured.',
      { code: 'WHATSAPP_NOT_CONFIGURED', statusCode: 503 }
    );
  }

  if (!config.phoneNumberId) {
    throw new WhatsAppError(
      'WhatsApp phone number ID is not configured.',
      { code: 'WHATSAPP_NOT_CONFIGURED', statusCode: 503 }
    );
  }

  if (
    typeof config.graphApiVersion !== 'string' ||
    !/^v\d+\.\d+$/.test(config.graphApiVersion)
  ) {
    throw new WhatsAppError(
      'A valid WhatsApp Graph API version is required.',
      { code: 'WHATSAPP_INVALID_CONFIGURATION', statusCode: 500 }
    );
  }

  if (
    !Number.isSafeInteger(config.timeout) ||
    config.timeout < 1000 ||
    config.timeout > 120000
  ) {
    throw new WhatsAppError(
      'WhatsApp timeout must be between 1000 and 120000 milliseconds.',
      { code: 'WHATSAPP_INVALID_CONFIGURATION', statusCode: 500 }
    );
  }

  return Object.freeze(config);
}

/**
 * Normalize a phone number to international E.164 format.
 *
 * The country calling code must be supplied by the caller when
 * the input is a local number. No country is guessed.
 */
function normalizePhoneNumber(value) {
  if (typeof value !== 'string') {
    throw new WhatsAppError(
      'Phone number must be a string.',
      { code: 'INVALID_PHONE_NUMBER', statusCode: 422 }
    );
  }

  const normalized = value.trim();

  if (!/^\+[1-9]\d{6,14}$/.test(normalized)) {
    throw new WhatsAppError(
      'Phone number must use international E.164 format.',
      { code: 'INVALID_PHONE_NUMBER', statusCode: 422 }
    );
  }

  return normalized.slice(1);
}

/**
 * Validate a WhatsApp message body.
 */
function validateMessage(message) {
  if (typeof message !== 'string') {
    throw new WhatsAppError(
      'Message must be a string.',
      { code: 'INVALID_MESSAGE', statusCode: 422 }
    );
  }

  const value = message.trim();

  if (!value) {
    throw new WhatsAppError(
      'Message cannot be empty.',
      { code: 'EMPTY_MESSAGE', statusCode: 422 }
    );
  }

  if (value.length > MAX_MESSAGE_LENGTH) {
    throw new WhatsAppError(
      `Message cannot exceed ${MAX_MESSAGE_LENGTH} characters.`,
      { code: 'MESSAGE_TOO_LONG', statusCode: 422 }
    );
  }

  return value;
}

/**
 * Validate a WhatsApp template name.
 */
function validateTemplateName(name) {
  if (
    typeof name !== 'string' ||
    !/^[a-z0-9_]{1,512}$/.test(name)
  ) {
    throw new WhatsAppError(
      'Invalid WhatsApp template name.',
      { code: 'INVALID_TEMPLATE_NAME', statusCode: 422 }
    );
  }

  return name;
}

/**
 * Validate template language code.
 */
function validateLanguageCode(language) {
  if (
    typeof language !== 'string' ||
    !/^[a-z]{2,3}(?:_[A-Z]{2})?$/.test(language)
  ) {
    throw new WhatsAppError(
      'Invalid template language code.',
      { code: 'INVALID_LANGUAGE_CODE', statusCode: 422 }
    );
  }

  return language;
}

/**
 * Create a timeout signal.
 */
function createTimeoutSignal(timeout) {
  if (typeof AbortSignal.timeout === 'function') {
    return AbortSignal.timeout(timeout);
  }

  const controller = new AbortController();

  const timer = setTimeout(
    () => controller.abort(),
    timeout
  );

  timer.unref?.();

  return controller.signal;
}

/**
 * Parse the provider response safely.
 */
async function parseProviderResponse(response) {
  let payload;

  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const providerError = payload?.error || {};

    const providerCode =
      providerError.code !== undefined
        ? String(providerError.code)
        : null;

    const retryable =
      response.status === 408 ||
      response.status === 429 ||
      response.status >= 500;

    throw new WhatsAppError(
      'WhatsApp provider request failed.',
      {
        code: 'WHATSAPP_PROVIDER_ERROR',
        statusCode: response.status,
        providerCode,
        retryable,
      }
    );
  }

  return payload;
}

/**
 * Send a request to the WhatsApp Cloud API.
 */
async function apiRequest(path, payload, options = {}) {
  const config = getConfig(options.config);

  if (typeof fetch !== 'function') {
    throw new WhatsAppError(
      'The runtime does not provide fetch().',
      { code: 'FETCH_UNAVAILABLE', statusCode: 500 }
    );
  }

  if (
    typeof path !== 'string' ||
    !/^\/[a-zA-Z0-9_-]+$/.test(path)
  ) {
    throw new WhatsAppError(
      'Invalid WhatsApp API resource path.',
      { code: 'INVALID_API_PATH', statusCode: 500 }
    );
  }

  const url =
    `${GRAPH_API_BASE}/${config.graphApiVersion}` +
    `/${config.phoneNumberId}${path}`;

  let response;

  try {
    response = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: createTimeoutSignal(config.timeout),
    });
  } catch (cause) {
    const timeout =
      cause?.name === 'TimeoutError' ||
      cause?.name === 'AbortError';

    throw new WhatsAppError(
      timeout
        ? 'WhatsApp provider request timed out.'
        : 'Unable to connect to WhatsApp provider.',
      {
        code: timeout
          ? 'WHATSAPP_TIMEOUT'
          : 'WHATSAPP_NETWORK_ERROR',
        statusCode: 502,
        retryable: true,
      }
    );
  }

  return parseProviderResponse(response);
}

/**
 * Send a plain text WhatsApp message.
 *
 * A successful response means the provider accepted the message,
 * not that the recipient received or read it.
 */
async function sendTextMessage(options = {}) {
  const to = normalizePhoneNumber(options.to);
  const body = validateMessage(options.message);

  const payload = {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to,
    type: 'text',
    text: {
      preview_url: options.previewUrl === true,
      body,
    },
  };

  const result = await apiRequest('/messages', payload, {
    config: options.config,
  });

  return {
    accepted: true,
    messagingProduct: result?.messaging_product || 'whatsapp',
    contacts: Array.isArray(result?.contacts)
      ? result.contacts
      : [],
    messages: Array.isArray(result?.messages)
      ? result.messages
      : [],
  };
}

/**
 * Validate a template component.
 */
function validateTemplateComponents(components) {
  if (components === undefined) {
    return [];
  }

  if (!Array.isArray(components)) {
    throw new WhatsAppError(
      'Template components must be an array.',
      { code: 'INVALID_TEMPLATE_COMPONENTS', statusCode: 422 }
    );
  }

  return components;
}

/**
 * Send an approved WhatsApp template message.
 *
 * Template names, language codes, component structures and
 * parameter ordering must match the approved Meta template.
 */
async function sendTemplateMessage(options = {}) {
  const to = normalizePhoneNumber(options.to);
  const name = validateTemplateName(options.name);

  const language = validateLanguageCode(
    options.language || DEFAULT_LANGUAGE
  );

  const components = validateTemplateComponents(
    options.components
  );

  const payload = {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to,
    type: 'template',
    template: {
      name,
      language: { code: language },
      ...(components.length ? { components } : {}),
    },
  };

  const result = await apiRequest('/messages', payload, {
    config: options.config,
  });

  return {
    accepted: true,
    messagingProduct: result?.messaging_product || 'whatsapp',
    contacts: Array.isArray(result?.contacts)
      ? result.contacts
      : [],
    messages: Array.isArray(result?.messages)
      ? result.messages
      : [],
  };
}

/**
 * Verify the Meta webhook X-Hub-Signature-256 header.
 *
 * rawBody must contain the original request bytes, before JSON parsing.
 */
function verifyWebhookSignature(rawBody, signature, options = {}) {
  const appSecret =
    options.appSecret ||
    process.env.WHATSAPP_APP_SECRET;

  if (!appSecret) {
    throw new WhatsAppError(
      'WhatsApp webhook app secret is not configured.',
      { code: 'WEBHOOK_SECRET_NOT_CONFIGURED', statusCode: 503 }
    );
  }

  if (!Buffer.isBuffer(rawBody)) {
    throw new WhatsAppError(
      'Webhook verification requires the original raw request body.',
      { code: 'INVALID_WEBHOOK_BODY', statusCode: 400 }
    );
  }

  if (
    typeof signature !== 'string' ||
    !/^sha256=[a-f0-9]{64}$/i.test(signature)
  ) {
    return false;
  }

  const expected = Buffer.from(
    'sha256=' +
    crypto
      .createHmac('sha256', appSecret)
      .update(rawBody)
      .digest('hex'),
    'utf8'
  );

  const received = Buffer.from(signature, 'utf8');

  if (expected.length !== received.length) {
    return false;
  }

  return crypto.timingSafeEqual(expected, received);
}

/**
 * Extract webhook message events.
 */
function extractIncomingMessages(payload) {
  const messages = [];

  if (!payload || !Array.isArray(payload.entry)) {
    return messages;
  }

  for (const entry of payload.entry) {
    if (!Array.isArray(entry?.changes)) {
      continue;
    }

    for (const change of entry.changes) {
      if (change?.field !== 'messages') {
        continue;
      }

      const value = change.value || {};

      if (!Array.isArray(value.messages)) {
        continue;
      }

      for (const message of value.messages) {
        messages.push({
          phoneNumberId: value.metadata?.phone_number_id || null,
          displayPhoneNumber:
            value.metadata?.display_phone_number || null,
          from: message.from || null,
          messageId: message.id || null,
          timestamp: message.timestamp || null,
          type: message.type || null,
          text: message.text?.body || null,
          context: message.context || null,
        });
      }
    }
  }

  return messages;
}

/**
 * Extract WhatsApp delivery status events.
 */
function extractMessageStatuses(payload) {
  const statuses = [];

  if (!payload || !Array.isArray(payload.entry)) {
    return statuses;
  }

  for (const entry of payload.entry) {
    if (!Array.isArray(entry?.changes)) {
      continue;
    }

    for (const change of entry.changes) {
      if (change?.field !== 'messages') {
        continue;
      }

      const value = change.value || {};

      if (!Array.isArray(value.statuses)) {
        continue;
      }

      for (const status of value.statuses) {
        statuses.push({
          phoneNumberId: value.metadata?.phone_number_id || null,
          messageId: status.id || null,
          recipientId: status.recipient_id || null,
          status: status.status || null,
          timestamp: status.timestamp || null,
          conversation: status.conversation || null,
          pricing: status.pricing || null,
          errors: Array.isArray(status.errors)
            ? status.errors.map((item) => ({
                code: item.code || null,
                title: item.title || null,
                message: item.message || null,
              }))
            : [],
        });
      }
    }
  }

  return statuses;
}

/**
 * Verify the WhatsApp webhook verification challenge.
 *
 * The verify token must be configured independently from the app secret.
 */
function verifyWebhookChallenge(query = {}, options = {}) {
  const verifyToken =
    options.verifyToken ||
    process.env.WHATSAPP_VERIFY_TOKEN;

  if (!verifyToken) {
    throw new WhatsAppError(
      'WhatsApp webhook verify token is not configured.',
      { code: 'WEBHOOK_TOKEN_NOT_CONFIGURED', statusCode: 503 }
    );
  }

  const mode = query['hub.mode'];
  const suppliedToken = query['hub.verify_token'];
  const challenge = query['hub.challenge'];

  if (
    mode !== 'subscribe' ||
    typeof suppliedToken !== 'string' ||
    typeof challenge !== 'string'
  ) {
    return {
      valid: false,
      challenge: null,
    };
  }

  const expected = Buffer.from(verifyToken, 'utf8');
  const received = Buffer.from(suppliedToken, 'utf8');

  const valid =
    expected.length === received.length &&
    crypto.timingSafeEqual(expected, received);

  return {
    valid,
    challenge: valid ? challenge : null,
  };
}

/**
 * Return a sanitized provider error.
 */
function toSafeError(error) {
  if (error instanceof WhatsAppError) {
    return {
      name: error.name,
      code: error.code,
      message: error.message,
      statusCode: error.statusCode,
      retryable: error.retryable,
    };
  }

  return {
    name: 'WhatsAppError',
    code: 'WHATSAPP_ERROR',
    message: 'An unexpected WhatsApp integration error occurred.',
    statusCode: 502,
    retryable: false,
  };
}

module.exports = Object.freeze({
  DEFAULT_TIMEOUT,
  DEFAULT_LANGUAGE,
  MAX_MESSAGE_LENGTH,

  WhatsAppError,

  getConfig,
  normalizePhoneNumber,
  validateMessage,
  validateTemplateName,
  validateLanguageCode,

  sendTextMessage,
  sendTemplateMessage,

  verifyWebhookSignature,
  verifyWebhookChallenge,

  extractIncomingMessages,
  extractMessageStatuses,

  toSafeError,
});
