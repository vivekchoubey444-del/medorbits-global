/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: src/config/navigation.config.js
 * Version: 3.2.2
 *
 * Purpose:
 *   Centralized navigation and menu configuration.
 *
 * Features:
 *   - Public and authenticated navigation.
 *   - Role-based navigation menus.
 *   - Feature-flag integration.
 *   - Dropdown and nested navigation.
 *   - Mobile navigation configuration.
 *   - Breadcrumb generation.
 *
 * Security:
 *   Frontend navigation visibility is not authorization.
 *   Protected routes and resources must be secured by the backend.
 * =============================================================================
 */

import {
  USER_ROLES,
  normalizeRole
} from './auth.config.js';

import {
  isFeatureEnabled,
  isFeatureAvailableForRole
} from './feature-flag.config.js';

// =============================================================================
// NAVIGATION CONSTANTS
// =============================================================================

export const NAVIGATION_CONFIG = Object.freeze({
  applicationName: 'MedOrbits Global',

  homePath: '/',

  loginPath: '/login',

  dashboardPath: '/dashboard',

  notFoundPath: '/404',

  defaultRole: USER_ROLES.GUEST,

  maxMenuDepth: 3,

  mobileBreakpoint: 768,

  closeMobileMenuOnNavigation: true,

  closeDropdownOnOutsideClick: true,

  closeDropdownOnEscape: true,

  showActiveRoute: true,

  showBreadcrumbs: true
});

// =============================================================================
// NAVIGATION ITEM FACTORY
// =============================================================================

const createItem = ({
  id,
  label,
  path,
  icon = null,
  feature = null,
  children = [],
  roles = null,
  external = false,
  description = null,
  badge = null
}) => Object.freeze({
  id,
  label,
  path,
  icon,
  feature,
  children: Object.freeze(children),
  roles: roles ? Object.freeze(roles) : null,
  external,
  description,
  badge
});

// =============================================================================
// PUBLIC NAVIGATION
// =============================================================================

export const PUBLIC_NAVIGATION = Object.freeze([
  createItem({
    id: 'home',
    label: 'Home',
    path: '/',
    icon: 'house'
  }),

  createItem({
    id: 'about',
    label: 'About Us',
    path: '/about',
    icon: 'info'
  }),

  createItem({
    id: 'education',
    label: 'Education',
    path: null,
    icon: 'graduation-cap',
    children: [
      createItem({
        id: 'courses',
        label: 'Courses',
        path: '/courses',
        icon: 'book-open',
        feature: 'courseDirectory'
      }),

      createItem({
        id: 'colleges',
        label: 'Colleges',
        path: '/colleges',
        icon: 'school',
        feature: 'collegeDirectory'
      }),

      createItem({
        id: 'universities',
        label: 'Universities',
        path: '/universities',
        icon: 'landmark',
        feature: 'universityDirectory'
      })
    ]
  }),

  createItem({
    id: 'admissions',
    label: 'Admissions',
    path: null,
    icon: 'clipboard-list',
    feature: 'medicalAdmissions',
    children: [
      createItem({
        id: 'medical-admissions',
        label: 'Medical Admissions',
        path: '/admissions',
        icon: 'stethoscope',
        feature: 'medicalAdmissions'
      }),

      createItem({
        id: 'neet-ug',
        label: 'NEET UG',
        path: '/admissions/neet-ug',
        icon: 'book-open-check',
        feature: 'neetUGAdmissions'
      }),

      createItem({
        id: 'neet-pg',
        label: 'NEET PG',
        path: '/admissions/neet-pg',
        icon: 'graduation-cap',
        feature: 'neetPGAdmissions'
      }),

      createItem({
        id: 'counselling',
        label: 'Counselling',
        path: '/admissions/counselling',
        icon: 'users',
        feature: 'counsellingGuidance'
      }),

      createItem({
        id: 'seat-matrix',
        label: 'Seat Matrix',
        path: '/admissions/seat-matrix',
        icon: 'grid-3x3',
        feature: 'seatMatrix'
      }),

      createItem({
        id: 'cutoffs',
        label: 'Cutoffs',
        path: '/admissions/cutoffs',
        icon: 'chart-bar',
        feature: 'cutoffExplorer'
      })
    ]
  }),

  createItem({
    id: 'student-services',
    label: 'Student Services',
    path: null,
    icon: 'briefcase',
    children: [
      createItem({
        id: 'scholarships',
        label: 'Scholarships',
        path: '/scholarships',
        icon: 'award',
        feature: 'scholarshipServices'
      }),

      createItem({
        id: 'hostels',
        label: 'Hostels',
        path: '/hostels',
        icon: 'building-2',
        feature: 'hostelServices'
      })
    ]
  }),

  createItem({
    id: 'career',
    label: 'Career',
    path: null,
    icon: 'briefcase-business',
    feature: 'careerGuidance',
    children: [
      createItem({
        id: 'career-guidance',
        label: 'Career Guidance',
        path: '/career',
        icon: 'compass',
        feature: 'careerGuidance'
      }),

      createItem({
        id: 'jobs',
        label: 'Job Opportunities',
        path: '/jobs',
        icon: 'search',
        feature: 'jobPortal'
      }),

      createItem({
        id: 'recruitment',
        label: 'Recruitment',
        path: '/recruitment',
        icon: 'user-search',
        feature: 'recruitmentServices'
      })
    ]
  }),

  createItem({
    id: 'support',
    label: 'Support',
    path: '/help-centre',
    icon: 'circle-help',
    feature: 'supportCentre'
  }),

  createItem({
    id: 'contact',
    label: 'Contact',
    path: '/contact',
    icon: 'mail'
  })
]);

