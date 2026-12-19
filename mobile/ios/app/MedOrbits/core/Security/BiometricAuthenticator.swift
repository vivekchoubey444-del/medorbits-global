//
//  BiometricAuthenticator.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//  Platform: iOS
//

import Foundation
import LocalAuthentication

@MainActor
final class BiometricAuthenticator {

    // MARK: - Singleton

    static let shared = BiometricAuthenticator()

    // MARK: - Properties

    private var context: LAContext?

    // MARK: - Initialization

    private init() {}

    // MARK: - Biometric Types

    enum BiometricType {
        case faceID
        case touchID
        case none

        var displayName: String {
            switch self {
            case .faceID:
                return "Face ID"
            case .touchID:
                return "Touch ID"
            case .none:
                return "Biometrics"
            }
        }
    }

    // MARK: - Errors

    enum AuthenticationError: LocalizedError {
        case unavailable
        case notEnrolled
        case passcodeNotSet
        case authenticationFailed
        case userCancelled
        case userFallback
        case systemCancelled
        case appCancelled
        case biometryLockedOut
        case invalidContext
        case unknown(String)

        var errorDescription: String? {
            switch self {
            case .unavailable:
                return "Biometric authentication is unavailable."
            case .notEnrolled:
                return "No biometric credentials are enrolled."
            case .passcodeNotSet:
                return "A device passcode must be configured."
            case .authenticationFailed:
                return "Biometric authentication failed."
            case .userCancelled:
                return "Authentication was cancelled."
            case .userFallback:
                return "The user selected an alternative authentication method."
            case .systemCancelled:
                return "Authentication was cancelled by the system."
            case .appCancelled:
                return "Authentication was cancelled by the app."
            case .biometryLockedOut:
                return "Biometrics are locked. Use the device passcode."
            case .invalidContext:
                return "The authentication session is unavailable."
            case .unknown(let message):
                return message
            }
        }
    }

    // MARK: - Availability

    var biometricType: BiometricType {
        let context = LAContext()
        var error: NSError?

        guard context.canEvaluatePolicy(
            .deviceOwnerAuthenticationWithBiometrics,
            error: &error
        ) else {
            return .none
        }

        switch context.biometryType {
        case .faceID:
            return .faceID
        case .touchID:
            return .touchID
        case .none:
            return .none
        @unknown default:
            return .none
        }
    }

    var isAvailable: Bool {
        biometricType != .none
    }

    func canAuthenticate() -> Bool {
        let context = LAContext()
        var error: NSError?

        return context.canEvaluatePolicy(
            .deviceOwnerAuthenticationWithBiometrics,
            error: &error
        )
    }

    // MARK: - Authentication

    func authenticate(
        reason: String = "Authenticate to access your MedOrbits account."
    ) async throws -> Bool {

        let context = LAContext()
        context.localizedCancelTitle = "Cancel"
        context.localizedFallbackTitle = ""

        var evaluationError: NSError?

        guard context.canEvaluatePolicy(
            .deviceOwnerAuthenticationWithBiometrics,
            error: &evaluationError
        ) else {
            throw mapError(evaluationError)
        }

        self.context = context

        defer {
            if self.context === context {
                self.context = nil
            }
        }

        do {
            return try await context.evaluatePolicy(
                .deviceOwnerAuthenticationWithBiometrics,
                localizedReason: reason
            )
        } catch let error as LAError {
            throw mapError(error)
        } catch {
            throw AuthenticationError.unknown(
                error.localizedDescription
            )
        }
    }

    // MARK: - Passcode Fallback

    func authenticateWithDevicePasscode(
        reason: String = "Authenticate to access your MedOrbits account."
    ) async throws -> Bool {

        let context = LAContext()
        context.localizedCancelTitle = "Cancel"

        var evaluationError: NSError?

        guard context.canEvaluatePolicy(
            .deviceOwnerAuthentication,
            error: &evaluationError
        ) else {
            throw mapError(evaluationError)
        }

        self.context = context

        defer {
            if self.context === context {
                self.context = nil
            }
        }

        do {
            return try await context.evaluatePolicy(
                .deviceOwnerAuthentication,
                localizedReason: reason
            )
        } catch let error as LAError {
            throw mapError(error)
        } catch {
            throw AuthenticationError.unknown(
                error.localizedDescription
            )
        }
    }

    // MARK: - Cancellation

    func cancelAuthentication() {
        context?.invalidate()
        context = nil
    }

    // MARK: - Error Mapping

    private func mapError(
        _ error: NSError?
    ) -> AuthenticationError {

        guard let error else {
            return .unavailable
        }

        guard let biometricError = error as? LAError else {
            return .unknown(error.localizedDescription)
        }

        return mapError(biometricError)
    }

    private func mapError(
        _ error: LAError
    ) -> AuthenticationError {

        switch error.code {
        case .authenticationFailed:
            return .authenticationFailed

        case .userCancel:
            return .userCancelled

        case .userFallback:
            return .userFallback

        case .systemCancel:
            return .systemCancelled

        case .appCancel:
            return .appCancelled

        case .biometryNotAvailable:
            return .unavailable

        case .biometryNotEnrolled:
            return .notEnrolled

        case .passcodeNotSet:
            return .passcodeNotSet

        case .biometryLockout:
            return .biometryLockedOut

        case .invalidContext:
            return .invalidContext

        default:
            return .unknown(error.localizedDescription)
        }
    }
}
