//
//  ValidationError.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//  Platform: iOS
//  Framework: Capacitor
//

import Foundation

enum ValidationError: Error, LocalizedError, Equatable {

    // MARK: - Required Fields

    case required(field: String)
    case empty(field: String)
    case missing(field: String)

    // MARK: - String Validation

    case invalidLength(field: String, minimum: Int, maximum: Int)
    case invalidFormat(field: String)
    case invalidCharacters(field: String)
    case invalidValue(field: String)

    // MARK: - Email and Phone

    case invalidEmail
    case invalidPhoneNumber
    case invalidCountryCode

    // MARK: - Password

    case passwordTooShort(minimum: Int)
    case passwordTooLong(maximum: Int)
    case passwordMismatch
    case weakPassword
    case passwordContainsPersonalInfo

    // MARK: - Numeric Validation

    case invalidNumber(field: String)
    case numberOutOfRange(field: String, minimum: Double, maximum: Double)
    case negativeValue(field: String)
    case invalidDate
    case dateOutOfRange

    // MARK: - File Validation

    case unsupportedFileType
    case fileTooLarge(maximumMB: Int)
    case emptyFile
    case invalidFileName

    // MARK: - Identity and Documents

    case invalidDocumentNumber
    case invalidIdentityNumber
    case invalidPincode
    case invalidURL

    // MARK: - General

    case duplicateValue(field: String)
    case invalidSelection(field: String)
    case custom(String)

    // MARK: - Localized Description

    var errorDescription: String? {
        switch self {
        case .required(let field):
            return "\(field) is required."

        case .empty(let field):
            return "\(field) cannot be empty."

        case .missing(let field):
            return "\(field) is missing."

        case .invalidLength(let field, let minimum, let maximum):
            return "\(field) must contain between \(minimum) and \(maximum) characters."

        case .invalidFormat(let field):
            return "\(field) has an invalid format."

        case .invalidCharacters(let field):
            return "\(field) contains unsupported characters."

        case .invalidValue(let field):
            return "\(field) contains an invalid value."

        case .invalidEmail:
            return "Enter a valid email address."

        case .invalidPhoneNumber:
            return "Enter a valid phone number."

        case .invalidCountryCode:
            return "Enter a valid country code."

        case .passwordTooShort(let minimum):
            return "Password must contain at least \(minimum) characters."

        case .passwordTooLong(let maximum):
            return "Password cannot exceed \(maximum) characters."

        case .passwordMismatch:
            return "Passwords do not match."

        case .weakPassword:
            return "Choose a stronger password."

        case .passwordContainsPersonalInfo:
            return "Password must not contain personal information."

        case .invalidNumber(let field):
            return "\(field) must be a valid number."

        case .numberOutOfRange(let field, let minimum, let maximum):
            return "\(field) must be between \(minimum) and \(maximum)."

        case .negativeValue(let field):
            return "\(field) cannot be negative."

        case .invalidDate:
            return "Enter a valid date."

        case .dateOutOfRange:
            return "The selected date is outside the permitted range."

        case .unsupportedFileType:
            return "This file type is not supported."

        case .fileTooLarge(let maximumMB):
            return "File size must not exceed \(maximumMB) MB."

        case .emptyFile:
            return "The selected file is empty."

        case .invalidFileName:
            return "The file name is invalid."

        case .invalidDocumentNumber:
            return "Enter a valid document number."

        case .invalidIdentityNumber:
            return "Enter a valid identity number."

        case .invalidPincode:
            return "Enter a valid postal PIN code."

        case .invalidURL:
            return "Enter a valid URL."

        case .duplicateValue(let field):
            return "\(field) already exists."

        case .invalidSelection(let field):
            return "Select a valid \(field)."

        case .custom(let message):
            return message
        }
    }

    // MARK: - Field Information

    var fieldName: String? {
        switch self {
        case .required(let field),
             .empty(let field),
             .missing(let field),
             .invalidLength(let field, _, _),
             .invalidFormat(let field),
             .invalidCharacters(let field),
             .invalidValue(let field),
             .invalidNumber(let field),
             .numberOutOfRange(let field, _, _),
             .negativeValue(let field),
             .duplicateValue(let field),
             .invalidSelection(let field):
            return field

        default:
            return nil
        }
    }

    // MARK: - Equatable

    static func == (
        lhs: ValidationError,
        rhs: ValidationError
    ) -> Bool {

        switch (lhs, rhs) {
        case let (.required(a), .required(b)),
             let (.empty(a), .empty(b)),
             let (.missing(a), .missing(b)),
             let (.invalidFormat(a), .invalidFormat(b)),
             let (.invalidCharacters(a), .invalidCharacters(b)),
             let (.invalidValue(a), .invalidValue(b)),
             let (.invalidNumber(a), .invalidNumber(b)),
             let (.negativeValue(a), .negativeValue(b)),
             let (.duplicateValue(a), .duplicateValue(b)),
             let (.invalidSelection(a), .invalidSelection(b)),
             let (.custom(a), .custom(b)):
            return a == b

        case let (.invalidLength(a, b, c), .invalidLength(x, y, z)):
            return a == x && b == y && c == z

        case let (.numberOutOfRange(a, b, c), .numberOutOfRange(x, y, z)):
            return a == x && b == y && c == z

        case let (.passwordTooShort(a), .passwordTooShort(b)):
            return a == b

        case let (.passwordTooLong(a), .passwordTooLong(b)):
            return a == b

        case let (.fileTooLarge(a), .fileTooLarge(b)):
            return a == b

        case (.invalidEmail, .invalidEmail),
             (.invalidPhoneNumber, .invalidPhoneNumber),
             (.invalidCountryCode, .invalidCountryCode),
             (.passwordMismatch, .passwordMismatch),
             (.weakPassword, .weakPassword),
             (.passwordContainsPersonalInfo, .passwordContainsPersonalInfo),
             (.invalidDate, .invalidDate),
             (.dateOutOfRange, .dateOutOfRange),
             (.unsupportedFileType, .unsupportedFileType),
             (.emptyFile, .emptyFile),
             (.invalidFileName, .invalidFileName),
             (.invalidDocumentNumber, .invalidDocumentNumber),
             (.invalidIdentityNumber, .invalidIdentityNumber),
             (.invalidPincode, .invalidPincode),
             (.invalidURL, .invalidURL):
            return true

        default:
            return false
        }
    }
}
