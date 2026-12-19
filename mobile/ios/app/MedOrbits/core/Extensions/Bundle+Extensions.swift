//
//  Bundle+Extensions.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//  Platform: iOS
//  Framework: Capacitor
//

import Foundation

extension Bundle {

    // MARK: - Application Information

    var appDisplayName: String {
        infoDictionary?["CFBundleDisplayName"] as? String
        ?? infoDictionary?["CFBundleName"] as? String
        ?? "MedOrbits"
    }

    var appVersion: String {
        infoDictionary?["CFBundleShortVersionString"] as? String
        ?? "3.2.2"
    }

    var buildNumber: String {
        infoDictionary?["CFBundleVersion"] as? String
        ?? "1"
    }

    var bundleIdentifierValue: String {
        bundleIdentifier ?? "com.medorbits.app"
    }

    var appEnvironment: String {
        infoDictionary?["APP_ENVIRONMENT"] as? String
        ?? "development"
    }

    // MARK: - API Configuration

    var apiBaseURL: URL? {
        guard
            let value = infoDictionary?["API_BASE_URL"] as? String,
            let url = URL(string: value),
            let scheme = url.scheme?.lowercased(),
            ["https", "http"].contains(scheme),
            url.host != nil
        else {
            return nil
        }

        return url
    }

    // MARK: - Build Information

    var isDebugBuild: Bool {
        #if DEBUG
        return true
        #else
        return false
        #endif
    }

    var isReleaseBuild: Bool {
        !isDebugBuild
    }

    var isDevelopmentEnvironment: Bool {
        appEnvironment.lowercased() == "development"
    }

    var isStagingEnvironment: Bool {
        appEnvironment.lowercased() == "staging"
    }

    var isProductionEnvironment: Bool {
        appEnvironment.lowercased() == "production"
    }

    // MARK: - Typed Info.plist Access

    func stringValue(forKey key: String) -> String? {
        guard let value = infoDictionary?[key] as? String else {
            return nil
        }

        let trimmed = value.trimmingCharacters(
            in: .whitespacesAndNewlines
        )

        return trimmed.isEmpty ? nil : trimmed
    }

    func boolValue(forKey key: String, default defaultValue: Bool = false) -> Bool {
        guard let value = infoDictionary?[key] else {
            return defaultValue
        }

        if let number = value as? NSNumber {
            return number.boolValue
        }

        if let string = value as? String {
            switch string.lowercased() {
            case "true", "yes", "1":
                return true
            case "false", "no", "0":
                return false
            default:
                return defaultValue
            }
        }

        return defaultValue
    }

    func integerValue(forKey key: String, default defaultValue: Int = 0) -> Int {
        guard let value = infoDictionary?[key] else {
            return defaultValue
        }

        if let number = value as? NSNumber {
            return number.intValue
        }

        if let string = value as? String,
           let integer = Int(string) {
            return integer
        }

        return defaultValue
    }

    // MARK: - Validation

    func containsInfoValue(forKey key: String) -> Bool {
        stringValue(forKey: key) != nil
    }
}
