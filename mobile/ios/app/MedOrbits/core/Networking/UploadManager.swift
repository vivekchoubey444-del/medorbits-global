//
//  UploadManager.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//  Platform: iOS
//  Framework: Capacitor
//

import Foundation

actor UploadManager {

    // MARK: - Upload Configuration

    struct Configuration: Sendable {
        let maximumFileSize: Int64
        let allowedMimeTypes: Set<String>
        let timeout: TimeInterval

        static let documents = Configuration(
            maximumFileSize: 20 * 1024 * 1024,
            allowedMimeTypes: [
                "application/pdf",
                "image/jpeg",
                "image/png"
            ],
            timeout: APIConstants.Configuration.resourceTimeout
        )
    }

    // MARK: - Upload Result

    struct UploadResult: Sendable {
        let data: Data
        let statusCode: Int
        let requestID: String?
    }

    // MARK: - Properties

    private let session: URLSession
    private let baseURL: URL
    private let configuration: Configuration
    private let accessTokenProvider: (@Sendable () async -> String?)?

    // MARK: - Initialization

    init(
        session: URLSession = .shared,
        baseURL: URL? = APIConstants.Configuration.baseURL,
        configuration: Configuration = .documents,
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
        self.configuration = configuration
        self.accessTokenProvider = accessTokenProvider
    }

    // MARK: - Upload

    func upload(
        fileURL: URL,
        endpoint: APIEndpoint,
        fieldName: String = "file",
        additionalFields: [String: String] = [:]
    ) async throws -> UploadResult {

        guard endpoint.method == HTTPMethod.post.rawValue else {
            throw APIError.invalidRequest
        }

        let fileData: Data

        do {
            fileData = try Data(contentsOf: fileURL)
        } catch {
            throw APIError.invalidRequest
        }

        guard !fileData.isEmpty else {
            throw APIError.invalidRequest
        }

        guard Int64(fileData.count) <= configuration.maximumFileSize else {
            throw APIError.invalidRequest
        }

        let mimeType = Self.mimeType(for: fileURL)

        guard configuration.allowedMimeTypes.contains(mimeType) else {
            throw APIError.invalidRequest
        }

        let boundary = "MedOrbits-\(UUID().uuidString)"
        let body = try Self.createMultipartBody(
            fileData: fileData,
            filename: fileURL.lastPathComponent,
            mimeType: mimeType,
            fieldName: fieldName,
            additionalFields: additionalFields,
            boundary: boundary
        )

        let requestURL = try makeURL(path: endpoint.path)

        var request = URLRequest(
            url: requestURL,
            timeoutInterval: configuration.timeout
        )

        request.httpMethod = HTTPMethod.post.rawValue
        request.httpBody = body
        request.setValue(
            "multipart/form-data; boundary=\(boundary)",
            forHTTPHeaderField: "Content-Type"
        )
        request.setValue(
            "application/json",
            forHTTPHeaderField: "Accept"
        )

        if endpoint.requiresAuthentication {
            guard let token = await accessTokenProvider?(),
                  !token.isEmpty else {
                throw APIError.authenticationRequired
            }

            request.setValue(
                "Bearer \(token)",
                forHTTPHeaderField: "Authorization"
            )
        }

        do {
            let (data, response) = try await session.data(for: request)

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

            return UploadResult(
                data: data,
                statusCode: httpResponse.statusCode,
                requestID: httpResponse.value(
                    forHTTPHeaderField: "X-Request-ID"
                )
            )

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

    // MARK: - Multipart Body

    private static func createMultipartBody(
        fileData: Data,
        filename: String,
        mimeType: String,
        fieldName: String,
        additionalFields: [String: String],
        boundary: String
    ) throws -> Data {

        guard !fieldName.isEmpty,
              !fieldName.contains("\""),
              !filename.contains("\""),
              !filename.contains("\r"),
              !filename.contains("\n") else {
            throw APIError.invalidRequest
        }

        var body = Data()

        for (key, value) in additionalFields {
            guard !key.isEmpty,
                  !key.contains("\""),
                  !key.contains("\r"),
                  !key.contains("\n") else {
                throw APIError.invalidRequest
            }

            body.appendUTF8("--\(boundary)\r\n")
            body.appendUTF8(
                "Content-Disposition: form-data; name=\"\(key)\"\r\n\r\n"
            )
            body.appendUTF8("\(value)\r\n")
        }

        body.appendUTF8("--\(boundary)\r\n")
        body.appendUTF8(
            "Content-Disposition: form-data; name=\"\(fieldName)\"; filename=\"\(filename)\"\r\n"
        )
        body.appendUTF8("Content-Type: \(mimeType)\r\n\r\n")
        body.append(fileData)
        body.appendUTF8("\r\n")
        body.appendUTF8("--\(boundary)--\r\n")

        return body
    }

    // MARK: - URL Construction

    private func makeURL(path: String) throws -> URL {
        let normalizedPath = path.trimmingCharacters(
            in: CharacterSet(charactersIn: "/")
        )

        guard !normalizedPath.isEmpty,
              !normalizedPath.contains(".."),
              !normalizedPath.contains("://") else {
            throw APIError.invalidURL
        }

        return baseURL.appendingPathComponent(normalizedPath)
    }

    // MARK: - MIME Type Detection

    private static func mimeType(for url: URL) -> String {
        switch url.pathExtension.lowercased() {
        case "pdf":
            return "application/pdf"
        case "jpg", "jpeg":
            return "image/jpeg"
        case "png":
            return "image/png"
        default:
            return "application/octet-stream"
        }
    }
}

// MARK: - Data Helper

private extension Data {
    mutating func appendUTF8(_ string: String) {
        if let data = string.data(using: .utf8) {
            append(data)
        }
    }
}
