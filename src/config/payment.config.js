/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: /src/config/payment.config.js
 * Version: 3.2.2
 *
 * PURPOSE
 *   - Centralized payment configuration.
 *   - Payment gateway integration contracts.
 *   - Supported payment methods and currencies.
 *   - Transaction and refund status definitions.
 *   - Checkout validation and request utilities.
 *
 * SECURITY
 *   - No gateway secret keys or private credentials.
 *   - No direct database access.
 *   - No client-side payment verification.
 *   - All payment operations must be verified by the backend.
 * =============================================================================
 */

import { getApiUrl } from './api.config.js';
import { IS_DEVELOPMENT, IS_PRODUCTION } from './environment.config.js';

/* ---------------------------------------------------------------------------
 * Payment identity
 * ------------------------------------------------------------------------- */

export const PAYMENT_IDENTITY = Object.freeze({
  name: 'MedOrbits Global Payment Service',
  version: '3.2.2',
  integration: 'backend-managed',
  currency: 'INR',
  locale: 'en-IN',
  timezone: 'Asia/Kolkata',
});

/* ---------------------------------------------------------------------------
 * Payment gateway configuration
 * ------------------------------------------------------------------------- */

export const PAYMENT_GATEWAYS = Object.freeze({
  RAZORPAY: 'razorpay',
  CASHFREE: 'cashfree',
  STRIPE: 'stripe',
  PAYU: 'payu',
  MANUAL: 'manual',
});

export const PAYMENT_GATEWAY_CONFIG = Object.freeze({
  activeGateway: String(
    import.meta.env?.VITE_PAYMENT_GATEWAY || 'razorpay'
  ).trim().toLowerCase(),

  enabledGateways: Object.freeze(
    String(
      import.meta.env?.VITE_ENABLED_PAYMENT_GATEWAYS || 'razorpay'
    )
      .split(',')
      .map((gateway) => gateway.trim().toLowerCase())
      .filter(Boolean)
  ),

  mode: IS_PRODUCTION ? 'live' : 'test',

  publicKey: import.meta.env?.VITE_PAYMENT_PUBLIC_KEY || '',

  credentialsLocation: 'server-environment',

  exposeSecretKeys: false,
  exposeWebhookSecrets: false,
  exposePrivateCredentials: false,
});

/* ---------------------------------------------------------------------------
 * Payment API endpoints
 *
 * These are proposed backend route contracts.
 * Match them against the actual Express routes before integration.
 * ------------------------------------------------------------------------- */

const PAYMENT_API_BASE = '/payments';

export const PAYMENT_ENDPOINTS = Object.freeze({
  base: PAYMENT_API_BASE,

  createOrder: `${PAYMENT_API_BASE}/orders`,
  getOrder: `${PAYMENT_API_BASE}/orders`,

  initiate: `${PAYMENT_API_BASE}/initiate`,
  verify: `${PAYMENT_API_BASE}/verify`,

  transaction: `${PAYMENT_API_BASE}/transactions`,
  transactionStatus: `${PAYMENT_API_BASE}/transactions/status`,

  history: `${PAYMENT_API_BASE}/history`,
  receipt: `${PAYMENT_API_BASE}/receipt`,

  refund: `${PAYMENT_API_BASE}/refunds`,
  refundStatus: `${PAYMENT_API_BASE}/refunds/status`,

  methods: `${PAYMENT_API_BASE}/methods`,
  gatewayStatus: `${PAYMENT_API_BASE}/gateway/status`,

  webhook: `${PAYMENT_API_BASE}/webhooks`,
});

export const PAYMENT_API_CONFIG = Object.freeze({
  baseUrl: getApiUrl(PAYMENT_API_BASE),

  timeout: 45000,

  withCredentials: true,

  headers: Object.freeze({
    Accept: 'application/json',
    'Content-Type': 'application/json',
  }),

  retry: Object.freeze({
    enabled: false,
    attempts: 0,
  }),
});

/* ---------------------------------------------------------------------------
 * Currency configuration
 * ------------------------------------------------------------------------- */

export const PAYMENT_CURRENCIES = Object.freeze({
  INR: Object.freeze({
    code: 'INR',
    name: 'Indian Rupee',
    symbol: '₹',
    locale: 'en-IN',
    decimals: 2,
  }),

  USD: Object.freeze({
    code: 'USD',
    name: 'US Dollar',
    symbol: '$',
    locale: 'en-US',
    decimals: 2,
  }),

  EUR: Object.freeze({
    code: 'EUR',
    name: 'Euro',
    symbol: '€',
    locale: 'de-DE',
    decimals: 2,
  }),

  GBP: Object.freeze({
    code: 'GBP',
    name: 'British Pound',
    symbol: '£',
    locale: 'en-GB',
    decimals: 2,
  }),
});

