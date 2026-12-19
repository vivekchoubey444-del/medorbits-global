//
//  HTTPHeaders.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//  Platform: iOS
//  Framework: Capacitor
//

import Foundation

struct HTTPHeaders: Sendable {

    private var values: [String: String]

    // MARK: - Initialization

    init(_ values: [String: String] = [:]) {
        self.values = [:]

        for (key, value) in values {
            self.set(value, for: key)
        }
    }

    // MARK: - Standard Headers

    static var standard: HTTPHeaders {
        var headers = HTTPHeaders()
        headers.acceptJSON()
        headers.set("MedOrbits-iOS/3.2.2", for: .userAgent)
        headers.set("3.2.2", for: .appVersion)
        return headers
    }

    // MARK: - Header Access

    subscript(_ name: String) -> String? {
        get {
            values[name.lowercased()]
        }
        set {
            if let newValue {
                set(newValue, for: name)
            } else {
                remove(name)
            }
        }
    }

    var dictionary: [String: String] {
        values
    }

    var isEmpty: Bool {
        values.isEmpty
    }

    var count: Int {
        values.count
    }

    // MARK: - Header Management

    mutating func set(_ value: String, for name: String) {
        let normalizedName = name.trimmingCharacters(
            in: .whitespacesAndNewlines
        ).lowercased()

        guard !normalizedName.isEmpty,
              !value.contains("\r"),
              !value.contains("\n") else {
            return
        }

        values[normalizedName] = value
    }

    mutating func remove(_ name: String) {
        values.removeValue(forKey: name.lowercased())
    }

    mutating func merge(_ other: HTTPHeaders) {
        for (key, value) in other.values {
            set(value, for: key)
        }
    }

    // MARK: - Common Header Helpers

    mutating func acceptJSON() {
        set("application/json", for: .accept)
    }

    mutating func contentTypeJSON() {
        set("application/json", for: .contentType)
    }

    mutating func contentTypeFormURLEncoded() {
        set(
            "application/x-www-form-urlencoded",
            for: .contentType
        )
    }

    mutating func setBearerToken(_ token: String) {
        guard !token.isEmpty else {
            remove(.authorization)
            return
        }

        set("Bearer \(token)", for: .authorization)
    }

    mutating func setRequestID(_ identifier: String) {
        set(identifier, for: .requestID)
    }

    // MARK: - Header Names

    enum Name {
        static let accept = "Accept"
        static let contentType = "Content-Type"
        static let authorization = "Authorization"
        static let userAgent = "User-Agent"
        static let appVersion = "X-App-Version"
        static let requestID = "X-Request-ID"
        static let apiVersion = "X-API-Version"
        static let idempotencyKey = "Idempotency-Key"
        static let acceptLanguage = "Accept-Language"
        static let cacheControl = "Cache-Control"
    }
}

// MARK: - Header Name Shortcuts

private extension HTTPHeaders {
    enum HeaderKey {
        static let accept = Name.accept.lowercased()
        static let contentType = Name.contentType.lowercased()
        static let authorization = Name.authorization.lowercased()
        static let userAgent = Name.userAgent.lowercased()
        static let appVersion = Name.appVersion.lowercased()
        static let requestID = Name.requestID.lowercased()
    }
}

// MARK: - Header Constants

private extension HTTPHeaders {
    static let accept = Name.accept
    static let contentType = Name.contentType
    static let authorization = Name.authorization
    static let userAgent = Name.userAgent
    static let appVersion = Name.appVersion
    static let requestID = Name.requestID
}
