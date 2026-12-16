/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: src/config/ai.config.js
 * Version: 3.2.2
 *
 * Purpose:
 *   Centralized frontend AI configuration.
 *
 * Features:
 *   - AI assistant configuration.
 *   - Admission and NEET guidance.
 *   - Career guidance.
 *   - Document analysis.
 *   - AI request and response policies.
 *   - Privacy and safety settings.
 *   - Backend API integration.
 *
 * Security:
 *   - No AI provider API keys in frontend code.
 *   - No direct provider connections from the browser.
 *   - All AI requests must pass through the backend.
 *   - Sensitive student information must be handled securely.
 * =============================================================================
 */

import { API_ENDPOINTS } from './api.config.js';
import { isFeatureEnabled } from './feature-flag.config.js';

// =============================================================================
// ENVIRONMENT
// =============================================================================

const ENV = import.meta.env ?? {};

const getBoolean = (value, fallback = false) => {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }

  return String(value).trim().toLowerCase() === 'true';
};

const getNumber = (value, fallback, minimum = 0) => {
  const parsed = Number(value);

  return Number.isFinite(parsed) && parsed >= minimum
    ? parsed
    : fallback;
};

// =============================================================================
// AI PROVIDER
// =============================================================================

export const AI_PROVIDER_CONFIG = Object.freeze({
  provider: 'backend-managed',

  directProviderAccess: false,

  endpoint: API_ENDPOINTS.ai.base,

  assistantEndpoint: API_ENDPOINTS.ai.assistant,

  admissionEndpoint: API_ENDPOINTS.ai.guidance,

  providerApiKeyInFrontend: false,

  modelSelection: 'backend-managed',

  exposeModelIdentifiers: false
});

// =============================================================================
// GLOBAL AI SETTINGS
// =============================================================================

export const AI_CONFIG = Object.freeze({
  enabled: getBoolean(
    ENV.VITE_AI_ENABLED,
    false
  ),

  application: 'MedOrbits Global',

  environment: ENV.MODE || 'development',

  defaultLanguage: 'en',

  streaming: getBoolean(
    ENV.VITE_AI_STREAMING_ENABLED,
    false
  ),

  conversationHistory: true,

  persistConversations: false,

  allowGuestRequests: false,

  requireAuthentication: true,

  showDisclaimer: true,

  humanReviewAvailable: true
});

// =============================================================================
// AI FEATURES
// =============================================================================

export const AI_FEATURES = Object.freeze({
  assistant: Object.freeze({
    enabled: getBoolean(
      ENV.VITE_AI_ASSISTANT_ENABLED,
      false
    ),

    featureFlag: 'aiAssistant',

    endpoint: API_ENDPOINTS.ai.assistant,

    description: 'AI-powered general platform assistance.'
  }),

  admissionGuidance: Object.freeze({
    enabled: getBoolean(
      ENV.VITE_AI_ADMISSION_GUIDANCE_ENABLED,
      false
    ),

    featureFlag: 'aiAdmissionGuidance',

    endpoint: API_ENDPOINTS.ai.guidance,

    description: 'AI-assisted education and admission guidance.'
  }),

  careerGuidance: Object.freeze({
    enabled: getBoolean(
      ENV.VITE_AI_CAREER_GUIDANCE_ENABLED,
      false
    ),

    featureFlag: 'aiCareerGuidance',

    endpoint: API_ENDPOINTS.ai.guidance,

    description: 'AI-assisted career planning and guidance.'
  }),

  documentAnalysis: Object.freeze({
    enabled: getBoolean(
      ENV.VITE_AI_DOCUMENT_ANALYSIS_ENABLED,
      false
    ),

    featureFlag: 'aiDocumentAnalysis',

    endpoint: API_ENDPOINTS.ai.assistant,

    description: 'AI-assisted document analysis.'
  }),

  neetGuidance: Object.freeze({
    enabled: getBoolean(
      ENV.VITE_AI_NEET_GUIDANCE_ENABLED,
      false
    ),

    featureFlag: 'aiAdmissionGuidance',

    endpoint: API_ENDPOINTS.ai.guidance,

    description: 'NEET UG and NEET PG educational guidance.'
  }),

  collegeRecommendations: Object.freeze({
    enabled: getBoolean(
      ENV.VITE_AI_COLLEGE_RECOMMENDATIONS_ENABLED,
      false
    ),

    featureFlag: 'aiAdmissionGuidance',

    endpoint: API_ENDPOINTS.ai.guidance,

    description: 'College discovery and recommendation assistance.'
  }),

  scholarshipGuidance: Object.freeze({
    enabled: getBoolean(
      ENV.VITE_AI_SCHOLARSHIP_GUIDANCE_ENABLED,
      false
    ),

    featureFlag: 'aiAdmissionGuidance',

    endpoint: API_ENDPOINTS.ai.guidance,

    description: 'Scholarship discovery and eligibility guidance.'
  }),

  resumeAssistance: Object.freeze({
    enabled: getBoolean(
      ENV.VITE_AI_RESUME_ASSISTANCE_ENABLED,
      false
    ),

    featureFlag: 'aiCareerGuidance',

    endpoint: API_ENDPOINTS.ai.guidance,

    description: 'Resume writing and career document assistance.'
  })
});