export const PAYMENT_CURRENCY_CONFIG = Object.freeze({
  defaultCurrency: 'INR',

  supportedCurrencies: Object.freeze([
    'INR',
    'USD',
    'EUR',
    'GBP',
  ]),

  currencyConversion: {
    enabled: false,
    provider: 'backend-managed',
  },
});

/* ---------------------------------------------------------------------------
 * Payment methods
 * ------------------------------------------------------------------------- */

export const PAYMENT_METHODS = Object.freeze({
  UPI: 'upi',
  CARD: 'card',
  NET_BANKING: 'netbanking',
  WALLET: 'wallet',
  EMI: 'emi',
  BANK_TRANSFER: 'bank_transfer',
  QR: 'qr',
});

export const PAYMENT_METHOD_CONFIG = Object.freeze({
  enabledMethods: Object.freeze([
    PAYMENT_METHODS.UPI,
    PAYMENT_METHODS.CARD,
    PAYMENT_METHODS.NET_BANKING,
    PAYMENT_METHODS.WALLET,
    PAYMENT_METHODS.EMI,
  ]),

  requireGatewaySupport: true,

  allowManualPayment: false,

  allowCashPayment: false,
});

/* ---------------------------------------------------------------------------
 * Payment categories
 * ------------------------------------------------------------------------- */

export const PAYMENT_CATEGORIES = Object.freeze({
  ADMISSION: 'admission',
  COUNSELLING: 'counselling',
  APPLICATION: 'application',
  REGISTRATION: 'registration',
  CONSULTANCY: 'consultancy',
  DOCUMENTATION: 'documentation',
  EDUCATION: 'education',
  COURSE: 'course',
  HOSTEL: 'hostel',
  SERVICE: 'service',
  SUBSCRIPTION: 'subscription',
  OTHER: 'other',
});

/* ---------------------------------------------------------------------------
 * Payment status definitions
 * ------------------------------------------------------------------------- */

export const PAYMENT_STATUS = Object.freeze({
  CREATED: 'created',
  PENDING: 'pending',
  INITIATED: 'initiated',
  PROCESSING: 'processing',

  AUTHORIZED: 'authorized',
  CAPTURED: 'captured',
  SUCCESS: 'success',

  FAILED: 'failed',
  CANCELLED: 'cancelled',
  EXPIRED: 'expired',

  REFUND_PENDING: 'refund_pending',
  PARTIALLY_REFUNDED: 'partially_refunded',
  REFUNDED: 'refunded',
  DISPUTED: 'disputed',
});

export const PAYMENT_STATUS_GROUPS = Object.freeze({
  pending: Object.freeze([
    PAYMENT_STATUS.CREATED,
    PAYMENT_STATUS.PENDING,
    PAYMENT_STATUS.INITIATED,
    PAYMENT_STATUS.PROCESSING,
    PAYMENT_STATUS.AUTHORIZED,
  ]),

  successful: Object.freeze([
    PAYMENT_STATUS.CAPTURED,
    PAYMENT_STATUS.SUCCESS,
  ]),

  unsuccessful: Object.freeze([
    PAYMENT_STATUS.FAILED,
    PAYMENT_STATUS.CANCELLED,
    PAYMENT_STATUS.EXPIRED,
  ]),

  refunded: Object.freeze([
    PAYMENT_STATUS.REFUND_PENDING,
    PAYMENT_STATUS.PARTIALLY_REFUNDED,
    PAYMENT_STATUS.REFUNDED,
  ]),
});

/* ---------------------------------------------------------------------------
 * Refund configuration
 * ------------------------------------------------------------------------- */

export const REFUND_STATUS = Object.freeze({
  REQUESTED: 'requested',
  PENDING: 'pending',
  PROCESSING: 'processing',
  PROCESSED: 'processed',
  FAILED: 'failed',
  REJECTED: 'rejected',
});

export const PAYMENT_REFUND_CONFIG = Object.freeze({
  enabled: true,

  automaticRefund: false,

  partialRefund: true,

  requireBackendApproval: true,

  requireReason: true,

  processingMode: 'backend-managed',

  statuses: REFUND_STATUS,
});

