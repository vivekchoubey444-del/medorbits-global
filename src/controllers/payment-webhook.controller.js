'use strict';

/**
 * =============================================================================
 * MEDORBITS -- PAYMENT WEBHOOK CONTROLLER
 * =============================================================================
 *
 * File: src/controllers/payment-webhook.controller.js
 * Version: 1.0.0
 *
 * Responsibilities:
 *   - Receive payment-provider webhook requests.
 *   - Require provider signature verification.
 *   - Delegate event processing to the payment webhook service.
 *   - Support idempotent event processing.
 *   - Return safe HTTP responses.
 *   - Prevent sensitive payment information from leaking.
 *
 * Security requirements:
 *   - Never trust payment status supplied by the client.
 *   - Never process an event before signature verification.
 *   - Never log secrets, signatures, or complete payment payloads.
 *   - Never assume that a webhook is delivered only once.
 *
 * Architecture:
 *   Express Router
 *       |
 *       v
 *   Payment Webhook Controller
 *       |
 *       v
 *   Payment Webhook Service
 *       |
 *       v
 *   Payment Repository / Database
 *
 * IMPORTANT:
 *   This controller uses dependency injection because the payment provider,
 *   service API, and database implementation must match the actual project.
 *
 *   The injected service must verify the provider signature against the
 *   original raw request body and implement durable event idempotency.
 * =============================================================================
 */

const HTTP_STATUS = Object.freeze({
  OK: 200,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  NOT_FOUND: 404,
  CONFLICT: 409,
  INTERNAL_SERVER_ERROR: 500,
  SERVICE_UNAVAILABLE: 503,
});

const RESPONSE_CODES = Object.freeze({
  ACCEPTED: 'PAYMENT_WEBHOOK_ACCEPTED',
  DUPLICATE: 'PAYMENT_WEBHOOK_DUPLICATE',
  INVALID_REQUEST: 'PAYMENT_WEBHOOK_INVALID_REQUEST',
  INVALID_SIGNATURE: 'PAYMENT_WEBHOOK_INVALID_SIGNATURE',
  PROCESSING_FAILED: 'PAYMENT_WEBHOOK_PROCESSING_FAILED',
  TEMPORARILY_UNAVAILABLE: 'PAYMENT_WEBHOOK_TEMPORARILY_UNAVAILABLE',
});

const MAX_PROVIDER_NAME_LENGTH = 64;
const MAX_EVENT_ID_LENGTH = 255;

/**
 * Create a safe API response.
 *
 * @param {import('express').Response} res
 * @param {number} status
 * @param {string} code
 * @param {string} message
 * @param {object} [data]
 * @returns {import('express').Response}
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
 * Normalize and validate provider identifiers.
 *
 * @param {unknown} value
 * @returns {string|null}
 */
function normalizeProvider(value) {
  if (typeof value !== 'string') {
    return null;
  }

  const provider = value.trim().toLowerCase();

  if (
    !provider ||
    provider.length > MAX_PROVIDER_NAME_LENGTH ||
    !/^[a-z0-9_-]+$/.test(provider)
  ) {
    return null;
  }

  return provider;
}

/**
 * Validate a webhook event identifier.
 *
 * @param {unknown} value
 * @returns {string|null}
 */
function normalizeEventId(value) {
  if (typeof value !== 'string') {
    return null;
  }

  const eventId = value.trim();

  if (
    !eventId ||
    eventId.length > MAX_EVENT_ID_LENGTH ||
    /[\u0000-\u001f\u007f]/.test(eventId)
  ) {
    return null;
  }

  return eventId;
}

/**
 * Determine whether the incoming request contains its original raw body.
 *
 * The raw body must be captured by the application's JSON/body-parser
 * configuration before JSON parsing.
 *
 * @param {import('express').Request} req
 * @returns {Buffer|null}
 */
function getRawBody(req) {
  const rawBody = req.rawBody;

  if (Buffer.isBuffer(rawBody) && rawBody.length > 0) {
    return rawBody;
  }

  if (Buffer.isBuffer(req.body) && req.body.length > 0) {
    return req.body;
  }

  return null;
}

/**
 * Create the payment webhook controller.
 *
 * Required service contract:
 *
 * paymentWebhookService.verifySignature({
 *   provider,
 *   headers,
 *   rawBody,
 *   request
 * })
 *
 * paymentWebhookService.processEvent({
 *   provider,
 *   event,
 *   eventId,
 *   requestId
 * })
 *
 * The service must:
 *   - Verify provider-specific signatures securely.
 *   - Reject invalid signatures.
 *   - Validate provider event structure.
 *   - Persist events using a unique provider + event ID constraint.
 *   - Process events transactionally.
 *   - Prevent duplicate payment state transitions.
 *   - Verify payment amounts, currency, and reference identifiers.
 *
 * @param {object} dependencies
 * @param {object} dependencies.paymentWebhookService
 * @param {object} [dependencies.logger]
 * @returns {object}
 */