// =============================================================================
// AUTHENTICATED NAVIGATION
// =============================================================================

export const AUTHENTICATED_NAVIGATION = Object.freeze([
  createItem({
    id: 'dashboard',
    label: 'Dashboard',
    path: '/dashboard',
    icon: 'layout-dashboard',
    feature: 'authentication'
  }),

  createItem({
    id: 'profile',
    label: 'My Profile',
    path: '/profile',
    icon: 'user',
    feature: 'authentication'
  }),

  createItem({
    id: 'notifications',
    label: 'Notifications',
    path: '/notifications',
    icon: 'bell',
    feature: 'notifications'
  }),

  createItem({
    id: 'settings',
    label: 'Settings',
    path: '/settings',
    icon: 'settings',
    feature: 'authentication'
  })
]);

// =============================================================================
// STUDENT NAVIGATION
// =============================================================================

export const STUDENT_NAVIGATION = Object.freeze([
  createItem({
    id: 'student-dashboard',
    label: 'Overview',
    path: '/student/dashboard',
    icon: 'layout-dashboard',
    feature: 'studentPortal'
  }),

  createItem({
    id: 'student-applications',
    label: 'My Applications',
    path: '/student/applications',
    icon: 'file-text',
    feature: 'admissionApplications'
  }),

  createItem({
    id: 'student-documents',
    label: 'My Documents',
    path: '/student/documents',
    icon: 'folder',
    feature: 'documentManagement'
  }),

  createItem({
    id: 'student-scholarships',
    label: 'Scholarships',
    path: '/student/scholarships',
    icon: 'award',
    feature: 'scholarshipServices'
  }),

  createItem({
    id: 'student-career',
    label: 'Career Services',
    path: '/student/career',
    icon: 'briefcase-business',
    feature: 'careerGuidance'
  })
]);

// =============================================================================
// PARENT NAVIGATION
// =============================================================================

export const PARENT_NAVIGATION = Object.freeze([
  createItem({
    id: 'parent-dashboard',
    label: 'Overview',
    path: '/parent/dashboard',
    icon: 'layout-dashboard',
    feature: 'parentPortal'
  }),

  createItem({
    id: 'parent-applications',
    label: 'Student Applications',
    path: '/parent/applications',
    icon: 'file-text',
    feature: 'parentPortal'
  }),

  createItem({
    id: 'parent-notifications',
    label: 'Notifications',
    path: '/notifications',
    icon: 'bell',
    feature: 'notifications'
  })
]);

// =============================================================================
// COUNSELLOR NAVIGATION
// =============================================================================

export const COUNSELLOR_NAVIGATION = Object.freeze([
  createItem({
    id: 'counsellor-dashboard',
    label: 'Overview',
    path: '/counsellor/dashboard',
    icon: 'layout-dashboard'
  }),

  createItem({
    id: 'counsellor-students',
    label: 'Students',
    path: '/counsellor/students',
    icon: 'users'
  }),

  createItem({
    id: 'counsellor-applications',
    label: 'Applications',
    path: '/counsellor/applications',
    icon: 'clipboard-list'
  }),

  createItem({
    id: 'counsellor-guidance',
    label: 'Counselling',
    path: '/counsellor/guidance',
    icon: 'messages-square',
    feature: 'counsellingGuidance'
  })
]);

// =============================================================================
// RECRUITER NAVIGATION
// =============================================================================

export const RECRUITER_NAVIGATION = Object.freeze([
  createItem({
    id: 'recruiter-dashboard',
    label: 'Overview',
    path: '/recruiter/dashboard',
    icon: 'layout-dashboard'
  }),

  createItem({
    id: 'recruiter-jobs',
    label: 'Job Listings',
    path: '/recruiter/jobs',
    icon: 'briefcase',
    feature: 'jobPortal'
  }),

  createItem({
    id: 'recruiter-applications',
    label: 'Applications',
    path: '/recruiter/applications',
    icon: 'users'
  })
]);