/* ---------------------------------------------------------------------------
 * Checkout and transaction limits
 * ------------------------------------------------------------------------- */

export const PAYMENT_LIMITS = Object.freeze({
  minimumAmount: 1,

  maximumAmount: 1000000,

  maximumDescriptionLength: 250,

  maximumReceiptLength: 40,

  orderExpiryMinutes: 30,

  checkoutTimeoutMilliseconds: 60000,

  historyPageSize: 20,

  maximumHistoryPageSize: 100,
});

/* ---------------------------------------------------------------------------
 * Payment validation
 * ------------------------------------------------------------------------- */

export const PAYMENT_VALIDATION = Object.freeze({
  amount: Object.freeze({
    minimum: PAYMENT_LIMITS.minimumAmount,
    maximum: PAYMENT_LIMITS.maximumAmount,
    integerMinorUnits: true,
  }),

  currency: Object.freeze({
    required: true,
    supported: PAYMENT_CURRENCY_CONFIG.supportedCurrencies,
  }),

  category: Object.freeze({
    required: true,
    supported: Object.values(PAYMENT_CATEGORIES),
  }),

  description: Object.freeze({
    required: true,
    maxLength: PAYMENT_LIMITS.maximumDescriptionLength,
  }),

  idempotency: Object.freeze({
    requiredForOrderCreation: true,
    generatedBy: 'client-crypto-random-uuid',
  }),
});

/* ---------------------------------------------------------------------------
 * Payment security
 * ------------------------------------------------------------------------- */

export const PAYMENT_SECURITY_CONFIG = Object.freeze({
  requireAuthentication: true,

  requireBackendOrderCreation: true,

  requireBackendPaymentVerification: true,

  requireGatewaySignatureVerification: true,

  requireWebhookSignatureVerification: true,

  requireWebhookIdempotency: true,

  requireIdempotencyKey: true,

  requireCSRFProtection: true,

  requireHTTPSInProduction: true,

  preventClientSideAmountTrust: true,

  preventClientSidePaymentApproval: true,

  preventClientSideRefundProcessing: true,

  exposeGatewaySecretKey: false,

  exposeWebhookSecret: false,

  exposeDatabaseCredentials: false,

  pciSensitiveDataStorage: false,
});

/* ---------------------------------------------------------------------------
 * Receipt configuration
 * ------------------------------------------------------------------------- */

export const PAYMENT_RECEIPT_CONFIG = Object.freeze({
  enabled: true,

  format: 'pdf',

  downloadable: true,

  requireSuccessfulPayment: true,

  includeTransactionId: true,

  includeOrderId: true,

  includePaymentDate: true,

  includeCurrency: true,

  generatedBy: 'backend',
});

/* ---------------------------------------------------------------------------
 * Payment messages
 * ------------------------------------------------------------------------- */

export const PAYMENT_MESSAGES = Object.freeze({
  PAYMENT_CREATED: 'Payment order created successfully.',
  PAYMENT_PENDING: 'Your payment is being processed.',
  PAYMENT_SUCCESS: 'Payment completed successfully.',
  PAYMENT_FAILED: 'Payment could not be completed.',
  PAYMENT_CANCELLED: 'Payment was cancelled.',
  PAYMENT_EXPIRED: 'Payment session has expired.',

  INVALID_AMOUNT: 'Enter a valid payment amount.',
  INVALID_CURRENCY: 'Selected currency is not supported.',
  INVALID_CATEGORY: 'Selected payment category is invalid.',

  VERIFICATION_PENDING: 'Payment verification is pending.',
  VERIFICATION_FAILED: 'Payment verification failed.',

  REFUND_REQUESTED: 'Refund request submitted successfully.',
  REFUND_PENDING: 'Your refund is being processed.',
  REFUND_FAILED: 'Unable to process the refund request.',

  GATEWAY_UNAVAILABLE: 'Payment gateway is currently unavailable.',
  AUTHENTICATION_REQUIRED: 'Please sign in to continue with payment.',
});

/* ---------------------------------------------------------------------------
 * Payment utilities
 * ------------------------------------------------------------------------- */

export const isSupportedGateway = (gateway) =>
  Object.values(PAYMENT_GATEWAYS).includes(
    String(gateway).trim().toLowerCase()
  ) &&
  PAYMENT_GATEWAY_CONFIG.enabledGateways.includes(
    String(gateway).trim().toLowerCase()
  );

