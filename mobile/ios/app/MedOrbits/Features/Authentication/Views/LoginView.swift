//
//  FileManagerHelper.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//  Platform: iOS
//

import Foundation

enum FileManagerHelper {

    // MARK: - Directories

    static var documentsDirectory: URL {
        FileManager.default.urls(
            for: .documentDirectory,
            in: .userDomainMask
        )[0]
    }

    static var cachesDirectory: URL {
        FileManager.default.urls(
            for: .cachesDirectory,
            in: .userDomainMask
        )[0]
    }

    static var temporaryDirectory: URL {
        FileManager.default.temporaryDirectory
    }

    static var applicationSupportDirectory: URL {
        FileManager.default.urls(
            for: .applicationSupportDirectory,
            in: .userDomainMask
        )[0]
    }

    // MARK: - Directory Management

    @discardableResult
    static func createDirectory(
        at url: URL,
        withIntermediateDirectories: Bool = true
    ) throws -> URL {

        try FileManager.default.createDirectory(
            at: url,
            withIntermediateDirectories: withIntermediateDirectories
        )

        return url
    }

    static func createApplicationDirectory(
        named name: String
    ) throws -> URL {

        guard isValidDirectoryName(name) else {
            throw FileManagerHelperError.invalidPath
        }

        let directory = applicationSupportDirectory
            .appendingPathComponent(name, isDirectory: true)

        try createDirectory(at: directory)

        return directory
    }

    // MARK: - File Operations

    @discardableResult
    static func copy(
        from source: URL,
        to destination: URL,
        overwrite: Bool = false
    ) throws -> URL {

        guard FileManager.default.fileExists(
            atPath: source.path
        ) else {
            throw FileManagerHelperError.fileNotFound
        }

        if FileManager.default.fileExists(
            atPath: destination.path
        ) {
            guard overwrite else {
                throw FileManagerHelperError.destinationExists
            }

            try FileManager.default.removeItem(at: destination)
        }

        try createDirectory(
            at: destination.deletingLastPathComponent()
        )

        try FileManager.default.copyItem(
            at: source,
            to: destination
        )

        return destination
    }

    @discardableResult
    static func move(
        from source: URL,
        to destination: URL,
        overwrite: Bool = false
    ) throws -> URL {

        guard FileManager.default.fileExists(
            atPath: source.path
        ) else {
            throw FileManagerHelperError.fileNotFound
        }

        if FileManager.default.fileExists(
            atPath: destination.path
        ) {
            guard overwrite else {
                throw FileManagerHelperError.destinationExists
            }

            try FileManager.default.removeItem(at: destination)
        }

        try createDirectory(
            at: destination.deletingLastPathComponent()
        )

        try FileManager.default.moveItem(
            at: source,
            to: destination
        )

        return destination
    }

    static func remove(at url: URL) throws {
        guard FileManager.default.fileExists(
            atPath: url.path
        ) else {
            return
        }

        try FileManager.default.removeItem(at: url)
    }

    // MARK: - File Information

    static func exists(at url: URL) -> Bool {
        FileManager.default.fileExists(atPath: url.path)
    }

    static func fileSize(at url: URL) throws -> Int64 {
        let attributes = try FileManager.default.attributesOfItem(
            atPath: url.path
        )

        return (attributes[.size] as? NSNumber)?.int64Value ?? 0
    }

    static func modificationDate(at url: URL) throws -> Date? {
        let attributes = try FileManager.default.attributesOfItem(
            atPath: url.path
        )

        return attributes[.modificationDate] as? Date
    }

    static func isDirectory(at url: URL) -> Bool {
        var isDirectory: ObjCBool = false

        let exists = FileManager.default.fileExists(
            atPath: url.path,
            isDirectory: &isDirectory
        )

        return exists && isDirectory.boolValue
    }

    // MARK: - File Listing

    static func contents(
        of directory: URL,
        includingPropertiesForKeys keys: [URLResourceKey] = [
            .fileSizeKey,
            .contentModificationDateKey,
            .isDirectoryKey
        ]
    ) throws -> [URL] {

        try FileManager.default.contentsOfDirectory(
            at: directory,
            includingPropertiesForKeys: keys,
            options: [.skipsHiddenFiles]
        )
    }

    // MARK: - Storage Management

    static func availableDiskSpace() throws -> Int64 {
        let values = try documentsDirectory.resourceValues(
            forKeys: [.volumeAvailableCapacityForImportantUsageKey]
        )

        return values.volumeAvailableCapacityForImportantUsage ?? 0
    }

    static func clearCache() throws {
        let cache = cachesDirectory

        guard exists(at: cache) else { return }

        for item in try contents(of: cache) {
            try remove(at: item)
        }
    }

    static func clearTemporaryFiles() throws {
        let temporary = temporaryDirectory

        for item in try contents(of: temporary) {
            try remove(at: item)
        }
    }

    // MARK: - Security

    static func excludeFromBackup(_ url: URL) throws {
        var resourceURL = url
        var values = URLResourceValues()
        values.isExcludedFromBackup = true

        try resourceURL.setResourceValues(values)
    }

    static func setFileProtection(
        _ protection: FileProtectionType,
        at url: URL
    ) throws {

        try FileManager.default.setAttributes(
            [.protectionKey: protection],
            ofItemAtPath: url.path
        )
    }

    // MARK: - Validation

    private static func isValidDirectoryName(
        _ name: String
    ) -> Bool {

        guard !name.isEmpty,
              name != ".",
              name != ".." else {
            return false
        }

        let forbiddenCharacters = CharacterSet(
            charactersIn: "/:\\"
        )

        return name.rangeOfCharacter(
            from: forbiddenCharacters
        ) == nil
    }
}

// MARK: - File Manager Errors

enum FileManagerHelperError: LocalizedError {

    case invalidPath
    case fileNotFound
    case destinationExists

    var errorDescription: String? {
        switch self {
        case .invalidPath:
            return "The specified file path is invalid."

        case .fileNotFound:
            return "The requested file does not exist."

        case .destinationExists:
            return "The destination already exists."
        }
    }
}
