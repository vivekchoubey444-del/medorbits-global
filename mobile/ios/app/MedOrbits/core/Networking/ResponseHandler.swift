//
//  ResponseHandler.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//  Platform: iOS
//  Framework: Capacitor
//

import Foundation

enum ResponseHandler {

    // MARK: - Response Validation

    static func validate(
        data: Data,
        response: URLResponse
    ) throws -> HTTPURLResponse {

        guard let httpResponse = response as? HTTPURLResponse else {
            throw APIError.invalidResponse
        }

        try validateStatusCode(httpResponse.statusCode)

        return httpResponse
    }

    // MARK: - Status Code Validation

    static func validateStatusCode(_ statusCode: Int) throws {

        guard APIConstants.StatusCode.isSuccessful(statusCode) else {
            throw APIError.from(statusCode: statusCode)
        }
    }

    // MARK: - JSON Decoding

    static func decode<T: Decodable>(
        _ type: T.Type,
        from data: Data,
        decoder: JSONDecoder = defaultDecoder()
    ) throws -> T {

        guard !data.isEmpty else {
            throw APIError.emptyResponse
        }

        do {
            return try decoder.decode(type, from: data)
        } catch {
            throw APIError.responseDecodingFailed
        }
    }

    // MARK: - JSON Encoding

    static func encode<T: Encodable>(
        _ value: T,
        encoder: JSONEncoder = defaultEncoder()
    ) throws -> Data {

        do {
            return try encoder.encode(value)
        } catch {
            throw APIError.requestEncodingFailed
        }
    }

    // MARK: - Response Metadata

    static func requestID(
        from response: HTTPURLResponse
    ) -> String? {
        response.value(
            forHTTPHeaderField: APIConstants.Headers.requestID
        )
    }

    static func contentType(
        from response: HTTPURLResponse
    ) -> String? {
        response.value(
            forHTTPHeaderField: APIConstants.Headers.contentType
        )
    }

    // MARK: - Decoder Configuration

    static func defaultDecoder() -> JSONDecoder {
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .iso8601
        decoder.keyDecodingStrategy = .useDefaultKeys
        return decoder
    }

    // MARK: - Encoder Configuration

    static func defaultEncoder() -> JSONEncoder {
        let encoder = JSONEncoder()
        encoder.dateEncodingStrategy = .iso8601
        encoder.outputFormatting = [.sortedKeys]
        return encoder
    }

    // MARK: - Error Response

    static func decodeErrorMessage(
        from data: Data
    ) -> String? {

        guard !data.isEmpty else {
            return nil
        }

        struct ErrorPayload: Decodable {
            let message: String?
            let error: String?
            let detail: String?
        }

        guard let payload = try? JSONDecoder().decode(
            ErrorPayload.self,
            from: data
        ) else {
            return nil
        }

        return payload.message
            ?? payload.error
            ?? payload.detail
    }
}
