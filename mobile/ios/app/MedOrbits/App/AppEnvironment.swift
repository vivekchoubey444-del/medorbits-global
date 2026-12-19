//
//  AppEnvironment.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//  Platform: iOS
//  Framework: Capacitor
//

import Foundation
import Observation

@MainActor
@Observable
final class AppEnvironment {

    // MARK: - Environment

    enum Mode: String, CaseIterable {
        case development
        case staging
        case production

        var displayName: String {
            rawValue.capitalized
        }

        var isProduction: Bool {
            self == .production
        }
    }

    // MARK: - Configuration

    let mode: Mode
    let configuration: Configuration

    private(set) var isInitialized = false
    private(set) var initializationError: Error?

    // MARK: - Initialization

    init(
        mode: Mode? = nil,
        configuration: Configuration? = nil
    ) {
        let resolvedMode = mode ?? Self.defaultMode

        self.mode = resolvedMode
        self.configuration = configuration
            ?? Configuration(mode: resolvedMode)
    }

    // MARK: - Default Environment

    static var defaultMode: Mode {
        switch AppConfiguration.environment {
        case .development:
            return .development
        case .staging:
            return .staging
        case .production:
            return .production
        }
    }

    // MARK: - Initialization

    func initialize() async throws {
        guard !isInitialized else {
            return
        }

        do {
            try configuration.validate()
            isInitialized = true
            initializationError = nil
        } catch {
            initializationError = error
            throw error
        }
    }

    // MARK: - Environment Status

    var isDevelopment: Bool {
        mode == .development
    }

    var isStaging: Bool {
        mode == .staging
    }

    var isProduction: Bool {
        mode == .production
    }
}

// MARK: - Environment Configuration

extension AppEnvironment {

    struct Configuration {

        let mode: Mode
        let applicationName: String
        let apiBaseURL: URL

        let requestTimeout: TimeInterval
        let uploadTimeout: TimeInterval

        let enablesLogging: Bool
        let enablesAnalytics: Bool
        let enablesCrashReporting: Bool

        init(
            mode: Mode,
            applicationName: String = AppConfiguration.appName,
            apiBaseURL: URL? = try? AppConfiguration.apiBaseURL,
            requestTimeout: TimeInterval =
                AppConfiguration.requestTimeout,
            uploadTimeout: TimeInterval =
                AppConfiguration.uploadTimeout
        ) {
            self.mode = mode
            self.applicationName = applicationName
            self.apiBaseURL = apiBaseURL ?? URL(
                string: "https://invalid.invalid"
            )!

            self.requestTimeout = requestTimeout
            self.uploadTimeout = uploadTimeout

            self.enablesLogging = mode != .production
            self.enablesAnalytics = mode != .development
            self.enablesCrashReporting = mode != .development
        }

        func validate() throws {
            guard !applicationName.isEmpty else {
                throw EnvironmentError.invalidApplicationName
            }

            guard requestTimeout > 0,
                  uploadTimeout > 0 else {
                throw EnvironmentError.invalidTimeout
            }

            guard
                let scheme = apiBaseURL.scheme?.lowercased(),
                ["https", "http"].contains(scheme),
                apiBaseURL.host != nil
            else {
                throw EnvironmentError.invalidAPIURL
            }

            if mode.isProduction && scheme != "https" {
                throw EnvironmentError.insecureProductionConnection
            }
        }
    }
}

// MARK: - Environment Errors

enum EnvironmentError: LocalizedError {

    case invalidApplicationName
    case invalidAPIURL
    case invalidTimeout
    case insecureProductionConnection

    var errorDescription: String? {
        switch self {
        case .invalidApplicationName:
            return "Invalid application name."
        case .invalidAPIURL:
            return "Invalid API base URL."
        case .invalidTimeout:
            return "Network timeout must be positive."
        case .insecureProductionConnection:
            return "Production requires HTTPS."
        }
    }
}
