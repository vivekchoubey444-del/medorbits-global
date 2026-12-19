//
//  APIConstants.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//  Platform: iOS
//  Framework: Capacitor
//

import Foundation

enum APIConstants {

    // MARK: - Base Configuration

    enum Configuration {
        static let baseURLKey = "API_BASE_URL"
        static let environmentKey = "APP_ENVIRONMENT"

        static var baseURL: URL? {
            guard
                let value = Bundle.main.object(
                    forInfoDictionaryKey: baseURLKey
                ) as? String,
                let url = URL(string: value),
                let scheme = url.scheme?.lowercased(),
                ["https", "http"].contains(scheme),
                url.host != nil
            else {
                return nil
            }

            return url
        }

        static let requestTimeout: TimeInterval = 30
        static let resourceTimeout: TimeInterval = 120
        static let maximumRetryCount = 3
    }

    // MARK: - HTTP Headers

    enum Headers {
        static let accept = "Accept"
        static let contentType = "Content-Type"
        static let authorization = "Authorization"
        static let userAgent = "User-Agent"
        static let requestID = "X-Request-ID"
        static let apiVersion = "X-API-Version"
        static let idempotencyKey = "Idempotency-Key"

        static let jsonContentType = "application/json"
        static let multipartContentType = "multipart/form-data"
        static let bearerPrefix = "Bearer"
    }

    // MARK: - HTTP Methods

    enum Method {
        static let get = "GET"
        static let post = "POST"
        static let put = "PUT"
        static let patch = "PATCH"
        static let delete = "DELETE"
    }

    // MARK: - Response Codes

    enum StatusCode {
        static let success = 200
        static let created = 201
        static let noContent = 204
        static let badRequest = 400
        static let unauthorized = 401
        static let forbidden = 403
        static let notFound = 404
        static let conflict = 409
        static let unprocessableEntity = 422
        static let tooManyRequests = 429
        static let serverError = 500
        static let serviceUnavailable = 503

        static func isSuccessful(_ code: Int) -> Bool {
            (200...299).contains(code)
        }
    }

    // MARK: - Pagination

    enum Pagination {
        static let defaultPage = 1
        static let defaultPageSize = 20
        static let maximumPageSize = 100

        static func validatedPageSize(_ value: Int) -> Int {
            min(max(value, 1), maximumPageSize)
        }

        static func validatedPage(_ value: Int) -> Int {
            max(value, defaultPage)
        }
    }

    // MARK: - Network Policy

    enum Network {
        static let allowsCellularAccess = true
        static let waitsForConnectivity = true
        static let cachePolicy: URLRequest.CachePolicy = .useProtocolCachePolicy
    }

    // MARK: - Encoding

    enum Encoding {
        static let json = JSONEncoder()
        static let jsonDecoder = JSONDecoder()
        static let iso8601DateStrategy = JSONDecoder.DateDecodingStrategy.iso8601
    }

    // MARK: - Error Messages

    enum ErrorMessage {
        static let invalidBaseURL = "The API base URL is invalid."
        static let invalidResponse = "The server returned an invalid response."
        static let unauthorized = "Authentication is required."
        static let forbidden = "You do not have permission to perform this action."
        static let notFound = "The requested resource was not found."
        static let rateLimited = "Too many requests. Please try again later."
        static let serverUnavailable = "The service is temporarily unavailable."
        static let unknown = "An unexpected network error occurred."
    }

    // MARK: - Request Builder

    static func makeRequest(
        path: String,
        method: String = Method.get,
        timeout: TimeInterval = Configuration.requestTimeout,
        headers: [String: String] = [:]
    ) throws -> URLRequest {

        guard let baseURL = Configuration.baseURL else {
            throw APIError.invalidBaseURL
        }

        let normalizedPath = path.trimmingCharacters(
            in: CharacterSet(charactersIn: "/")
        )

        let endpoint = baseURL.appendingPathComponent(normalizedPath)

        var request = URLRequest(
            url: endpoint,
            cachePolicy: Network.cachePolicy,
            timeoutInterval: timeout
        )

        request.httpMethod = method
        request.setValue(
            Headers.jsonContentType,
            forHTTPHeaderField: Headers.accept
        )
        request.setValue(
            Headers.jsonContentType,
            forHTTPHeaderField: Headers.contentType
        )

        headers.forEach { key, value in
            request.setValue(value, forHTTPHeaderField: key)
        }

        return request
    }
}

// MARK: - API Errors

enum APIError: LocalizedError {
    case invalidBaseURL
    case invalidResponse
    case unauthorized
    case forbidden
    case notFound
    case rateLimited
    case serverUnavailable
    case unknown

    var errorDescription: String? {
        switch self {
        case .invalidBaseURL:
            return APIConstants.ErrorMessage.invalidBaseURL
        case .invalidResponse:
            return APIConstants.ErrorMessage.invalidResponse
        case .unauthorized:
            return APIConstants.ErrorMessage.unauthorized
        case .forbidden:
            return APIConstants.ErrorMessage.forbidden
        case .notFound:
            return APIConstants.ErrorMessage.notFound
        case .rateLimited:
            return APIConstants.ErrorMessage.rateLimited
        case .serverUnavailable:
            return APIConstants.ErrorMessage.serverUnavailable
        case .unknown:
            return APIConstants.ErrorMessage.unknown
        }
    }
}