function createPaymentWebhookController({
  paymentWebhookService,
  logger = console,
} = {}) {
  if (
    !paymentWebhookService ||
    typeof paymentWebhookService.verifySignature !== 'function' ||
    typeof paymentWebhookService.processEvent !== 'function'
  ) {
    throw new TypeError(
      'A paymentWebhookService with verifySignature() and processEvent() is required.'
    );
  }

  /**
   * Handle an incoming payment-provider webhook.
   *
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   * @param {import('express').NextFunction} next
   */
  async function handleWebhook(req, res, next) {
    try {
      const provider = normalizeProvider(
        req.params?.provider
      );

      if (!provider) {
        return sendResponse(
          res,
          HTTP_STATUS.BAD_REQUEST,
          RESPONSE_CODES.INVALID_REQUEST,
          'Invalid payment provider.'
        );
      }

      const rawBody = getRawBody(req);

      if (!rawBody) {
        return sendResponse(
          res,
          HTTP_STATUS.BAD_REQUEST,
          RESPONSE_CODES.INVALID_REQUEST,
          'Original webhook request body is required.'
        );
      }

      if (
        !req.body ||
        typeof req.body !== 'object' ||
        Array.isArray(req.body) ||
        Buffer.isBuffer(req.body)
      ) {
        return sendResponse(
          res,
          HTTP_STATUS.BAD_REQUEST,
          RESPONSE_CODES.INVALID_REQUEST,
          'Invalid webhook payload.'
        );
      }

      /**
       * Verify the signature before processing any event.
       *
       * Provider-specific signature verification belongs in the service.
       * Never replace rawBody with JSON.stringify(req.body).
       */
      let verification;

      try {
        verification =
          await paymentWebhookService.verifySignature({
            provider,
            headers: req.headers,
            rawBody,
            request: req,
          });
      } catch (error) {
        logger.warn?.('[PaymentWebhook] Signature verification failed.', {
          provider,
          requestId: req.id,
        });

        return sendResponse(
          res,
          HTTP_STATUS.UNAUTHORIZED,
          RESPONSE_CODES.INVALID_SIGNATURE,
          'Webhook signature verification failed.'
        );
      }

      if (
        verification !== true &&
        verification?.valid !== true
      ) {
        return sendResponse(
          res,
          HTTP_STATUS.UNAUTHORIZED,
          RESPONSE_CODES.INVALID_SIGNATURE,
          'Webhook signature verification failed.'
        );
      }

      /**
       * The service must extract and validate the provider event.
       * The controller does not assume a universal event payload structure.
       */
      const event =
        verification?.event ??
        req.body;

      if (
        !event ||
        typeof event !== 'object' ||
        Array.isArray(event)
      ) {
        return sendResponse(
          res,
          HTTP_STATUS.BAD_REQUEST,
          RESPONSE_CODES.INVALID_REQUEST,
          'Invalid payment event.'
        );
      }

      const eventId = normalizeEventId(
        verification?.eventId ??
        event.id ??
        event.event_id
      );

      if (!eventId) {
        return sendResponse(
          res,
          HTTP_STATUS.BAD_REQUEST,
          RESPONSE_CODES.INVALID_REQUEST,
          'A valid webhook event identifier is required.'
        );
      }

      /**
       * Process the verified event.
       *
       * The service must implement durable idempotency. An in-memory
       * duplicate check is insufficient for production deployments.
       */
      const result =
        await paymentWebhookService.processEvent({
          provider,
          event,
          eventId,
          requestId: req.id ?? null,
        });

      if (!result || typeof result !== 'object') {
        throw new TypeError(
          'Payment webhook service returned an invalid result.'
        );
      }

      if (result.duplicate === true) {
        return sendResponse(
          res,
          HTTP_STATUS.OK,
          RESPONSE_CODES.DUPLICATE,
          'Webhook event was already processed.',
          {
            eventId,
            duplicate: true,
          }
        );
      }

      if (result.accepted === false) {
        if (result.retryable === true) {
          return sendResponse(
            res,
            HTTP_STATUS.SERVICE_UNAVAILABLE,
            RESPONSE_CODES.TEMPORARILY_UNAVAILABLE,
            'Webhook processing is temporarily unavailable.'
          );
        }

        return sendResponse(
          res,
          HTTP_STATUS.BAD_REQUEST,
          RESPONSE_CODES.INVALID_REQUEST,
          'Webhook event could not be accepted.'
        );
      }

      logger.info?.('[PaymentWebhook] Event accepted.', {
        provider,
        eventId,
        requestId: req.id,
      });

      return sendResponse(
        res,
        HTTP_STATUS.OK,
        RESPONSE_CODES.ACCEPTED,
        'Webhook event accepted.',
        {
          eventId,
          duplicate: false,
        }
      );
    } catch (error) {
      /**
       * Unexpected failures should reach the application's centralized
       * error handler. Do not expose internal exception messages.
       */
      logger.error?.('[PaymentWebhook] Processing failed.', {
        requestId: req.id,
        errorName: error?.name ?? 'UnknownError',
      });

      if (typeof next === 'function') {
        return next(error);
      }

      return sendResponse(
        res,
        HTTP_STATUS.INTERNAL_SERVER_ERROR,
        RESPONSE_CODES.PROCESSING_FAILED,
        'Unable to process payment webhook.'
      );
    }
  }

  return Object.freeze({
    handleWebhook,
  });
}

export {
  HTTP_STATUS,
  RESPONSE_CODES,
  createPaymentWebhookController,
  normalizeProvider,
  normalizeEventId,
};

export default createPaymentWebhookController;
