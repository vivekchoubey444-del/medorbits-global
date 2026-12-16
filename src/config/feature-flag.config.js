/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: src/config/feature-flag.config.js
 * Version: 3.2.2
 *
 * Purpose:
 *   Centralized feature flag management for frontend functionality.
 *
 * Features:
 *   - Environment-based feature overrides.
 *   - Feature dependency validation.
 *   - Role-based interface visibility.
 *   - Feature availability utilities.
 *   - Development and production configuration.
 *
 * Security:
 *   - Frontend flags are not authorization controls.
 *   - Restricted operations must be validated by the backend.
 *   - Never expose secrets or private configuration values here.
 * =============================================================================
 */

// =============================================================================
// ENVIRONMENT
// =============================================================================

const ENV = import.meta.env ?? {};

const IS_DEVELOPMENT = ENV.DEV === true;
const IS_PRODUCTION = ENV.PROD === true;

const parseBoolean = (value, fallback = false) => {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }

  if (typeof value === 'boolean') {
    return value;
  }

  return String(value).trim().toLowerCase() === 'true';
};

// =============================================================================
// ENVIRONMENT PROFILES
// =============================================================================

export const FEATURE_ENVIRONMENTS = Object.freeze({
  DEVELOPMENT: 'development',
  TEST: 'test',
  STAGING: 'staging',
  PRODUCTION: 'production'
});

export const CURRENT_FEATURE_ENVIRONMENT =
  ENV.MODE || (IS_PRODUCTION ? 'production' : 'development');

// =============================================================================
// FEATURE FLAG DEFINITIONS
// =============================================================================

