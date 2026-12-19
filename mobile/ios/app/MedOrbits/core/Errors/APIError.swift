//
//  APIError.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//  Platform: iOS
//  Framework: Capacitor
//

import Foundation

enum APIError: Error, LocalizedError, Equatable {

    // MARK: - Request Errors

    case invalidURL
    case invalidRequest
    case requestEncodingFailed
    case requestCancelled
    case requestTimedOut

    // MARK: - Network Errors

    case noInternetConnection
    case networkUnavailable
    case connectionLost
    case secureConnectionFailed

    // MARK: - Response Errors

    case invalidResponse
    case emptyResponse
    case responseDecodingFailed
    case unacceptableStatusCode(Int)

    // MARK: - HTTP Errors

    case badRequest
    case unauthorized
    case forbidden
    case notFound
    case methodNotAllowed
    case conflict
    case unprocessableEntity
    case tooManyRequests
    case serverError(Int)
    case serviceUnavailable

    // MARK: - Application Errors

    case authenticationRequired
    case sessionExpired
    case invalidCredentials
    case accountDisabled
    case resourceUnavailable
    case operationNotPermitted

    // MARK: - Configuration Errors

    case missingBaseURL
    case invalidConfiguration

    // MARK: - Unknown

    case unknown

    // MARK: - Localized Description

    var errorDescription: String? {
        switch self {
        case .invalidURL:
            return "The requested URL is invalid."
        case .invalidRequest:
            return "The request could not be created."
        case .requestEncodingFailed:
            return "The request data could not be encoded."
        case .requestCancelled:
            return "The request was cancelled."
        case .requestTimedOut:
            return "The request timed out. Please try again."

        case .noInternetConnection:
            return "No internet connection is available."
        case .networkUnavailable:
            return "The network is currently unavailable."
        case .connectionLost:
            return "The connection was lost."
        case .secureConnectionFailed:
            return "A secure connection could not be established."

        case .invalidResponse:
            return "The server returned an invalid response."
        case .emptyResponse:
            return "The server returned an empty response."
        case .responseDecodingFailed:
            return "The server response could not be processed."
        case .unacceptableStatusCode(let code):
            return "The server returned an unexpected status code (\(code))."

        case .badRequest:
            return "The request contains invalid information."
        case .unauthorized:
            return "Authentication is required."
        case .forbidden:
            return "You do not have permission to perform this action."
        case .notFound:
            return "The requested resource was not found."
        case .methodNotAllowed:
            return "This operation is not supported."
        case .conflict:
            return "The request conflicts with the current resource state."
        case .unprocessableEntity:
            return "The submitted information could not be processed."
        case .tooManyRequests:
            return "Too many requests. Please try again later."
        case .serverError:
            return "The server encountered an error."
        case .serviceUnavailable:
            return "The service is temporarily unavailable."

        case .authenticationRequired:
            return "Please sign in to continue."
        case .sessionExpired:
            return "Your session has expired. Please sign in again."
        case .invalidCredentials:
            return "The supplied login details are incorrect."
        case .accountDisabled:
            return "This account is currently disabled."
        case .resourceUnavailable:
            return "The requested resource is unavailable."
        case .operationNotPermitted:
            return "This operation is not permitted."

        case .missingBaseURL:
            return "The API base URL has not been configured."
        case .invalidConfiguration:
            return "The application network configuration is invalid."

        case .unknown:
            return "An unexpected error occurred."
        }
    }

    // MARK: - Recovery Suggestion

    var recoverySuggestion: String? {
        switch self {
        case .unauthorized, .authenticationRequired,
             .sessionExpired, .invalidCredentials:
            return "Check your login details and sign in again."

        case .noInternetConnection, .networkUnavailable,
             .connectionLost:
            return "Check your internet connection and retry."

        case .requestTimedOut, .tooManyRequests,
             .serviceUnavailable, .serverError:
            return "Wait a moment and try again."

        case .forbidden, .accountDisabled,
             .operationNotPermitted:
            return "Contact MedOrbits support if you believe this is an error."

        case .requestCancelled:
            return nil

        default:
            return "Please try again. Contact support if the issue continues."
        }
    }

    // MARK: - Retry Policy

    var isRetryable: Bool {
        switch self {
        case .requestTimedOut,
             .noInternetConnection,
             .networkUnavailable,
             .connectionLost,
             .tooManyRequests,
             .serviceUnavailable,
             .serverError:
            return true

        default:
            return false
        }
    }

    // MARK: - HTTP Status Mapping

    static func from(statusCode: Int) -> APIError {
        switch statusCode {
        case 400:
            return .badRequest
        case 401:
            return .unauthorized
        case 403:
            return .forbidden
        case 404:
            return .notFound
        case 405:
            return .methodNotAllowed
        case 409:
            return .conflict
        case 422:
            return .unprocessableEntity
        case 429:
            return .tooManyRequests
        case 500...599:
            return .serverError(statusCode)
        default:
            return .unacceptableStatusCode(statusCode)
        }
    }

    // MARK: - URL Error Mapping

    static func from(_ error: Error) -> APIError {
        guard let urlError = error as? URLError else {
            return .unknown
        }

        switch urlError.code {
        case .cancelled:
            return .requestCancelled
        case .timedOut:
            return .requestTimedOut
        case .notConnectedToInternet:
            return .noInternetConnection
        case .networkConnectionLost:
            return .connectionLost
        case .cannotFindHost, .cannotConnectToHost,
             .dnsLookupFailed:
            return .networkUnavailable
        case .secureConnectionFailed,
             .serverCertificateUntrusted,
             .serverCertificateHasBadDate,
             .serverCertificateNotYetValid:
            return .secureConnectionFailed
        default:
            return .unknown
        }
    }

    // MARK: - Equatable

    static func == (lhs: APIError, rhs: APIError) -> Bool {
        switch (lhs, rhs) {
        case (.invalidURL, .invalidURL),
             (.invalidRequest, .invalidRequest),
             (.requestEncodingFailed, .requestEncodingFailed),
             (.requestCancelled, .requestCancelled),
             (.requestTimedOut, .requestTimedOut),
             (.noInternetConnection, .noInternetConnection),
             (.networkUnavailable, .networkUnavailable),
             (.connectionLost, .connectionLost),
             (.secureConnectionFailed, .secureConnectionFailed),
             (.invalidResponse, .invalidResponse),
             (.emptyResponse, .emptyResponse),
             (.responseDecodingFailed, .responseDecodingFailed),
             (.badRequest, .badRequest),
             (.unauthorized, .unauthorized),
             (.forbidden, .forbidden),
             (.notFound, .notFound),
             (.methodNotAllowed, .methodNotAllowed),
             (.conflict, .conflict),
             (.unprocessableEntity, .unprocessableEntity),
             (.tooManyRequests, .tooManyRequests),
             (.serviceUnavailable, .serviceUnavailable),
             (.authenticationRequired, .authenticationRequired),
             (.sessionExpired, .sessionExpired),
             (.invalidCredentials, .invalidCredentials),
             (.accountDisabled, .accountDisabled),
             (.resourceUnavailable, .resourceUnavailable),
             (.operationNotPermitted, .operationNotPermitted),
             (.missingBaseURL, .missingBaseURL),
             (.invalidConfiguration, .invalidConfiguration),
             (.unknown, .unknown):
            return true

        case let (.unacceptableStatusCode(lhsCode),
                  .unacceptableStatusCode(rhsCode)):
            return lhsCode == rhsCode

        case let (.serverError(lhsCode), .serverError(rhsCode)):
            return lhsCode == rhsCode

        default:
            return false
        }
    }
}