// =============================================================================
// AI REQUEST CONFIGURATION
// =============================================================================

export const AI_REQUEST_CONFIG = Object.freeze({
  method: 'POST',

  timeout: getNumber(
    ENV.VITE_AI_TIMEOUT,
    60000,
    1000
  ),

  maxRetries: getNumber(
    ENV.VITE_AI_MAX_RETRIES,
    1,
    0
  ),

  retryDelay: getNumber(
    ENV.VITE_AI_RETRY_DELAY,
    1000,
    0
  ),

  maxInputCharacters: getNumber(
    ENV.VITE_AI_MAX_INPUT_CHARACTERS,
    12000,
    100
  ),

  maxConversationMessages: getNumber(
    ENV.VITE_AI_MAX_HISTORY_MESSAGES,
    20,
    1
  ),

  maxAttachments: getNumber(
    ENV.VITE_AI_MAX_ATTACHMENTS,
    3,
    0
  ),

  credentials: 'include',

  cache: 'no-store'
});

// =============================================================================
// AI RESPONSE CONFIGURATION
// =============================================================================

export const AI_RESPONSE_CONFIG = Object.freeze({
  maxOutputCharacters: getNumber(
    ENV.VITE_AI_MAX_OUTPUT_CHARACTERS,
    20000,
    100
  ),

  allowMarkdown: true,

  allowHtml: false,

  allowExternalLinks: true,

  sanitizeRenderedContent: true,

  showSources: true,

  showConfidenceScore: false,

  showGeneratedTimestamp: true,

  includeDisclaimer: true
});

// =============================================================================
// CONVERSATION CONFIGURATION
// =============================================================================

export const AI_CONVERSATION_CONFIG = Object.freeze({
  enabled: true,

  allowNewConversation: true,

  allowConversationHistory: true,

  persistLocally: false,

  persistRemotely: false,

  allowConversationExport: true,

  allowConversationDeletion: true,

  maximumConversations: 50,

  maximumMessagesPerConversation: 100,

  clearOnLogout: true,

  requireUserConsentForPersistence: true
});

// =============================================================================
// AI LANGUAGE CONFIGURATION
// =============================================================================

export const AI_LANGUAGE_CONFIG = Object.freeze({
  default: 'en',

  autoDetect: true,

  multilingual: true,

  supportedLanguages: Object.freeze([
    'en',
    'hi',
    'bn',
    'as',
    'ne',
    'mr',
    'gu',
    'pa',
    'ur',
    'or',
    'ps',
    'fa',
    'fr',
    'de',
    'es',
    'zh',
    'ar',
    'ru',
    'ka',
    'kk',
    'uz',
    'ky'
  ]),

  preserveUserLanguage: true,

  allowLanguageSwitching: true
});

// =============================================================================
// EDUCATION AND ADMISSION AI
// =============================================================================

export const AI_ADMISSION_CONFIG = Object.freeze({
  enabled: AI_FEATURES.admissionGuidance.enabled,

  domains: Object.freeze([
    'neet-ug',
    'neet-pg',
    'mbbs',
    'bds',
    'bams',
    'bums',
    'medical-counselling',
    'college-admissions',
    'university-admissions',
    'seat-matrix',
    'cutoff-analysis',
    'scholarships'
  ]),

  capabilities: Object.freeze({
    eligibilityExplanation: true,
    counsellingGuidance: true,
    cutoffExplanation: true,
    seatMatrixExplanation: true,
    collegeComparison: true,
    documentChecklist: true,
    scholarshipGuidance: true,
    admissionTimeline: true
  }),

  accuracy: Object.freeze({
    requireOfficialSourceVerification: true,

    identifyUnverifiedInformation: true,

    neverInventCutoffs: true,

    neverInventSeatAvailability: true,

    neverGuaranteeAdmission: true,

    verifyApplicableAdmissionYear: true,

    distinguishOfficialRulesFromGeneralGuidance: true
  }),

  disclaimer:
    'Admission eligibility, cutoffs, seat availability and counselling rules must be verified against the applicable official notifications.'
});

// =============================================================================
// CAREER AI
// =============================================================================