// =============================================================================
// INSTITUTION NAVIGATION
// =============================================================================

export const INSTITUTION_NAVIGATION = Object.freeze([
  createItem({
    id: 'institution-dashboard',
    label: 'Overview',
    path: '/institution/dashboard',
    icon: 'layout-dashboard'
  }),

  createItem({
    id: 'institution-profile',
    label: 'Institution Profile',
    path: '/institution/profile',
    icon: 'school'
  }),

  createItem({
    id: 'institution-admissions',
    label: 'Admissions',
    path: '/institution/admissions',
    icon: 'clipboard-list'
  })
]);

// =============================================================================
// EMPLOYER NAVIGATION
// =============================================================================

export const EMPLOYER_NAVIGATION = Object.freeze([
  createItem({
    id: 'employer-dashboard',
    label: 'Overview',
    path: '/employer/dashboard',
    icon: 'layout-dashboard'
  }),

  createItem({
    id: 'employer-jobs',
    label: 'Manage Jobs',
    path: '/employer/jobs',
    icon: 'briefcase',
    feature: 'jobPortal'
  }),

  createItem({
    id: 'employer-candidates',
    label: 'Candidates',
    path: '/employer/candidates',
    icon: 'users'
  })
]);

// =============================================================================
// ADMIN NAVIGATION
// =============================================================================

export const ADMIN_NAVIGATION = Object.freeze([
  createItem({
    id: 'admin-dashboard',
    label: 'Overview',
    path: '/admin/dashboard',
    icon: 'layout-dashboard'
  }),

  createItem({
    id: 'admin-users',
    label: 'User Management',
    path: '/admin/users',
    icon: 'users'
  }),

  createItem({
    id: 'admin-admissions',
    label: 'Admissions',
    path: '/admin/admissions',
    icon: 'clipboard-list'
  }),

  createItem({
    id: 'admin-reports',
    label: 'Reports',
    path: '/admin/reports',
    icon: 'chart-no-axes-combined'
  }),

  createItem({
    id: 'admin-settings',
    label: 'System Settings',
    path: '/admin/settings',
    icon: 'settings'
  })
]);

// =============================================================================
// ROLE NAVIGATION MAP
// =============================================================================

export const ROLE_NAVIGATION = Object.freeze({
  [USER_ROLES.SUPER_ADMIN]: ADMIN_NAVIGATION,

  [USER_ROLES.ADMIN]: ADMIN_NAVIGATION,

  [USER_ROLES.ADMISSION_COUNSELLOR]: COUNSELLOR_NAVIGATION,

  [USER_ROLES.COUNSELLOR]: COUNSELLOR_NAVIGATION,

  [USER_ROLES.RECRUITER]: RECRUITER_NAVIGATION,

  [USER_ROLES.STUDENT]: STUDENT_NAVIGATION,

  [USER_ROLES.PARENT]: PARENT_NAVIGATION,

  [USER_ROLES.INSTITUTION]: INSTITUTION_NAVIGATION,

  [USER_ROLES.EMPLOYER]: EMPLOYER_NAVIGATION,

  [USER_ROLES.GUEST]: PUBLIC_NAVIGATION
});

// =============================================================================
// NAVIGATION FILTERING
// =============================================================================

const isItemVisible = (item, role) => {
  if (item.feature && !isFeatureEnabled(item.feature)) {
    return false;
  }

  if (item.roles && !item.roles.includes(role)) {
    return false;
  }

  if (
    role !== USER_ROLES.GUEST &&
    item.feature &&
    !isFeatureAvailableForRole(item.feature, role)
  ) {
    return false;
  }

  return true;
};

const filterNavigationItems = (items, role, depth = 0) => {
  if (depth > NAVIGATION_CONFIG.maxMenuDepth) {
    return [];
  }

  return items
    .filter((item) => isItemVisible(item, role))
    .map((item) => {
      const children = filterNavigationItems(
        item.children,
        role,
        depth + 1
      );

      return {
        ...item,
        children
      };
    })
    .filter((item) => item.path || item.children.length > 0);
};

// =============================================================================
// NAVIGATION UTILITIES
// =============================================================================

export const getNavigationForRole = (role) => {
  const normalizedRole = normalizeRole(role) || USER_ROLES.GUEST;

  const roleNavigation =
    ROLE_NAVIGATION[normalizedRole] ?? PUBLIC_NAVIGATION;

  return filterNavigationItems(
    roleNavigation,
    normalizedRole
  );
};

