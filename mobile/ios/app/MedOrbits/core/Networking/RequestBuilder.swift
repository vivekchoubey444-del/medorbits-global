//
//  RequestBuilder.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//  Platform: iOS
//  Framework: Capacitor
//

import Foundation

struct RequestBuilder {

    // MARK: - Configuration

    private let baseURL: URL
    private let defaultTimeout: TimeInterval

    init(
        baseURL: URL? = APIConstants.Configuration.baseURL,
        timeout: TimeInterval = APIConstants.Configuration.requestTimeout
    ) throws {
        guard let baseURL,
              let scheme = baseURL.scheme?.lowercased(),
              ["https", "http"].contains(scheme),
              baseURL.host != nil else {
            throw APIError.missingBaseURL
        }

        guard timeout > 0 else {
            throw APIError.invalidConfiguration
        }

        self.baseURL = baseURL
        self.defaultTimeout = timeout
    }

    // MARK: - Build Request

    func build(
        endpoint: APIEndpoint,
        queryItems: [URLQueryItem] = [],
        headers: HTTPHeaders = .standard,
        body: Data? = nil,
        timeout: TimeInterval? = nil,
        accessToken: String? = nil
    ) throws -> URLRequest {

        guard let method = HTTPMethod(value: endpoint.method) else {
            throw APIError.invalidRequest
        }

        if body != nil && !method.supportsRequestBody {
            throw APIError.invalidRequest
        }

        let url = try buildURL(
            path: endpoint.path,
            queryItems: queryItems
        )

        var request = URLRequest(
            url: url,
            cachePolicy: APIConstants.Network.cachePolicy,
            timeoutInterval: timeout ?? defaultTimeout
        )

        request.httpMethod = method.rawValue
        request.httpBody = body

        var requestHeaders = headers

        if body != nil,
           requestHeaders[HTTPHeaders.Name.contentType] == nil {
            requestHeaders.contentTypeJSON()
        }

        if endpoint.requiresAuthentication {
            guard let accessToken, !accessToken.isEmpty else {
                throw APIError.authenticationRequired
            }

            requestHeaders.setBearerToken(accessToken)
        }

        for (name, value) in requestHeaders.dictionary {
            request.setValue(value, forHTTPHeaderField: name)
        }

        return request
    }

    // MARK: - URL Construction

    private func buildURL(
        path: String,
        queryItems: [URLQueryItem]
    ) throws -> URL {

        let normalizedPath = path.trimmingCharacters(
            in: CharacterSet(charactersIn: "/")
        )

        guard !normalizedPath.isEmpty,
              !normalizedPath.contains(".."),
              !normalizedPath.contains("://") else {
            throw APIError.invalidURL
        }

        let endpointURL = baseURL.appendingPathComponent(
            normalizedPath
        )

        guard var components = URLComponents(
            url: endpointURL,
            resolvingAgainstBaseURL: false
        ) else {
            throw APIError.invalidURL
        }

        if !queryItems.isEmpty {
            components.queryItems = queryItems
        }

        guard let finalURL = components.url else {
            throw APIError.invalidURL
        }

        return finalURL
    }
}
