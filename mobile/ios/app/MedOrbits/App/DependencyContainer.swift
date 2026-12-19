//
//  DependencyContainer.swift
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
final class DependencyContainer {

    // MARK: - Configuration

    let configuration: AppEnvironment.Configuration

    // MARK: - Services

    let sessionManager: SessionManaging

    let onboardingStore: OnboardingStoring

    let networkMonitor: NetworkMonitoring

    // MARK: - State

    private(set) var isInitialized = false

    private(set) var initializationError: Error?

    private var initializationTask: Task<Void, Error>?

    // MARK: - Initialization

    init(
        configuration: AppEnvironment.Configuration,
        sessionManager: SessionManaging? = nil,
        onboardingStore: OnboardingStoring? = nil,
        networkMonitor: NetworkMonitoring? = nil
    ) {
        self.configuration = configuration

        self.sessionManager = sessionManager
            ?? DefaultSessionManager()

        self.onboardingStore = onboardingStore
            ?? UserDefaultsOnboardingStore()

        self.networkMonitor = networkMonitor
            ?? NetworkMonitor()
    }

    // MARK: - Setup

    func initialize() async throws {
        if isInitialized {
            return
        }

        if let initializationTask {
            try await initializationTask.value
            return
        }

        let task = Task { @MainActor in
            try configuration.validate()
            try await networkMonitor.startMonitoring()
        }

        initializationTask = task

        do {
            try await task.value
            isInitialized = true
            initializationError = nil
            initializationTask = nil
        } catch {
            initializationError = error
            initializationTask = nil
            throw error
        }
    }

    // MARK: - Environment

    var isDevelopment: Bool {
        configuration.mode == .development
    }

    var isStaging: Bool {
        configuration.mode == .staging
    }

    var isProduction: Bool {
        configuration.mode == .production
    }

    // MARK: - Reset

    func resetInitializationState() {
        initializationTask?.cancel()
        initializationTask = nil
        initializationError = nil
        isInitialized = false
    }
}

// MARK: - Session Protocol

@MainActor
protocol SessionManaging {
    func restoreSession() async throws -> Bool
    func clearSession() async throws
}

// MARK: - Onboarding Protocol

@MainActor
protocol OnboardingStoring {
    var hasCompletedOnboarding: Bool { get }
    func markCompleted()
}

// MARK: - Network Monitoring Protocol

@MainActor
protocol NetworkMonitoring: AnyObject {
    var isConnected: Bool { get }
    func startMonitoring() async throws
}

// MARK: - Onboarding Storage

@MainActor
final class UserDefaultsOnboardingStore: OnboardingStoring {

    private let defaults: UserDefaults

    private let storageKey =
        "com.medorbits.app.onboarding.completed"

    init(defaults: UserDefaults = .standard) {
        self.defaults = defaults
    }

    var hasCompletedOnboarding: Bool {
        defaults.bool(forKey: storageKey)
    }

    func markCompleted() {
        defaults.set(true, forKey: storageKey)
    }
}

// MARK: - Default Session Manager

@MainActor
final class DefaultSessionManager: SessionManaging {

    func restoreSession() async throws -> Bool {
        // Integrate the secure Keychain-backed session service.
        // Fail closed until real session restoration is implemented.
        return false
    }

    func clearSession() async throws {
        // Integrate secure token and session removal.
    }
}

// MARK: - Network Monitor

@MainActor
@Observable
final class NetworkMonitor: NetworkMonitoring {

    private(set) var isConnected = false

    func startMonitoring() async throws {
        // Replace with NWPathMonitor-backed implementation.
        // Connectivity remains unknown until a real path update.
    }

    func updateConnectionStatus(_ connected: Bool) {
        isConnected = connected
    }
}