const FEATURE_DEFINITIONS = {
  // ---------------------------------------------------------------------------
  // CORE PLATFORM
  // ---------------------------------------------------------------------------

  platform: {
    enabled: true,
    description: 'Core MedOrbits platform functionality.',
    category: 'core',
    critical: true
  },

  publicWebsite: {
    enabled: true,
    description: 'Public website and informational pages.',
    category: 'core'
  },

  responsiveNavigation: {
    enabled: true,
    description: 'Responsive navigation and mobile menus.',
    category: 'core'
  },

  globalSearch: {
    enabled: true,
    description: 'Global platform search.',
    category: 'core'
  },

  // ---------------------------------------------------------------------------
  // AUTHENTICATION
  // ---------------------------------------------------------------------------

  authentication: {
    enabled: parseBoolean(ENV.VITE_FEATURE_AUTHENTICATION, true),
    description: 'User authentication.',
    category: 'security',
    critical: true
  },

  userRegistration: {
    enabled: parseBoolean(ENV.VITE_FEATURE_USER_REGISTRATION, true),
    description: 'New user registration.',
    category: 'security',
    requires: ['authentication']
  },

  studentPortal: {
    enabled: parseBoolean(ENV.VITE_FEATURE_STUDENT_PORTAL, true),
    description: 'Student dashboard and portal.',
    category: 'education',
    requires: ['authentication']
  },

  parentPortal: {
    enabled: parseBoolean(ENV.VITE_FEATURE_PARENT_PORTAL, true),
    description: 'Parent dashboard and student progress access.',
    category: 'education',
    requires: ['authentication']
  },

  adminPortal: {
    enabled: parseBoolean(ENV.VITE_FEATURE_ADMIN_PORTAL, true),
    description: 'Administrative dashboard interface.',
    category: 'administration',
    requires: ['authentication']
  },

  // ---------------------------------------------------------------------------
  // EDUCATION AND ADMISSIONS
  // ---------------------------------------------------------------------------

  courseDirectory: {
    enabled: true,
    description: 'Course listings and course information.',
    category: 'education'
  },

  collegeDirectory: {
    enabled: true,
    description: 'Medical and educational college directory.',
    category: 'education'
  },

  universityDirectory: {
    enabled: true,
    description: 'University directory.',
    category: 'education'
  },

  medicalAdmissions: {
    enabled: true,
    description: 'Medical admissions information.',
    category: 'admissions'
  },

  neetUGAdmissions: {
    enabled: true,
    description: 'NEET UG admission information.',
    category: 'admissions',
    requires: ['medicalAdmissions']
  },

  neetPGAdmissions: {
    enabled: true,
    description: 'NEET PG admission information.',
    category: 'admissions',
    requires: ['medicalAdmissions']
  },

  counsellingGuidance: {
    enabled: true,
    description: 'Admission counselling and guidance.',
    category: 'admissions',
    requires: ['medicalAdmissions']
  },

  admissionApplications: {
    enabled: true,
    description: 'Online admission application workflows.',
    category: 'admissions',
    requires: ['authentication']
  },

  seatMatrix: {
    enabled: true,
    description: 'Admission seat matrix information.',
    category: 'admissions'
  },

  cutoffExplorer: {
    enabled: true,
    description: 'Admission cutoff information and comparisons.',
    category: 'admissions'
  },

  // ---------------------------------------------------------------------------
  // STUDENT SERVICES
  // ---------------------------------------------------------------------------

  documentManagement: {
    enabled: true,
    description: 'Student document management.',
    category: 'student-services',
    requires: ['authentication']
  },

  applicationTracking: {
    enabled: true,
    description: 'Admission application tracking.',
    category: 'student-services',
    requires: ['authentication', 'admissionApplications']
  },

  scholarshipServices: {
    enabled: true,
    description: 'Scholarship information and services.',
    category: 'student-services'
  },

  hostelServices: {
    enabled: true,
    description: 'Student hostel information.',
    category: 'student-services'
  },

  // ---------------------------------------------------------------------------
  // CAREER AND RECRUITMENT
  // ---------------------------------------------------------------------------

  careerGuidance: {
    enabled: true,
    description: 'Career guidance and planning.',
    category: 'career'
  },

  jobAssistance: {
    enabled: true,
    description: 'Job assistance services.',
    category: 'career',
    requires: ['careerGuidance']
  },

  jobPortal: {
    enabled: true,
    description: 'Job listings and opportunities.',
    category: 'career'
  },

  recruitmentServices: {
    enabled: true,
    description: 'Recruitment and hiring services.',
    category: 'career',
    requires: ['jobPortal']
  },

  resumeBuilder: {
    enabled: true,
    description: 'Resume creation and management.',
    category: 'career',
    requires: ['authentication']
  },

  // ---------------------------------------------------------------------------
  // AI AND AUTOMATION
  // ---------------------------------------------------------------------------

  aiAssistant: {
    enabled: parseBoolean(ENV.VITE_FEATURE_AI_ASSISTANT, false),
    description: 'AI-powered platform assistant.',
    category: 'ai'
  },

  aiAdmissionGuidance: {
    enabled: parseBoolean(ENV.VITE_FEATURE_AI_ADMISSION_GUIDANCE, false),
    description: 'AI-assisted admission guidance.',
    category: 'ai',
    requires: ['aiAssistant']
  },

  aiCareerGuidance: {
    enabled: parseBoolean(ENV.VITE_FEATURE_AI_CAREER_GUIDANCE, false),
    description: 'AI-assisted career guidance.',
    category: 'ai',
    requires: ['aiAssistant']
  },

  aiDocumentAnalysis: {
    enabled: parseBoolean(ENV.VITE_FEATURE_AI_DOCUMENT_ANALYSIS, false),
    description: 'AI-assisted document analysis.',
    category: 'ai',
    requires: ['aiAssistant', 'documentManagement']
  },

  // ---------------------------------------------------------------------------
  // COMMUNICATION
  // ---------------------------------------------------------------------------

  notifications: {
    enabled: true,
    description: 'Platform notifications.',
    category: 'communication',
    requires: ['authentication']
  },

  emailNotifications: {
    enabled: true,
    description: 'Email notification interface.',
    category: 'communication'
  },

  liveChat: {
    enabled: parseBoolean(ENV.VITE_FEATURE_LIVE_CHAT, false),
    description: 'Live customer support chat.',
    category: 'communication'
  },

  supportCentre: {
    enabled: true,
    description: 'Help centre and support resources.',
    category: 'communication'
  },

  // ---------------------------------------------------------------------------
  // PAYMENTS
  // ---------------------------------------------------------------------------

  onlinePayments: {
    enabled: parseBoolean(ENV.VITE_FEATURE_ONLINE_PAYMENTS, false),
    description: 'Online payment interface.',
    category: 'payments',
    requires: ['authentication']
  },

  subscriptionServices: {
    enabled: parseBoolean(ENV.VITE_FEATURE_SUBSCRIPTIONS, false),
    description: 'Subscription management interface.',
    category: 'payments',
    requires: ['authentication', 'onlinePayments']
  },

  // ---------------------------------------------------------------------------
  // ANALYTICS AND REPORTING
  // ---------------------------------------------------------------------------

  analytics: {
    enabled: parseBoolean(ENV.VITE_FEATURE_ANALYTICS, false),
    description: 'Platform analytics interface.',
    category: 'analytics'
  },

  reporting: {
    enabled: true,
    description: 'Platform reporting interface.',
    category: 'analytics',
    requires: ['authentication']
  },

  // ---------------------------------------------------------------------------
  // INTERNATIONALIZATION
  // ---------------------------------------------------------------------------

  multilingual: {
    enabled: true,
    description: 'Multilingual interface.',
    category: 'localization'
  },

  languageSelector: {
    enabled: true,
    description: 'Language selection interface.',
    category: 'localization',
    requires: ['multilingual']
  },

  // ---------------------------------------------------------------------------
  // PLATFORM EXPERIENCE
  // ---------------------------------------------------------------------------

  darkMode: {
    enabled: true,
    description: 'Dark appearance mode.',
    category: 'interface'
  },

  accessibilityTools: {
    enabled: true,
    description: 'Accessibility interface features.',
    category: 'interface'
  },

  offlineMode: {
    enabled: true,
    description: 'Offline-compatible interface.',
    category: 'interface'
  },

  progressiveWebApp: {
    enabled: true,
    description: 'Progressive Web App functionality.',
    category: 'interface'
  }
};

