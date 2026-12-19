//
//  KeychainManager.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//  Platform: iOS
//

import Foundation
import Security

final class KeychainManager: @unchecked Sendable {

    // MARK: - Singleton

    static let shared = KeychainManager()

    // MARK: - Configuration

    private let service: String
    private let accessGroup: String?

    // MARK: - Initialization

    private init(
        service: String = "com.medorbits.app",
        accessGroup: String? = nil
    ) {
        self.service = service
        self.accessGroup = accessGroup
    }

    // MARK: - Save

    func save(
        _ value: String,
        forKey key: String,
        accessibility: CFString =
            kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
    ) throws {

        guard !key.isEmpty else {
            throw KeychainError.invalidKey
        }

        guard let data = value.data(using: .utf8) else {
            throw KeychainError.encodingFailed
        }

        try saveData(
            data,
            forKey: key,
            accessibility: accessibility
        )
    }

    func saveData(
        _ data: Data,
        forKey key: String,
        accessibility: CFString =
            kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
    ) throws {

        guard !key.isEmpty else {
            throw KeychainError.invalidKey
        }

        var query = baseQuery(forKey: key)

        let attributes: [String: Any] = [
            kSecValueData as String: data,
            kSecAttrAccessible as String: accessibility
        ]

        let updateStatus = SecItemUpdate(
            query as CFDictionary,
            attributes as CFDictionary
        )

        if updateStatus == errSecItemNotFound {
            query.merge(attributes) { _, new in new }

            let status = SecItemAdd(
                query as CFDictionary,
                nil
            )

            guard status == errSecSuccess else {
                throw KeychainError.operationFailed(status)
            }

            return
        }

        guard updateStatus == errSecSuccess else {
            throw KeychainError.operationFailed(updateStatus)
        }
    }

    // MARK: - Read

    func read(forKey key: String) throws -> String? {
        guard let data = try readData(forKey: key) else {
            return nil
        }

        guard let value = String(data: data, encoding: .utf8) else {
            throw KeychainError.decodingFailed
        }

        return value
    }

    func readData(forKey key: String) throws -> Data? {
        guard !key.isEmpty else {
            throw KeychainError.invalidKey
        }

        var query = baseQuery(forKey: key)

        query[kSecReturnData as String] = true
        query[kSecMatchLimit as String] = kSecMatchLimitOne

        var result: CFTypeRef?

        let status = SecItemCopyMatching(
            query as CFDictionary,
            &result
        )

        if status == errSecItemNotFound {
            return nil
        }

        guard status == errSecSuccess else {
            throw KeychainError.operationFailed(status)
        }

        guard let data = result as? Data else {
            throw KeychainError.decodingFailed
        }

        return data
    }

    // MARK: - Delete

    func delete(forKey key: String) throws {
        guard !key.isEmpty else {
            throw KeychainError.invalidKey
        }

        let status = SecItemDelete(
            baseQuery(forKey: key) as CFDictionary
        )

        guard status == errSecSuccess ||
              status == errSecItemNotFound else {
            throw KeychainError.operationFailed(status)
        }
    }

    func deleteAll() throws {
        var query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service
        ]

        if let accessGroup {
            query[kSecAttrAccessGroup as String] = accessGroup
        }

        let status = SecItemDelete(query as CFDictionary)

        guard status == errSecSuccess ||
              status == errSecItemNotFound else {
            throw KeychainError.operationFailed(status)
        }
    }

    // MARK: - Existence

    func contains(_ key: String) throws -> Bool {
        guard !key.isEmpty else {
            throw KeychainError.invalidKey
        }

        var query = baseQuery(forKey: key)
        query[kSecMatchLimit as String] = kSecMatchLimitOne
        query[kSecReturnAttributes as String] = false

        let status = SecItemCopyMatching(
            query as CFDictionary,
            nil
        )

        if status == errSecItemNotFound {
            return false
        }

        guard status == errSecSuccess else {
            throw KeychainError.operationFailed(status)
        }

        return true
    }

    // MARK: - Private Helpers

    private func baseQuery(forKey key: String) -> [String: Any] {
        var query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: key
        ]

        if let accessGroup {
            query[kSecAttrAccessGroup as String] = accessGroup
        }

        return query
    }
}

// MARK: - Keychain Errors

enum KeychainError: LocalizedError {

    case invalidKey
    case encodingFailed
    case decodingFailed
    case operationFailed(OSStatus)

    var errorDescription: String? {
        switch self {
        case .invalidKey:
            return "A valid Keychain key is required."

        case .encodingFailed:
            return "The value could not be encoded."

        case .decodingFailed:
            return "The stored Keychain value could not be decoded."

        case .operationFailed(let status):
            return "Keychain operation failed (OSStatus: \(status))."
        }
    }
}
