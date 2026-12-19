//
//  SessionManager.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//  Platform: iOS
//

import Foundation

@MainActor
@Observable
final class SessionManager: SessionManaging {

    // MARK: - Singleton

    static let shared = SessionManager()

    // MARK: - Session State

    private(set) var isAuthenticated = false
    private(set) var userIdentifier: String?
    private(set) var isRestoringSession = false

    // MARK: - Dependencies

    private let storage: SecureStorage

    // MARK: - Initialization

    private init(storage: SecureStorage = .shared) {
        self.storage = storage
    }

    // MARK: - Session Restoration

    func restoreSession() async throws -> Bool {
        guard !isRestoringSession else {
            return isAuthenticated
        }

        isRestoringSession = true
        defer { isRestoringSession = false }

        do {
            guard let accessToken = try await storage.accessToken(),
                  !accessToken.isEmpty else {
                resetSessionState()
                return false
            }

            let identifier = try await storage.userIdentifier()

            userIdentifier = identifier
            isAuthenticated = true

            // Token presence does not establish server-side validity.
            // Validate or refresh the session through the authentication API.
            return true

        } catch {
            resetSessionState()
            throw error
        }
    }

    // MARK: - Establish Session

    func establishSession(
        accessToken: String,
        refreshToken: String,
        userIdentifier: String
    ) async throws {

        guard !accessToken.isEmpty,
              !refreshToken.isEmpty,
              !userIdentifier.isEmpty else {
            throw SessionError.invalidSessionData
        }

        do {
            try await storage.saveTokens(
                accessToken: accessToken,
                refreshToken: refreshToken
            )

            try await storage.saveUserIdentifier(userIdentifier)

            self.userIdentifier = userIdentifier
            self.isAuthenticated = true

        } catch {
            try? await storage.clearTokens()
            try? await storage.remove("userIdentifier")

            resetSessionState()
            throw error
        }
    }

    // MARK: - Token Access

    func getAccessToken() async throws -> String? {
        guard isAuthenticated else {
            return nil
        }

        return try await storage.accessToken()
    }

    func getRefreshToken() async throws -> String? {
        guard isAuthenticated else {
            return nil
        }

        return try await storage.refreshToken()
    }

    // MARK: - Token Update

    func updateTokens(
        accessToken: String,
        refreshToken: String
    ) async throws {

        guard !accessToken.isEmpty,
              !refreshToken.isEmpty else {
            throw SessionError.invalidSessionData
        }

        guard isAuthenticated else {
            throw SessionError.sessionNotActive
        }

        try await storage.saveTokens(
            accessToken: accessToken,
            refreshToken: refreshToken
        )
    }

    // MARK: - Session Validation

    func markSessionAuthenticated(
        userIdentifier: String
    ) async throws {

        guard !userIdentifier.isEmpty else {
            throw SessionError.invalidSessionData
        }

        guard let token = try await storage.accessToken(),
              !token.isEmpty else {
            throw SessionError.sessionNotActive
        }

        try await storage.saveUserIdentifier(userIdentifier)

        self.userIdentifier = userIdentifier
        self.isAuthenticated = true
    }

    // MARK: - Clear Session

    func clearSession() async throws {
        do {
            try await storage.clearUserData()
            resetSessionState()
        } catch {
            resetSessionState()
            throw error
        }
    }

    // MARK: - State Management

    private func resetSessionState() {
        isAuthenticated = false
        userIdentifier = nil
    }
}

// MARK: - Session Errors

enum SessionError: LocalizedError {

    case invalidSessionData
    case sessionNotActive
    case sessionExpired
    case authenticationRequired
    case restorationFailed

    var errorDescription: String? {
        switch self {
        case .invalidSessionData:
            return "The session information is invalid."

        case .sessionNotActive:
            return "No active session is available."

        case .sessionExpired:
            return "Your session has expired. Please sign in again."

        case .authenticationRequired:
            return "Authentication is required to continue."

        case .restorationFailed:
            return "The previous session could not be restored."
        }
    }
}