export const isSupportedCurrency = (currency) =>
  PAYMENT_CURRENCY_CONFIG.supportedCurrencies.includes(
    String(currency).trim().toUpperCase()
  );

export const isSupportedPaymentMethod = (method) =>
  PAYMENT_METHOD_CONFIG.enabledMethods.includes(
    String(method).trim().toLowerCase()
  );

export const isPaymentCategory = (category) =>
  Object.values(PAYMENT_CATEGORIES).includes(category);

export const isPaymentStatus = (status) =>
  Object.values(PAYMENT_STATUS).includes(status);

export const isSuccessfulPayment = (status) =>
  PAYMENT_STATUS_GROUPS.successful.includes(status);

export const isPendingPayment = (status) =>
  PAYMENT_STATUS_GROUPS.pending.includes(status);

export const isFailedPayment = (status) =>
  PAYMENT_STATUS_GROUPS.unsuccessful.includes(status);

/* ---------------------------------------------------------------------------
 * Amount utilities
 * ------------------------------------------------------------------------- */

export const validatePaymentAmount = (amount) => {
  const parsed = Number(amount);

  if (!Number.isFinite(parsed)) {
    return {
      valid: false,
      amount: null,
      reason: 'Payment amount must be a valid number.',
    };
  }

  if (
    parsed < PAYMENT_LIMITS.minimumAmount ||
    parsed > PAYMENT_LIMITS.maximumAmount
  ) {
    return {
      valid: false,
      amount: parsed,
      reason: 'Payment amount is outside the permitted range.',
    };
  }

  return {
    valid: true,
    amount: Math.round(parsed * 100) / 100,
    reason: null,
  };
};

export const toMinorUnits = (amount, currency = 'INR') => {
  const validation = validatePaymentAmount(amount);

  if (!validation.valid || !isSupportedCurrency(currency)) {
    throw new TypeError('Invalid payment amount or currency.');
  }

  const decimals = PAYMENT_CURRENCIES[currency.toUpperCase()].decimals;

  return Math.round(
    validation.amount * (10 ** decimals)
  );
};

export const formatPaymentAmount = (
  amount,
  currency = PAYMENT_CURRENCY_CONFIG.defaultCurrency
) => {
  const normalizedCurrency = String(currency).toUpperCase();

  if (!isSupportedCurrency(normalizedCurrency)) {
    throw new TypeError(`Unsupported currency: ${currency}`);
  }

  const numericAmount = Number(amount);

  if (!Number.isFinite(numericAmount)) {
    throw new TypeError('Invalid payment amount.');
  }

  const config = PAYMENT_CURRENCIES[normalizedCurrency];

  return new Intl.NumberFormat(config.locale, {
    style: 'currency',
    currency: config.code,
    minimumFractionDigits: config.decimals,
    maximumFractionDigits: config.decimals,
  }).format(numericAmount);
};

/* ---------------------------------------------------------------------------
 * Payment request utilities
 * ------------------------------------------------------------------------- */

export const getPaymentEndpoint = (action) => {
  if (
    typeof action !== 'string' ||
    !Object.hasOwn(PAYMENT_ENDPOINTS, action)
  ) {
    return null;
  }

  return PAYMENT_ENDPOINTS[action];
};

export const getPaymentUrl = (action) => {
  const endpoint = getPaymentEndpoint(action);

  return endpoint ? getApiUrl(endpoint) : null;
};

export const createPaymentRequestConfig = (
  action,
  options = {}
) => {
  const endpoint = getPaymentEndpoint(action);

  if (!endpoint) {
    throw new Error(`Unknown payment action: ${action}`);
  }

  return {
    url: getApiUrl(endpoint),

    method: options.method || 'POST',

    timeout: PAYMENT_API_CONFIG.timeout,

    withCredentials: true,

    headers: {
      ...PAYMENT_API_CONFIG.headers,
      ...(options.headers || {}),
    },

    ...(options.data !== undefined
      ? { data: options.data }
      : {}),
  };
};

/* ---------------------------------------------------------------------------
 * Checkout payload utility
 *
 * Amount and currency must still be independently calculated and validated
 * by the backend. This function only prepares a frontend request payload.
 * ------------------------------------------------------------------------- */