export const AI_CAREER_CONFIG = Object.freeze({
  enabled: AI_FEATURES.careerGuidance.enabled,

  capabilities: Object.freeze({
    careerPlanning: true,
    courseRecommendations: true,
    resumeAssistance: true,
    interviewPreparation: true,
    skillDevelopment: true,
    jobSearchGuidance: true,
    recruitmentGuidance: true
  }),

  jobRecommendations: Object.freeze({
    enabled: true,

    requireVerifiedListings: true,

    showEligibilityRequirements: true,

    showApplicationDeadlines: true,

    neverGuaranteeEmployment: true
  }),

  disclaimer:
    'Career and employment recommendations are informational and do not guarantee job placement.'
});

// =============================================================================
// DOCUMENT ANALYSIS
// =============================================================================

export const AI_DOCUMENT_CONFIG = Object.freeze({
  enabled: AI_FEATURES.documentAnalysis.enabled,

  maximumDocuments: getNumber(
    ENV.VITE_AI_MAX_DOCUMENTS,
    3,
    1
  ),

  maximumDocumentSize: getNumber(
    ENV.VITE_AI_MAX_DOCUMENT_SIZE,
    5 * 1024 * 1024,
    1024
  ),

  acceptedTypes: Object.freeze([
    'application/pdf',
    'image/jpeg',
    'image/png'
  ]),

  acceptedExtensions: Object.freeze([
    '.pdf',
    '.jpg',
    '.jpeg',
    '.png'
  ]),

  capabilities: Object.freeze({
    textExtraction: true,
    documentClassification: true,
    informationSummarization: true,
    missingFieldDetection: true,
    documentChecklistAssistance: true
  }),

  security: Object.freeze({
    requireAuthentication: true,
    requireUserConsent: true,
    malwareScanningRequired: true,
    storeOriginalDocument: false,
    exposeDocumentUrl: false,
    logDocumentContents: false
  })
});

// =============================================================================
// AI PRIVACY AND SECURITY
// =============================================================================

export const AI_SECURITY_CONFIG = Object.freeze({
  requireAuthentication: true,

  requireUserConsent: true,

  allowAnonymousPersonalData: false,

  exposeApiKeys: false,

  exposeProviderCredentials: false,

  exposeInternalPrompts: false,

  logPersonalInformation: false,

  logDocumentContents: false,

  maskSensitiveInformation: true,

  sanitizeUserInput: true,

  validateBackendResponse: true,

  enforceServerSideRateLimits: true,

  requireBackendAuthorization: true,

  preventClientSideProviderCalls: true,

  externalDataSharingRequiresConsent: true
});

// =============================================================================
// AI SAFETY CONFIGURATION
// =============================================================================

export const AI_SAFETY_CONFIG = Object.freeze({
  enabled: true,

  medicalAdvice: Object.freeze({
    provideDiagnosis: false,

    prescribeMedication: false,

    replaceMedicalProfessionals: false,

    recommendEmergencyCareWhenAppropriate: true
  }),

  educationAdvice: Object.freeze({
    guaranteeAdmission: false,

    fabricateOfficialNotifications: false,

    fabricateCounsellingResults: false,

    distinguishEstimatedAndOfficialData: true
  }),

  financialAdvice: Object.freeze({
    guaranteeFinancialReturns: false,

    guaranteeScholarshipApproval: false
  }),

  employmentAdvice: Object.freeze({
    guaranteeEmployment: false,

    fabricateJobVacancies: false
  }),

  humanReview: Object.freeze({
    available: true,

    requiredForHighImpactDecisions: true
  })
});

// =============================================================================
// AI RATE LIMIT CONFIGURATION
//
// These are frontend usability limits, not security enforcement.
// Actual rate limits must be implemented by the backend.
// =============================================================================

export const AI_RATE_LIMIT_CONFIG = Object.freeze({
  enabled: true,

  maximumRequestsPerMinute: getNumber(
    ENV.VITE_AI_MAX_REQUESTS_PER_MINUTE,
    10,
    1
  ),

  maximumRequestsPerSession: getNumber(
    ENV.VITE_AI_MAX_REQUESTS_PER_SESSION,
    100,
    1
  ),

  showLimitWarning: true,

  backendEnforcementRequired: true
});

// =============================================================================
// AI ERROR MESSAGES
// =============================================================================

export const AI_ERROR_MESSAGES = Object.freeze({
  disabled: 'AI services are currently unavailable.',

  authenticationRequired: 'Please sign in to use this AI service.',

  consentRequired: 'Please provide consent before using this AI feature.',

  requestFailed: 'The AI request could not be completed.',

  timeout: 'The AI service took too long to respond.',

  rateLimited: 'You have reached the AI request limit. Please try again later.',

  invalidResponse: 'The AI service returned an invalid response.',

  unsupportedLanguage: 'The selected language is not supported.',

  unsupportedDocument: 'This document format is not supported.',

  documentTooLarge: 'The document exceeds the permitted size.',

  safetyRestricted: 'This request cannot be processed by the AI service.',

  networkError: 'Unable to connect to the AI service.'
});