// =============================================================================
// ENVIRONMENT OVERRIDES
// =============================================================================

const ENVIRONMENT_OVERRIDES = {
  development: {
    analytics: false
  },

  test: {
    analytics: false,
    liveChat: false,
    onlinePayments: false,
    subscriptionServices: false
  },

  staging: {
    analytics: true
  },

  production: {
    analytics: parseBoolean(ENV.VITE_FEATURE_ANALYTICS, false)
  }
};

// =============================================================================
// FEATURE FLAG RESOLUTION
// =============================================================================

const resolveFeatureFlags = () => {
  const flags = {};

  const overrides =
    ENVIRONMENT_OVERRIDES[CURRENT_FEATURE_ENVIRONMENT] ?? {};

  for (const [name, definition] of Object.entries(FEATURE_DEFINITIONS)) {
    const environmentOverride = overrides[name];

    flags[name] = Object.freeze({
      ...definition,
      enabled:
        environmentOverride !== undefined
          ? environmentOverride
          : definition.enabled
    });
  }

  return Object.freeze(flags);
};

export const FEATURE_FLAGS = resolveFeatureFlags();

// =============================================================================
// FEATURE FLAG VALIDATION
// =============================================================================

export const validateFeatureFlags = () => {
  const errors = [];

  for (const [name, definition] of Object.entries(FEATURE_FLAGS)) {
    if (!Array.isArray(definition.requires)) {
      continue;
    }

    for (const dependency of definition.requires) {
      if (!FEATURE_FLAGS[dependency]) {
        errors.push(
          `Feature "${name}" requires unknown feature "${dependency}".`
        );
      }
    }
  }

  return Object.freeze({
    valid: errors.length === 0,
    errors: Object.freeze(errors)
  });
};

// =============================================================================
// FEATURE UTILITIES
// =============================================================================

export const isFeatureEnabled = (featureName) => {
  const feature = FEATURE_FLAGS[featureName];

  if (!feature || feature.enabled !== true) {
    return false;
  }

  if (Array.isArray(feature.requires)) {
    return feature.requires.every((dependency) =>
      isFeatureEnabled(dependency)
    );
  }

  return true;
};

export const getFeatureDefinition = (featureName) => {
  return FEATURE_FLAGS[featureName] ?? null;
};

export const getEnabledFeatures = () => {
  return Object.keys(FEATURE_FLAGS).filter(isFeatureEnabled);
};

export const getDisabledFeatures = () => {
  return Object.keys(FEATURE_FLAGS).filter(
    (featureName) => !isFeatureEnabled(featureName)
  );
};