export const getPublicNavigation = () => {
  return filterNavigationItems(
    PUBLIC_NAVIGATION,
    USER_ROLES.GUEST
  );
};

export const getAuthenticatedNavigation = (role) => {
  const normalizedRole = normalizeRole(role);

  if (!normalizedRole || normalizedRole === USER_ROLES.GUEST) {
    return [];
  }

  return filterNavigationItems(
    AUTHENTICATED_NAVIGATION,
    normalizedRole
  );
};

export const getNavigationItem = (items, id) => {
  if (!Array.isArray(items)) {
    return null;
  }

  for (const item of items) {
    if (item.id === id) {
      return item;
    }

    const nested = getNavigationItem(item.children, id);

    if (nested) {
      return nested;
    }
  }

  return null;
};

export const findNavigationByPath = (items, path) => {
  if (!Array.isArray(items) || typeof path !== 'string') {
    return null;
  }

  for (const item of items) {
    if (item.path === path) {
      return item;
    }

    const nested = findNavigationByPath(
      item.children,
      path
    );

    if (nested) {
      return nested;
    }
  }

  return null;
};

export const isNavigationPathActive = (
  itemPath,
  currentPath,
  exact = false
) => {
  if (!itemPath || !currentPath) {
    return false;
  }

  if (exact) {
    return itemPath === currentPath;
  }

  return (
    currentPath === itemPath ||
    currentPath.startsWith(`${itemPath}/`)
  );
};

// =============================================================================
// BREADCRUMB UTILITIES
// =============================================================================

export const getBreadcrumbs = (currentPath, role) => {
  if (typeof currentPath !== 'string') {
    return [];
  }

  const navigation = getNavigationForRole(role);

  const segments = currentPath
    .split('/')
    .filter(Boolean);

  const breadcrumbs = [
    {
      label: 'Home',
      path: '/',
      id: 'home'
    }
  ];

  let accumulatedPath = '';

  for (const segment of segments) {
    accumulatedPath += `/${segment}`;

    const item = findNavigationByPath(
      navigation,
      accumulatedPath
    );

    breadcrumbs.push({
      id: item?.id ?? segment,
      label: item?.label ?? segment
        .replace(/[-_]/g, ' ')
        .replace(/\b\w/g, (character) => character.toUpperCase()),
      path: accumulatedPath
    });
  }

  return breadcrumbs;
};

// =============================================================================
// MOBILE NAVIGATION
// =============================================================================

export const MOBILE_NAVIGATION_CONFIG = Object.freeze({
  enabled: true,

  breakpoint: NAVIGATION_CONFIG.mobileBreakpoint,

  closeOnNavigation:
    NAVIGATION_CONFIG.closeMobileMenuOnNavigation,

  closeOnOutsideClick: true,

  showBottomNavigation: true,

  bottomNavigationItems: Object.freeze([
    'home',
    'courses',
    'colleges',
    'career',
    'profile'
  ]),

  maximumVisibleItems: 5
});

// =============================================================================
// NAVIGATION VALIDATION
// =============================================================================

export const validateNavigation = () => {
  const errors = [];
  const registeredIds = new Set();

  const inspect = (items, parent = 'root') => {
    for (const item of items) {
      if (!item.id) {
        errors.push(`Navigation item under "${parent}" has no ID.`);
      } else if (registeredIds.has(item.id)) {
        errors.push(`Duplicate navigation ID: "${item.id}".`);
      } else {
        registeredIds.add(item.id);
      }

      if (!item.label) {
        errors.push(`Navigation item "${item.id}" has no label.`);
      }

      if (item.feature && !isFeatureEnabled(item.feature)) {
        // Disabled features are intentionally allowed.
      }

      inspect(item.children ?? [], item.id ?? parent);
    }
  };

  inspect(PUBLIC_NAVIGATION);
  inspect(AUTHENTICATED_NAVIGATION);
  inspect(STUDENT_NAVIGATION);
  inspect(PARENT_NAVIGATION);
  inspect(COUNSELLOR_NAVIGATION);
  inspect(RECRUITER_NAVIGATION);
  inspect(INSTITUTION_NAVIGATION);
  inspect(EMPLOYER_NAVIGATION);
  inspect(ADMIN_NAVIGATION);

  return Object.freeze({
    valid: errors.length === 0,
    errors: Object.freeze(errors)
  });
};

// =============================================================================
// COMPLETE EXPORT
// =============================================================================

export const NAVIGATION_SETTINGS = Object.freeze({
  config: NAVIGATION_CONFIG,
  public: PUBLIC_NAVIGATION,
  authenticated: AUTHENTICATED_NAVIGATION,
  roles: ROLE_NAVIGATION,
  mobile: MOBILE_NAVIGATION_CONFIG
});

export default NAVIGATION_SETTINGS;
