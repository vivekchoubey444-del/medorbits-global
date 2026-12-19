//
//  AppError.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//  Platform: iOS
//  Framework: Capacitor
//

import Foundation

enum AppError: Error, LocalizedError, Equatable {

    // MARK: - Application Lifecycle

    case initializationFailed
    case configurationFailed
    case applicationUnavailable
    case unsupportedPlatform

    // MARK: - Authentication

    case authenticationRequired
    case sessionExpired
    case accessDenied
    case invalidCredentials
    case accountDisabled

    // MARK: - User Input

    case invalidInput(String)
    case missingRequiredField(String)
    case validationFailed(String)

    // MARK: - Data

    case dataNotFound
    case dataCorrupted
    case dataUnavailable
    case serializationFailed
    case deserializationFailed

    // MARK: - Storage

    case storageUnavailable
    case storageReadFailed
    case storageWriteFailed
    case secureStorageFailed

    // MARK: - Files

    case fileNotFound
    case fileAccessDenied
    case fileTooLarge
    case unsupportedFileType
    case fileProcessingFailed

    // MARK: - Permissions

    case permissionDenied(String)
    case permissionRestricted(String)

    // MARK: - Operations

    case operationCancelled
    case operationFailed(String)
    case operationNotSupported

    // MARK: - Unknown

    case unknown

    // MARK: - Localized Description

    var errorDescription: String? {
        switch self {
        case .initializationFailed:
            return "The application could not be initialized."
        case .configurationFailed:
            return "Application configuration is invalid."
        case .applicationUnavailable:
            return "The application is temporarily unavailable."
        case .unsupportedPlatform:
            return "This platform is not supported."

        case .authenticationRequired:
            return "Please sign in to continue."
        case .sessionExpired:
            return "Your session has expired."
        case .accessDenied:
            return "Access to this resource is denied."
        case .invalidCredentials:
            return "The supplied credentials are invalid."
        case .accountDisabled:
            return "This account is currently disabled."

        case .invalidInput(let field):
            return "Invalid input for \(field)."
        case .missingRequiredField(let field):
            return "\(field) is required."
        case .validationFailed(let reason):
            return "Validation failed: \(reason)"

        case .dataNotFound:
            return "The requested data could not be found."
        case .dataCorrupted:
            return "The stored data is corrupted."
        case .dataUnavailable:
            return "The requested data is unavailable."
        case .serializationFailed:
            return "Data could not be encoded."
        case .deserializationFailed:
            return "Data could not be decoded."

        case .storageUnavailable:
            return "Local storage is unavailable."
        case .storageReadFailed:
            return "Unable to read stored data."
        case .storageWriteFailed:
            return "Unable to save data."
        case .secureStorageFailed:
            return "Secure storage operation failed."

        case .fileNotFound:
            return "The requested file was not found."
        case .fileAccessDenied:
            return "Permission to access the file was denied."
        case .fileTooLarge:
            return "The selected file exceeds the permitted size."
        case .unsupportedFileType:
            return "This file type is not supported."
        case .fileProcessingFailed:
            return "The file could not be processed."

        case .permissionDenied(let permission):
            return "Permission denied: \(permission)."
        case .permissionRestricted(let permission):
            return "Permission restricted: \(permission)."

        case .operationCancelled:
            return "The operation was cancelled."
        case .operationFailed(let reason):
            return "The operation failed: \(reason)"
        case .operationNotSupported:
            return "This operation is not supported."

        case .unknown:
            return "An unexpected application error occurred."
        }
    }

    // MARK: - Recovery Suggestion

    var recoverySuggestion: String? {
        switch self {
        case .authenticationRequired, .sessionExpired,
             .invalidCredentials:
            return "Sign in again and retry."

        case .accessDenied, .accountDisabled:
            return "Contact MedOrbits support for assistance."

        case .invalidInput, .missingRequiredField,
             .validationFailed:
            return "Review the information and try again."

        case .storageUnavailable, .storageReadFailed,
             .storageWriteFailed:
            return "Check available device storage and retry."

        case .fileTooLarge:
            return "Choose a smaller file."

        case .unsupportedFileType:
            return "Choose a supported file format."

        case .permissionDenied, .permissionRestricted:
            return "Review the relevant permission in device settings."

        case .operationCancelled:
            return nil

        default:
            return "Try again. Contact support if the issue continues."
        }
    }

    // MARK: - Error Classification

    var isRecoverable: Bool {
        switch self {
        case .operationCancelled,
             .invalidInput,
             .missingRequiredField,
             .validationFailed,
             .fileTooLarge,
             .unsupportedFileType:
            return true

        case .unknown,
             .dataCorrupted,
             .secureStorageFailed,
             .initializationFailed:
            return false

        default:
            return true
        }
    }

    var requiresReauthentication: Bool {
        switch self {
        case .authenticationRequired,
             .sessionExpired,
             .invalidCredentials:
            return true

        default:
            return false
        }
    }

    // MARK: - Equatable

    static func == (lhs: AppError, rhs: AppError) -> Bool {
        switch (lhs, rhs) {
        case (.initializationFailed, .initializationFailed),
             (.configurationFailed, .configurationFailed),
             (.applicationUnavailable, .applicationUnavailable),
             (.unsupportedPlatform, .unsupportedPlatform),
             (.authenticationRequired, .authenticationRequired),
             (.sessionExpired, .sessionExpired),
             (.accessDenied, .accessDenied),
             (.invalidCredentials, .invalidCredentials),
             (.accountDisabled, .accountDisabled),
             (.dataNotFound, .dataNotFound),
             (.dataCorrupted, .dataCorrupted),
             (.dataUnavailable, .dataUnavailable),
             (.serializationFailed, .serializationFailed),
             (.deserializationFailed, .deserializationFailed),
             (.storageUnavailable, .storageUnavailable),
             (.storageReadFailed, .storageReadFailed),
             (.storageWriteFailed, .storageWriteFailed),
             (.secureStorageFailed, .secureStorageFailed),
             (.fileNotFound, .fileNotFound),
             (.fileAccessDenied, .fileAccessDenied),
             (.fileTooLarge, .fileTooLarge),
             (.unsupportedFileType, .unsupportedFileType),
             (.fileProcessingFailed, .fileProcessingFailed),
             (.operationCancelled, .operationCancelled),
             (.operationNotSupported, .operationNotSupported),
             (.unknown, .unknown):
            return true

        case let (.invalidInput(a), .invalidInput(b)),
             let (.missingRequiredField(a), .missingRequiredField(b)),
             let (.validationFailed(a), .validationFailed(b)),
             let (.permissionDenied(a), .permissionDenied(b)),
             let (.permissionRestricted(a), .permissionRestricted(b)),
             let (.operationFailed(a), .operationFailed(b)):
            return a == b

        default:
            return false
        }
    }
}