// =============================================================================
// FEATURE AVAILABILITY
// =============================================================================

export const isAIEnabled = () => {
  return (
    AI_CONFIG.enabled &&
    isFeatureEnabled('aiAssistant')
  );
};

export const isAIFeatureEnabled = (featureName) => {
  const feature = AI_FEATURES[featureName];

  if (!feature || feature.enabled !== true) {
    return false;
  }

  return (
    isAIEnabled() &&
    isFeatureEnabled(feature.featureFlag)
  );
};

export const getEnabledAIFeatures = () => {
  return Object.keys(AI_FEATURES).filter(
    isAIFeatureEnabled
  );
};

export const getAIFeatureConfig = (featureName) => {
  return AI_FEATURES[featureName] ?? null;
};

// =============================================================================
// LANGUAGE UTILITIES
// =============================================================================

export const isSupportedAILanguage = (language) => {
  return (
    typeof language === 'string' &&
    AI_LANGUAGE_CONFIG.supportedLanguages.includes(
      language.trim().toLowerCase()
    )
  );
};

// =============================================================================
// REQUEST VALIDATION
// =============================================================================

export const validateAIRequest = ({
  message,
  feature = 'assistant',
  authenticated = false,
  consentGiven = false
} = {}) => {
  const errors = [];

  if (!isAIEnabled()) {
    errors.push(AI_ERROR_MESSAGES.disabled);
  }

  if (!isAIFeatureEnabled(feature)) {
    errors.push(AI_ERROR_MESSAGES.disabled);
  }

  if (
    AI_SECURITY_CONFIG.requireAuthentication &&
    !authenticated
  ) {
    errors.push(AI_ERROR_MESSAGES.authenticationRequired);
  }

  if (
    AI_SECURITY_CONFIG.requireUserConsent &&
    !consentGiven
  ) {
    errors.push(AI_ERROR_MESSAGES.consentRequired);
  }

  if (
    typeof message !== 'string' ||
    message.trim().length === 0
  ) {
    errors.push('Please enter a message.');
  } else if (
    message.length > AI_REQUEST_CONFIG.maxInputCharacters
  ) {
    errors.push('The message exceeds the permitted length.');
  }

  return Object.freeze({
    valid: errors.length === 0,
    errors: Object.freeze(errors)
  });
};

// =============================================================================
// AI REQUEST CONFIGURATION FACTORY
// =============================================================================

export const createAIRequestConfig = ({
  feature = 'assistant',
  message,
  conversationId = null,
  language = AI_LANGUAGE_CONFIG.default,
  consentGiven = false,
  signal
} = {}) => {
  const validation = validateAIRequest({
    message,
    feature,
    authenticated: true,
    consentGiven
  });

  if (!validation.valid) {
    const error = new Error(
      validation.errors.join(' ')
    );

    error.code = 'AI_REQUEST_VALIDATION_FAILED';
    error.validation = validation;

    throw error;
  }

  if (!isSupportedAILanguage(language)) {
    throw new Error(
      AI_ERROR_MESSAGES.unsupportedLanguage
    );
  }

  const featureConfig = AI_FEATURES[feature];

  return Object.freeze({
    url: featureConfig.endpoint,

    method: 'POST',

    credentials: AI_REQUEST_CONFIG.credentials,

    cache: AI_REQUEST_CONFIG.cache,

    headers: Object.freeze({
      Accept: 'application/json',
      'Content-Type': 'application/json'
    }),

    body: Object.freeze({
      feature,
      message: message.trim(),
      conversationId,
      language
    }),

    signal
  });
};

// =============================================================================
// COMPLETE AI CONFIGURATION
// =============================================================================

export const AI_SETTINGS = Object.freeze({
  provider: AI_PROVIDER_CONFIG,
  global: AI_CONFIG,
  features: AI_FEATURES,
  request: AI_REQUEST_CONFIG,
  response: AI_RESPONSE_CONFIG,
  conversation: AI_CONVERSATION_CONFIG,
  language: AI_LANGUAGE_CONFIG,
  admission: AI_ADMISSION_CONFIG,
  career: AI_CAREER_CONFIG,
  documents: AI_DOCUMENT_CONFIG,
  security: AI_SECURITY_CONFIG,
  safety: AI_SAFETY_CONFIG,
  rateLimit: AI_RATE_LIMIT_CONFIG,
  errors: AI_ERROR_MESSAGES
});

// =============================================================================
// DEFAULT EXPORT
// =============================================================================

export default AI_SETTINGS;
