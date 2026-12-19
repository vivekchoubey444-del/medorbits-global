//
//  HTTPMethod.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//  Platform: iOS
//  Framework: Capacitor
//

import Foundation

enum HTTPMethod: String, CaseIterable, Codable, Sendable {

    case get = "GET"
    case post = "POST"
    case put = "PUT"
    case patch = "PATCH"
    case delete = "DELETE"
    case head = "HEAD"
    case options = "OPTIONS"

    // MARK: - Request Body

    var supportsRequestBody: Bool {
        switch self {
        case .post, .put, .patch, .delete:
            return true
        case .get, .head, .options:
            return false
        }
    }

    // MARK: - Caching

    var supportsCaching: Bool {
        switch self {
        case .get, .head:
            return true
        default:
            return false
        }
    }

    // MARK: - Idempotency

    var isIdempotent: Bool {
        switch self {
        case .get, .put, .delete, .head, .options:
            return true
        case .post, .patch:
            return false
        }
    }

    // MARK: - Safety

    var isSafe: Bool {
        switch self {
        case .get, .head, .options:
            return true
        case .post, .put, .patch, .delete:
            return false
        }
    }

    // MARK: - Conversion

    var value: String {
        rawValue
    }

    init?(value: String) {
        self.init(rawValue: value.uppercased())
    }
}