export const getFeaturesByCategory = (category) => {
  return Object.entries(FEATURE_FLAGS)
    .filter(([, feature]) => feature.category === category)
    .map(([name, feature]) => ({
      name,
      ...feature,
      enabled: isFeatureEnabled(name)
    }));
};

export const getFeatureCategories = () => {
  return [
    ...new Set(
      Object.values(FEATURE_FLAGS).map(
        (feature) => feature.category
      )
    )
  ];
};

// =============================================================================
// ROLE-BASED FEATURE VISIBILITY
//
// These rules control UI visibility only.
// The backend must enforce access permissions.
// =============================================================================

export const ROLE_FEATURE_ACCESS = Object.freeze({
  super_admin: Object.freeze(['*']),

  admin: Object.freeze(['*']),

  admission_counsellor: Object.freeze([
    'studentPortal',
    'collegeDirectory',
    'universityDirectory',
    'medicalAdmissions',
    'counsellingGuidance',
    'admissionApplications',
    'seatMatrix',
    'cutoffExplorer',
    'documentManagement',
    'applicationTracking',
    'scholarshipServices',
    'notifications',
    'supportCentre'
  ]),

  counsellor: Object.freeze([
    'studentPortal',
    'collegeDirectory',
    'universityDirectory',
    'medicalAdmissions',
    'counsellingGuidance',
    'seatMatrix',
    'cutoffExplorer',
    'scholarshipServices',
    'notifications',
    'supportCentre'
  ]),

  recruiter: Object.freeze([
    'careerGuidance',
    'jobAssistance',
    'jobPortal',
    'recruitmentServices',
    'resumeBuilder',
    'notifications'
  ]),

  student: Object.freeze([
    'studentPortal',
    'courseDirectory',
    'collegeDirectory',
    'universityDirectory',
    'medicalAdmissions',
    'neetUGAdmissions',
    'neetPGAdmissions',
    'counsellingGuidance',
    'admissionApplications',
    'seatMatrix',
    'cutoffExplorer',
    'documentManagement',
    'applicationTracking',
    'scholarshipServices',
    'hostelServices',
    'careerGuidance',
    'jobAssistance',
    'jobPortal',
    'resumeBuilder',
    'notifications',
    'supportCentre'
  ]),

  parent: Object.freeze([
    'parentPortal',
    'courseDirectory',
    'collegeDirectory',
    'universityDirectory',
    'medicalAdmissions',
    'counsellingGuidance',
    'scholarshipServices',
    'notifications',
    'supportCentre'
  ]),

  institution: Object.freeze([
    'collegeDirectory',
    'universityDirectory',
    'medicalAdmissions',
    'seatMatrix',
    'cutoffExplorer',
    'notifications'
  ]),

  employer: Object.freeze([
    'jobPortal',
    'recruitmentServices',
    'notifications'
  ]),

  guest: Object.freeze([
    'publicWebsite',
    'globalSearch',
    'courseDirectory',
    'collegeDirectory',
    'universityDirectory',
    'medicalAdmissions',
    'neetUGAdmissions',
    'neetPGAdmissions',
    'seatMatrix',
    'cutoffExplorer',
    'scholarshipServices',
    'careerGuidance',
    'jobPortal',
    'supportCentre'
  ])
});

export const isFeatureAvailableForRole = (
  featureName,
  role
) => {
  if (!isFeatureEnabled(featureName)) {
    return false;
  }

  if (typeof role !== 'string') {
    return false;
  }

  const normalizedRole = role.trim().toLowerCase();

  const allowedFeatures = ROLE_FEATURE_ACCESS[normalizedRole];

  if (!allowedFeatures) {
    return false;
  }

  return (
    allowedFeatures.includes('*') ||
    allowedFeatures.includes(featureName)
  );
};

// =============================================================================
// COMPLETE FEATURE CONFIGURATION
// =============================================================================

export const FEATURE_FLAG_CONFIG = Object.freeze({
  environment: CURRENT_FEATURE_ENVIRONMENT,
  environments: FEATURE_ENVIRONMENTS,
  flags: FEATURE_FLAGS,
  roleAccess: ROLE_FEATURE_ACCESS
});

export default FEATURE_FLAG_CONFIG;
