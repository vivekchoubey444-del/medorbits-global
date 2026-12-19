//
//  ErrorMapper.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//  Platform: iOS
//  Framework: Capacitor
//

import Foundation

enum ErrorMapper {

    // MARK: - General Mapping

    static func map(_ error: Error) -> AppError {

        if let appError = error as? AppError {
            return appError
        }

        if let apiError = error as? APIError {
            return map(apiError)
        }

        if let urlError = error as? URLError {
            return map(urlError)
        }

        if error is DecodingError {
            return .deserializationFailed
        }

        if error is EncodingError {
            return .serializationFailed
        }

        return .unknown
    }

    // MARK: - API Error Mapping

    static func map(_ error: APIError) -> AppError {
        switch error {
        case .invalidURL, .invalidRequest:
            return .configurationFailed

        case .requestEncodingFailed:
            return .serializationFailed

        case .requestCancelled:
            return .operationCancelled

        case .requestTimedOut,
             .noInternetConnection,
             .networkUnavailable,
             .connectionLost,
             .secureConnectionFailed:
            return .applicationUnavailable

        case .invalidResponse,
             .emptyResponse:
            return .dataUnavailable

        case .responseDecodingFailed:
            return .deserializationFailed

        case .unacceptableStatusCode:
            return .operationFailed(error.localizedDescription)

        case .badRequest,
             .unprocessableEntity:
            return .validationFailed(error.localizedDescription)

        case .unauthorized,
             .authenticationRequired,
             .invalidCredentials:
            return .authenticationRequired

        case .sessionExpired:
            return .sessionExpired

        case .forbidden,
             .operationNotPermitted:
            return .accessDenied

        case .notFound:
            return .dataNotFound

        case .methodNotAllowed:
            return .operationNotSupported

        case .conflict:
            return .operationFailed(error.localizedDescription)

        case .tooManyRequests,
             .serviceUnavailable:
            return .applicationUnavailable

        case .serverError:
            return .applicationUnavailable

        case .accountDisabled:
            return .accountDisabled

        case .resourceUnavailable:
            return .dataUnavailable

        case .missingBaseURL,
             .invalidConfiguration:
            return .configurationFailed

        case .unknown:
            return .unknown
        }
    }

    // MARK: - URL Error Mapping

    static func map(_ error: URLError) -> AppError {
        switch error.code {
        case .cancelled:
            return .operationCancelled

        case .timedOut,
             .notConnectedToInternet,
             .networkConnectionLost,
             .cannotFindHost,
             .cannotConnectToHost,
             .dnsLookupFailed:
            return .applicationUnavailable

        case .secureConnectionFailed,
             .serverCertificateUntrusted,
             .serverCertificateHasBadDate,
             .serverCertificateNotYetValid:
            return .accessDenied

        default:
            return .unknown
        }
    }

    // MARK: - HTTP Status Mapping

    static func map(statusCode: Int) -> AppError {
        map(APIError.from(statusCode: statusCode))
    }

    // MARK: - File Error Mapping

    static func mapFileError(_ error: Error) -> AppError {
        let nsError = error as NSError

        guard nsError.domain == NSCocoaErrorDomain else {
            return .operationFailed(error.localizedDescription)
        }

        switch nsError.code {
        case NSFileNoSuchFileError:
            return .fileNotFound

        case NSFileReadNoPermissionError,
             NSFileWriteNoPermissionError:
            return .fileAccessDenied

        case NSFileReadCorruptFileError:
            return .dataCorrupted

        case NSFileWriteOutOfSpaceError:
            return .storageUnavailable

        default:
            return .fileProcessingFailed
        }
    }

    // MARK: - Permission Mapping

    static func permissionDenied(_ permission: String) -> AppError {
        .permissionDenied(permission)
    }

    static func permissionRestricted(_ permission: String) -> AppError {
        .permissionRestricted(permission)
    }
}
