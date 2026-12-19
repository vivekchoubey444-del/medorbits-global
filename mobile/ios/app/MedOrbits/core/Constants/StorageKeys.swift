//
//  StorageKeys.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//  Platform: iOS
//  Framework: Capacitor
//

import Foundation

enum StorageKeys {

    // MARK: - Authentication

    enum Authentication {
        static let accessToken = "com.medorbits.auth.accessToken"
        static let refreshToken = "com.medorbits.auth.refreshToken"
        static let tokenExpiry = "com.medorbits.auth.tokenExpiry"
        static let userID = "com.medorbits.auth.userID"
        static let isAuthenticated = "com.medorbits.auth.isAuthenticated"
        static let lastLoginDate = "com.medorbits.auth.lastLoginDate"
    }

    // MARK: - User Profile

    enum User {
        static let profile = "com.medorbits.user.profile"
        static let fullName = "com.medorbits.user.fullName"
        static let email = "com.medorbits.user.email"
        static let phone = "com.medorbits.user.phone"
        static let profileImageURL = "com.medorbits.user.profileImageURL"
        static let preferredLanguage = "com.medorbits.user.preferredLanguage"
    }

    // MARK: - Application Preferences

    enum Preferences {
        static let onboardingCompleted = "com.medorbits.preferences.onboardingCompleted"
        static let theme = "com.medorbits.preferences.theme"
        static let language = "com.medorbits.preferences.language"
        static let notificationsEnabled = "com.medorbits.preferences.notificationsEnabled"
        static let biometricEnabled = "com.medorbits.preferences.biometricEnabled"
        static let analyticsConsent = "com.medorbits.preferences.analyticsConsent"
    }

    // MARK: - Application State

    enum Application {
        static let lastSelectedTab = "com.medorbits.application.lastSelectedTab"
        static let lastSyncDate = "com.medorbits.application.lastSyncDate"
        static let pendingDeepLink = "com.medorbits.application.pendingDeepLink"
        static let installationID = "com.medorbits.application.installationID"
        static let appReviewRequested = "com.medorbits.application.appReviewRequested"
    }

    // MARK: - Admissions

    enum Admissions {
        static let selectedCourse = "com.medorbits.admissions.selectedCourse"
        static let selectedCollege = "com.medorbits.admissions.selectedCollege"
        static let selectedUniversity = "com.medorbits.admissions.selectedUniversity"
        static let applicationDraft = "com.medorbits.admissions.applicationDraft"
        static let counsellingPreference = "com.medorbits.admissions.counsellingPreference"
    }

    // MARK: - Notifications

    enum Notifications {
        static let deviceToken = "com.medorbits.notifications.deviceToken"
        static let lastReadNotification = "com.medorbits.notifications.lastReadNotification"
        static let unreadCount = "com.medorbits.notifications.unreadCount"
    }

    // MARK: - Cache

    enum Cache {
        static let userProfile = "com.medorbits.cache.userProfile"
        static let dashboard = "com.medorbits.cache.dashboard"
        static let courses = "com.medorbits.cache.courses"
        static let colleges = "com.medorbits.cache.colleges"
        static let universities = "com.medorbits.cache.universities"
        static let scholarships = "com.medorbits.cache.scholarships"
        static let expiryPrefix = "com.medorbits.cache.expiry."
    }

    // MARK: - Security

    enum Security {
        static let keychainService = "com.medorbits.app"
        static let accessGroup = "com.medorbits.app.shared"
        static let biometricPromptEnabled = "com.medorbits.security.biometricPromptEnabled"
    }

    // MARK: - Storage Policy

    enum Policy {
        /// Store non-sensitive preferences only in UserDefaults.
        static let sensitiveDataUsesKeychain = true

        /// Do not persist authentication tokens in UserDefaults.
        static let tokensUseKeychain = true

        static let defaultCacheExpiry: TimeInterval = 15 * 60
        static let maximumCacheExpiry: TimeInterval = 24 * 60 * 60
    }
}
