//
//  SecureStorage.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//  Platform: iOS
//

import Foundation

actor SecureStorage {

    // MARK: - Singleton

    static let shared = SecureStorage()

    // MARK: - Configuration

    private let keychain = KeychainManager.shared
    private let encoder = JSONEncoder()
    private let decoder = JSONDecoder()

    private let namespace = "com.medorbits.secure"

    private enum Keys {
        static let accessToken = "accessToken"
        static let refreshToken = "refreshToken"
        static let userIdentifier = "userIdentifier"
        static let biometricEnabled = "biometricEnabled"
    }

    private init() {}

    // MARK: - String Storage

    func save(
        _ value: String,
        forKey key: String
    ) throws {
        try keychain.save(
            value,
            forKey: namespaced(key),
            accessibility: kSecAttrAccessibleWhenUnlockedThisDeviceOnly
        )
    }

    func read(forKey key: String) throws -> String? {
        try keychain.read(forKey: namespaced(key))
    }

    // MARK: - Data Storage

    func saveData(
        _ data: Data,
        forKey key: String
    ) throws {
        try keychain.saveData(
            data,
            forKey: namespaced(key),
            accessibility: kSecAttrAccessibleWhenUnlockedThisDeviceOnly
        )
    }

    func readData(forKey key: String) throws -> Data? {
        try keychain.readData(forKey: namespaced(key))
    }

    // MARK: - Codable Storage

    func save<T: Encodable>(
        _ value: T,
        forKey key: String
    ) throws {
        let data: Data

        do {
            data = try encoder.encode(value)
        } catch {
            throw SecureStorageError.encodingFailed
        }

        try saveData(data, forKey: key)
    }

    func read<T: Decodable>(
        _ type: T.Type,
        forKey key: String
    ) throws -> T? {
        guard let data = try readData(forKey: key) else {
            return nil
        }

        do {
            return try decoder.decode(type, from: data)
        } catch {
            throw SecureStorageError.decodingFailed
        }
    }

    // MARK: - Authentication Tokens

    func saveAccessToken(_ token: String) throws {
        try save(token, forKey: Keys.accessToken)
    }

    func accessToken() throws -> String? {
        try read(forKey: Keys.accessToken)
    }

    func saveRefreshToken(_ token: String) throws {
        try save(token, forKey: Keys.refreshToken)
    }

    func refreshToken() throws -> String? {
        try read(forKey: Keys.refreshToken)
    }

    func saveTokens(
        accessToken: String,
        refreshToken: String
    ) throws {
        try saveAccessToken(accessToken)
        try saveRefreshToken(refreshToken)
    }

    func clearTokens() throws {
        try remove(Keys.accessToken)
        try remove(Keys.refreshToken)
    }

    // MARK: - User Identifier

    func saveUserIdentifier(_ identifier: String) throws {
        try save(identifier, forKey: Keys.userIdentifier)
    }

    func userIdentifier() throws -> String? {
        try read(forKey: Keys.userIdentifier)
    }

    // MARK: - Biometric Preference

    func setBiometricEnabled(_ enabled: Bool) throws {
        try save(enabled, forKey: Keys.biometricEnabled)
    }

    func isBiometricEnabled() throws -> Bool {
        try read(Bool.self, forKey: Keys.biometricEnabled) ?? false
    }

    // MARK: - Key Management

    func contains(_ key: String) throws -> Bool {
        try keychain.contains(namespaced(key))
    }

    func remove(_ key: String) throws {
        try keychain.delete(forKey: namespaced(key))
    }

    func clearUserData() throws {
        try remove(Keys.userIdentifier)
        try clearTokens()
        try remove(Keys.biometricEnabled)
    }

    // MARK: - Private Helpers

    private func namespaced(_ key: String) -> String {
        "\(namespace).\(key)"
    }
}

// MARK: - Secure Storage Errors

enum SecureStorageError: LocalizedError {

    case encodingFailed
    case decodingFailed

    var errorDescription: String? {
        switch self {
        case .encodingFailed:
            return "Secure data could not be encoded."

        case .decodingFailed:
            return "Secure data could not be decoded."
        }
    }
}
