//
//  AppConstants.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//  Platform: iOS
//  Framework: Capacitor
//

import Foundation

enum AppConstants {

    // MARK: - Application

    enum App {
        static let name = "MedOrbits Global"
        static let shortName = "MedOrbits"
        static let version = "3.2.2"
        static let minimumIOSVersion = "16.0"
        static let supportEmail = "support@medorbits.in"
        static let website = "https://medorbits.in"
    }

    // MARK: - Storage

    enum Storage {
        static let onboardingCompleted = "com.medorbits.app.onboarding.completed"
        static let preferredLanguage = "com.medorbits.app.language"
        static let themePreference = "com.medorbits.app.theme"
        static let lastSyncDate = "com.medorbits.app.lastSyncDate"
        static let notificationsEnabled = "com.medorbits.app.notifications.enabled"
    }

    // MARK: - Notifications

    enum NotificationName {
        static let sessionExpired = Notification.Name(
            "com.medorbits.app.sessionExpired"
        )

        static let authenticationChanged = Notification.Name(
            "com.medorbits.app.authenticationChanged"
        )

        static let networkStatusChanged = Notification.Name(
            "com.medorbits.app.networkStatusChanged"
        )

        static let languageChanged = Notification.Name(
            "com.medorbits.app.languageChanged"
        )

        static let logoutRequested = Notification.Name(
            "com.medorbits.app.logoutRequested"
        )
    }

    // MARK: - UI

    enum UI {
        static let animationDuration: TimeInterval = 0.25
        static let standardCornerRadius: CGFloat = 12
        static let cardCornerRadius: CGFloat = 16
        static let buttonCornerRadius: CGFloat = 10
        static let minimumTapTarget: CGFloat = 44
        static let defaultSpacing: CGFloat = 16
        static let compactSpacing: CGFloat = 8
        static let largeSpacing: CGFloat = 24
    }

    // MARK: - Limits

    enum Limits {
        static let maximumUploadSizeMB = 20
        static let maximumProfileImageSizeMB = 5
        static let maximumDocumentCount = 10
        static let maximumSearchLength = 150
        static let minimumPasswordLength = 8
        static let maximumPasswordLength = 128
        static let maximumNameLength = 100
        static let maximumPhoneLength = 15
    }

    // MARK: - Date Formats

    enum DateFormat {
        static let display = "dd MMM yyyy"
        static let dateTime = "dd MMM yyyy, hh:mm a"
        static let api = "yyyy-MM-dd"
        static let time = "hh:mm a"
        static let timestamp = "yyyy-MM-dd'T'HH:mm:ssZ"
    }

    // MARK: - Languages

    enum Language {
        static let defaultCode = "en"

        static let supportedCodes: [String] = [
            "en", "hi", "bn", "as", "ne",
            "mr", "gu", "pa", "ur", "or",
            "ps", "fa", "fr", "de", "es",
            "zh", "ar", "ru", "ka", "kk",
            "uz", "ky"
        ]
    }

    // MARK: - Accessibility

    enum Accessibility {
        static let appIdentifier = "com.medorbits.app"
        static let reduceMotionKey = "UIAccessibilityReduceMotion"
    }

    // MARK: - Security

    enum Security {
        static let keychainService = "com.medorbits.app"
        static let accessTokenKey = "access_token"
        static let refreshTokenKey = "refresh_token"
        static let biometricPreferenceKey = "biometric_enabled"
    }

    // MARK: - Feature Flags

    enum Features {
        static let admissions = true
        static let studentServices = true
        static let careerGuidance = true
        static let notifications = true
        static let documentManagement = true
        static let offlineMode = true
        static let biometricAuthentication = true
    }
}
