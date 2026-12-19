//
//  UserDefaultsManager.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//  Platform: iOS
//

import Foundation

@MainActor
final class UserDefaultsManager {

    // MARK: - Singleton

    static let shared = UserDefaultsManager()

    // MARK: - Properties

    private let defaults: UserDefaults
    private let encoder: JSONEncoder
    private let decoder: JSONDecoder

    // MARK: - Initialization

    private init(defaults: UserDefaults = .standard) {
        self.defaults = defaults
        self.encoder = JSONEncoder()
        self.decoder = JSONDecoder()
    }

    // MARK: - Basic Values

    func set(_ value: String?, forKey key: String) {
        defaults.set(value, forKey: key)
    }

    func set(_ value: Bool, forKey key: String) {
        defaults.set(value, forKey: key)
    }

    func set(_ value: Int, forKey key: String) {
        defaults.set(value, forKey: key)
    }

    func set(_ value: Double, forKey key: String) {
        defaults.set(value, forKey: key)
    }

    func set(_ value: Data?, forKey key: String) {
        defaults.set(value, forKey: key)
    }

    func string(forKey key: String) -> String? {
        defaults.string(forKey: key)
    }

    func bool(forKey key: String) -> Bool {
        defaults.bool(forKey: key)
    }

    func integer(forKey key: String) -> Int {
        defaults.integer(forKey: key)
    }

    func double(forKey key: String) -> Double {
        defaults.double(forKey: key)
    }

    func data(forKey key: String) -> Data? {
        defaults.data(forKey: key)
    }

    // MARK: - Codable Values

    func set<T: Encodable>(
        _ value: T,
        forKey key: String
    ) throws {
        let data = try encoder.encode(value)
        defaults.set(data, forKey: key)
    }

    func value<T: Decodable>(
        forKey key: String,
        as type: T.Type
    ) throws -> T? {
        guard let data = defaults.data(forKey: key) else {
            return nil
        }

        return try decoder.decode(type, from: data)
    }

    // MARK: - Key Management

    func contains(_ key: String) -> Bool {
        defaults.object(forKey: key) != nil
    }

    func remove(_ key: String) {
        defaults.removeObject(forKey: key)
    }

    func removeAll(keys: [String]) {
        keys.forEach {
            defaults.removeObject(forKey: $0)
        }
    }

    func synchronize() {
        defaults.synchronize()
    }

    // MARK: - Storage Utilities

    func dictionaryRepresentation() -> [String: Any] {
        defaults.dictionaryRepresentation()
    }

    func resetApplicationPreferences() {
        let keys = [
            StorageKeys.User.preferredLanguage,
            StorageKeys.User.preferredTheme,
            StorageKeys.User.notificationsEnabled,
            StorageKeys.User.onboardingCompleted
        ]

        removeAll(keys: keys)
    }

    // MARK: - Typed Preferences

    var preferredLanguage: String {
        get {
            string(
                forKey: StorageKeys.User.preferredLanguage
            ) ?? "en"
        }
        set {
            set(
                newValue,
                forKey: StorageKeys.User.preferredLanguage
            )
        }
    }

    var preferredTheme: String {
        get {
            string(
                forKey: StorageKeys.User.preferredTheme
            ) ?? "system"
        }
        set {
            set(
                newValue,
                forKey: StorageKeys.User.preferredTheme
            )
        }
    }

    var notificationsEnabled: Bool {
        get {
            guard contains(
                StorageKeys.User.notificationsEnabled
            ) else {
                return true
            }

            return bool(
                forKey: StorageKeys.User.notificationsEnabled
            )
        }
        set {
            set(
                newValue,
                forKey: StorageKeys.User.notificationsEnabled
            )
        }
    }
}
