//
//  AppConfiguration.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//  Platform: iOS
//  Framework: Capacitor
//

import Foundation

enum AppConfiguration {

    // MARK: - Environment

    enum Environment: String {
        case development
        case staging
        case production

        var isProduction: Bool {
            self == .production
        }
    }

    // MARK: - Errors

    enum ConfigurationError: LocalizedError {
        case missingValue(String)
        case invalidEnvironment
        case invalidAPIURL
        case insecureProductionURL

        var errorDescription: String? {
            switch self {
            case .missingValue(let key):
                return "Missing configuration: \(key)"
            case .invalidEnvironment:
                return "Invalid application environment."
            case .invalidAPIURL:
                return "Invalid API base URL."
            case .insecureProductionURL:
                return "Production requires HTTPS."
            }
        }
    }

    // MARK: - Build Information

    static let appName =
        Bundle.main.object(forInfoDictionaryKey: "APP_NAME") as? String
        ?? "MedOrbits Global"

    static let version =
        Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String
        ?? "3.2.2"

    static let buildNumber =
        Bundle.main.infoDictionary?["CFBundleVersion"] as? String
        ?? "1"

    static let bundleIdentifier =
        Bundle.main.bundleIdentifier ?? "com.medorbits.app"

    // MARK: - Environment Resolution

    static var environment: Environment {
        guard
            let value = Bundle.main.object(
                forInfoDictionaryKey: "APP_ENVIRONMENT"
            ) as? String,
            let environment = Environment(
                rawValue: value.lowercased()
            )
        else {
            #if DEBUG
            return .development
            #else
            return .production
            #endif
        }

        return environment
    }

    // MARK: - API Configuration

    static var apiBaseURL: URL {
        get throws {
            guard
                let value = Bundle.main.object(
                    forInfoDictionaryKey: "API_BASE_URL"
                ) as? String,
                let url = URL(string: value),
                let scheme = url.scheme?.lowercased(),
                url.host != nil,
                scheme == "https" || scheme == "http"
            else {
                throw ConfigurationError.invalidAPIURL
            }

            if environment.isProduction && scheme != "https" {
                throw ConfigurationError.insecureProductionURL
            }

            return url
        }
    }

    static let requestTimeout: TimeInterval = 30

    static let uploadTimeout: TimeInterval = 120

    static let maximumRetryCount = 3

    // MARK: - API Paths

    enum APIPath {
        static let authentication = "/api/auth"
        static let users = "/api/users"
        static let admissions = "/api/admissions"
        static let applications = "/api/applications"
        static let colleges = "/api/colleges"
        static let universities = "/api/universities"
        static let documents = "/api/documents"
        static let payments = "/api/payments"
        static let notifications = "/api/notifications"
        static let scholarships = "/api/scholarships"
        static let jobs = "/api/jobs"
        static let internships = "/api/internships"
    }

    // MARK: - Authentication

    enum Authentication {
        static let accessTokenKey = "medorbits.access_token"
        static let refreshTokenKey = "medorbits.refresh_token"

        static let otpLength = 6
        static let maximumOTPAttempts = 5

        static let biometricAuthenticationEnabled = true
    }

    // MARK: - Upload Limits

    enum Upload {
        static let maximumDocumentSize = 20 * 1024 * 1024
        static let maximumImageSize = 10 * 1024 * 1024

        static let allowedDocumentExtensions: Set<String> = [
            "pdf", "doc", "docx"
        ]

        static let allowedImageExtensions: Set<String> = [
            "jpg", "jpeg", "png", "webp"
        ]
    }

    // MARK: - Pagination

    enum Pagination {
        static let defaultPageSize = 20
        static let maximumPageSize = 100
        static let initialPage = 1
    }

    // MARK: - Feature Flags

    enum Features {
        static let admissions = true
        static let neetCounselling = true
        static let collegeDirectory = true
        static let applications = true
        static let documentManagement = true
        static let subscriptions = true
        static let careerGuidance = true
        static let jobAssistance = true
        static let internships = true
        static let notifications = true
    }

    // MARK: - Diagnostics

    static var debugLoggingEnabled: Bool {
        #if DEBUG
        return true
        #else
        return false
        #endif
    }

    // MARK: - Validation

    static func validate() throws {
        guard
            Bundle.main.object(
                forInfoDictionaryKey: "APP_ENVIRONMENT"
            ) != nil
        else {
            throw ConfigurationError.missingValue(
                "APP_ENVIRONMENT"
            )
        }

        _ = try apiBaseURL
    }
}
