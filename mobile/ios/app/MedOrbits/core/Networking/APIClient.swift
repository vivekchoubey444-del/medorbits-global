//
//  APIClient.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//  Platform: iOS
//  Framework: Capacitor
//

import Foundation

// MARK: - API Request

struct APIRequest {

    let path: String
    let method: String
    let queryItems: [URLQueryItem]
    let headers: [String: String]
    let body: Data?
    let requiresAuthentication: Bool

    init(
        path: String,
        method: String = APIConstants.Method.get,
        queryItems: [URLQueryItem] = [],
        headers: [String: String] = [:],
        body: Data? = nil,
        requiresAuthentication: Bool = true
    ) {
        self.path = path
        self.method = method
        self.queryItems = queryItems
        self.headers = headers
        self.body = body
        self.requiresAuthentication = requiresAuthentication
    }
}

// MARK: - API Client

actor APIClient {

    // MARK: Properties

    private let session: URLSession
    private let baseURL: URL
    private let accessTokenProvider: (@Sendable () async -> String?)?

    // MARK: Initialization

    init(
        session: URLSession = .shared,
        baseURL: URL? = APIConstants.Configuration.baseURL,
        accessTokenProvider: (@Sendable () async -> String?)? = nil
    ) throws {
        guard let baseURL,
              let scheme = baseURL.scheme?.lowercased(),
              ["https", "http"].contains(scheme),
              baseURL.host != nil else {
            throw APIError.missingBaseURL
        }

        self.session = session
        self.baseURL = baseURL
        self.accessTokenProvider = accessTokenProvider
    }

    // MARK: Decoded Requests

    func send<T: Decodable>(
        _ request: APIRequest,
        as type: T.Type = T.self
    ) async throws -> T {

        let data = try await send(request)

        do {
            let decoder = JSONDecoder()
            decoder.dateDecodingStrategy = .iso8601
            return try decoder.decode(type, from: data)
        } catch {
            throw APIError.responseDecodingFailed
        }
    }

    // MARK: Raw Data Requests

    func send(_ request: APIRequest) async throws -> Data {

        let urlRequest = try await buildURLRequest(from: request)

        do {
            let (data, response) = try await session.data(
                for: urlRequest
            )

            guard let httpResponse = response as? HTTPURLResponse else {
                throw APIError.invalidResponse
            }

            guard APIConstants.StatusCode.isSuccessful(
                httpResponse.statusCode
            ) else {
                throw APIError.from(
                    statusCode: httpResponse.statusCode
                )
            }

            return data

        } catch let error as APIError {
            throw error

        } catch let error as URLError {
            throw APIError.from(error)

        } catch is CancellationError {
            throw APIError.requestCancelled

        } catch {
            throw APIError.unknown
        }
    }

    // MARK: Request Construction

    private func buildURLRequest(
        from request: APIRequest
    ) async throws -> URLRequest {

        let path = request.path.trimmingCharacters(
            in: CharacterSet(charactersIn: "/")
        )

        guard !path.isEmpty,
              !path.contains(".."),
              !path.contains("://") else {
            throw APIError.invalidURL
        }

        let url = baseURL.appendingPathComponent(path)

        guard var components = URLComponents(
            url: url,
            resolvingAgainstBaseURL: false
        ) else {
            throw APIError.invalidURL
        }

        if !request.queryItems.isEmpty {
            components.queryItems = request.queryItems
        }

        guard let finalURL = components.url else {
            throw APIError.invalidURL
        }

        var urlRequest = URLRequest(
            url: finalURL,
            cachePolicy: APIConstants.Network.cachePolicy,
            timeoutInterval: APIConstants.Configuration.requestTimeout
        )

        urlRequest.httpMethod = request.method
        urlRequest.httpBody = request.body

        urlRequest.setValue(
            APIConstants.Headers.jsonContentType,
            forHTTPHeaderField: APIConstants.Headers.accept
        )

        if request.body != nil {
            urlRequest.setValue(
                APIConstants.Headers.jsonContentType,
                forHTTPHeaderField: APIConstants.Headers.contentType
            )
        }

        for (key, value) in request.headers {
            urlRequest.setValue(value, forHTTPHeaderField: key)
        }

        if request.requiresAuthentication,
           let token = await accessTokenProvider?(),
           !token.isEmpty {

            urlRequest.setValue(
                "\(APIConstants.Headers.bearerPrefix) \(token)",
                forHTTPHeaderField: APIConstants.Headers.authorization
            )
        }

        return urlRequest
    }
}