export const createCheckoutPayload = ({
  amount,
  currency = PAYMENT_CURRENCY_CONFIG.defaultCurrency,
  category,
  description,
  referenceId = null,
}) => {
  const amountValidation = validatePaymentAmount(amount);

  if (!amountValidation.valid) {
    throw new TypeError(amountValidation.reason);
  }

  if (!isSupportedCurrency(currency)) {
    throw new TypeError('Unsupported payment currency.');
  }

  if (!isPaymentCategory(category)) {
    throw new TypeError('Invalid payment category.');
  }

  if (
    typeof description !== 'string' ||
    !description.trim() ||
    description.trim().length >
      PAYMENT_LIMITS.maximumDescriptionLength
  ) {
    throw new TypeError('Invalid payment description.');
  }

  if (
    referenceId !== null &&
    (
      typeof referenceId !== 'string' ||
      referenceId.length > 128
    )
  ) {
    throw new TypeError('Invalid payment reference.');
  }

  return Object.freeze({
    amount: amountValidation.amount,
    currency: currency.toUpperCase(),
    category,
    description: description.trim(),
    referenceId,
  });
};

/* ---------------------------------------------------------------------------
 * Payment configuration validation
 * ------------------------------------------------------------------------- */

export const validatePaymentConfig = () => {
  const errors = [];
  const warnings = [];

  if (!isSupportedGateway(PAYMENT_GATEWAY_CONFIG.activeGateway)) {
    errors.push('Active payment gateway is not enabled.');
  }

  if (
    !isSupportedCurrency(
      PAYMENT_CURRENCY_CONFIG.defaultCurrency
    )
  ) {
    errors.push('Default payment currency is unsupported.');
  }

  if (
    PAYMENT_LIMITS.minimumAmount <= 0 ||
    PAYMENT_LIMITS.maximumAmount <= PAYMENT_LIMITS.minimumAmount
  ) {
    errors.push('Invalid payment amount limits.');
  }

  if (
    IS_PRODUCTION &&
    PAYMENT_GATEWAY_CONFIG.mode !== 'live'
  ) {
    warnings.push(
      'Production environment is not configured for live gateway mode.'
    );
  }

  if (
    IS_DEVELOPMENT &&
    PAYMENT_GATEWAY_CONFIG.mode === 'live'
  ) {
    warnings.push(
      'Live payment gateway mode is active in development.'
    );
  }

  if (
    PAYMENT_GATEWAY_CONFIG.activeGateway === 'razorpay' &&
    !PAYMENT_GATEWAY_CONFIG.publicKey
  ) {
    warnings.push(
      'Razorpay public key is not configured.'
    );
  }

  return Object.freeze({
    valid: errors.length === 0,
    errors: Object.freeze(errors),
    warnings: Object.freeze(warnings),
  });
};

/* ---------------------------------------------------------------------------
 * Central payment configuration
 * ------------------------------------------------------------------------- */

export const PAYMENT_CONFIG = Object.freeze({
  identity: PAYMENT_IDENTITY,

  gateways: PAYMENT_GATEWAYS,
  gateway: PAYMENT_GATEWAY_CONFIG,

  api: PAYMENT_API_CONFIG,
  endpoints: PAYMENT_ENDPOINTS,

  currencies: PAYMENT_CURRENCIES,
  currency: PAYMENT_CURRENCY_CONFIG,

  methods: PAYMENT_METHODS,
  methodConfig: PAYMENT_METHOD_CONFIG,

  categories: PAYMENT_CATEGORIES,

  statuses: PAYMENT_STATUS,
  statusGroups: PAYMENT_STATUS_GROUPS,

  refunds: PAYMENT_REFUND_CONFIG,

  limits: PAYMENT_LIMITS,
  validation: PAYMENT_VALIDATION,

  security: PAYMENT_SECURITY_CONFIG,
  receipts: PAYMENT_RECEIPT_CONFIG,

  messages: PAYMENT_MESSAGES,

  isSupportedGateway,
  isSupportedCurrency,
  isSupportedPaymentMethod,
  isPaymentCategory,
  isPaymentStatus,
  isSuccessfulPayment,
  isPendingPayment,
  isFailedPayment,

  validateAmount: validatePaymentAmount,
  toMinorUnits,
  formatAmount: formatPaymentAmount,

  getEndpoint: getPaymentEndpoint,
  getUrl: getPaymentUrl,
  createRequestConfig: createPaymentRequestConfig,
  createCheckoutPayload,

  validate: validatePaymentConfig,
});

export default PAYMENT_CONFIG;
