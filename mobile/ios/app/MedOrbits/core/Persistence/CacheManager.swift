//
//  CacheManager.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//  Platform: iOS
//  Framework: Capacitor
//

import Foundation

actor CacheManager {

    // MARK: - Configuration

    struct Configuration: Sendable {
        let directoryName: String
        let defaultExpiry: TimeInterval
        let maximumCacheSize: Int
        let allowsMemoryCache: Bool

        static let standard = Configuration(
            directoryName: "MedOrbitsCache",
            defaultExpiry: 15 * 60,
            maximumCacheSize: 100 * 1024 * 1024,
            allowsMemoryCache: true
        )
    }

    // MARK: - Cache Entry

    private struct CacheEntry: Codable {
        let data: Data
        let createdAt: Date
        let expiresAt: Date
    }

    // MARK: - Properties

    private let configuration: Configuration
    private let fileManager: FileManager
    private let cacheDirectory: URL

    private let memoryCache = NSCache<NSString, NSData>()

    // MARK: - Initialization

    init(
        configuration: Configuration = .standard,
        fileManager: FileManager = .default
    ) throws {
        self.configuration = configuration
        self.fileManager = fileManager

        let baseDirectory = try fileManager.url(
            for: .cachesDirectory,
            in: .userDomainMask,
            appropriateFor: nil,
            create: true
        )

        cacheDirectory = baseDirectory.appendingPathComponent(
            configuration.directoryName,
            isDirectory: true
        )

        try fileManager.createDirectory(
            at: cacheDirectory,
            withIntermediateDirectories: true
        )

        memoryCache.totalCostLimit = configuration.maximumCacheSize
    }

    // MARK: - Save

    func set<T: Encodable & Sendable>(
        _ value: T,
        forKey key: String,
        expiry: TimeInterval? = nil
    ) throws {

        guard !key.isEmpty else {
            throw APIError.invalidRequest
        }

        let encoder = JSONEncoder()
        encoder.dateEncodingStrategy = .iso8601

        let data: Data

        do {
            data = try encoder.encode(value)
        } catch {
            throw APIError.requestEncodingFailed
        }

        try store(
            data,
            forKey: key,
            expiry: expiry
        )
    }

    func set(
        _ data: Data,
        forKey key: String,
        expiry: TimeInterval? = nil
    ) throws {

        guard !key.isEmpty else {
            throw APIError.invalidRequest
        }

        try store(
            data,
            forKey: key,
            expiry: expiry
        )
    }

    private func store(
        _ data: Data,
        forKey key: String,
        expiry: TimeInterval?
    ) throws {

        let duration = expiry ?? configuration.defaultExpiry

        guard duration > 0 else {
            throw APIError.invalidConfiguration
        }

        let entry = CacheEntry(
            data: data,
            createdAt: Date(),
            expiresAt: Date().addingTimeInterval(duration)
        )

        let encoder = JSONEncoder()
        encoder.dateEncodingStrategy = .iso8601

        let encoded: Data

        do {
            encoded = try encoder.encode(entry)
        } catch {
            throw APIError.requestEncodingFailed
        }

        let destination = fileURL(forKey: key)

        do {
            try encoded.write(
                to: destination,
                options: .atomic
            )
        } catch {
            throw APIError.unknown
        }

        if configuration.allowsMemoryCache {
            memoryCache.setObject(
                data as NSData,
                forKey: key as NSString,
                cost: data.count
            )
        }
    }

    // MARK: - Retrieve

    func get<T: Decodable & Sendable>(
        _ type: T.Type,
        forKey key: String
    ) throws -> T? {

        guard let data = getData(forKey: key) else {
            return nil
        }

        do {
            let decoder = JSONDecoder()
            decoder.dateDecodingStrategy = .iso8601

            return try decoder.decode(type, from: data)
        } catch {
            throw APIError.responseDecodingFailed
        }
    }

    func getData(forKey key: String) -> Data? {

        guard !key.isEmpty else {
            return nil
        }

        if configuration.allowsMemoryCache,
           let cached = memoryCache.object(
               forKey: key as NSString
           ) {
            return cached as Data
        }

        let source = fileURL(forKey: key)

        guard fileManager.fileExists(atPath: source.path),
              let encoded = try? Data(contentsOf: source),
              let entry = try? JSONDecoder().decode(
                  CacheEntry.self,
                  from: encoded
              ) else {
            return nil
        }

        guard entry.expiresAt > Date() else {
            remove(forKey: key)
            return nil
        }

        if configuration.allowsMemoryCache {
            memoryCache.setObject(
                entry.data as NSData,
                forKey: key as NSString,
                cost: entry.data.count
            )
        }

        return entry.data
    }

    // MARK: - Remove

    func remove(forKey key: String) {
        guard !key.isEmpty else { return }

        memoryCache.removeObject(forKey: key as NSString)

        let fileURL = fileURL(forKey: key)

        try? fileManager.removeItem(at: fileURL)
    }

    func clear() throws {
        memoryCache.removeAllObjects()

        guard fileManager.fileExists(
            atPath: cacheDirectory.path
        ) else {
            return
        }

        do {
            try fileManager.removeItem(at: cacheDirectory)

            try fileManager.createDirectory(
                at: cacheDirectory,
                withIntermediateDirectories: true
            )
        } catch {
            throw APIError.unknown
        }
    }

    // MARK: - Cache Inspection

    func contains(_ key: String) -> Bool {
        getData(forKey: key) != nil
    }

    func cacheSize() -> Int64 {
        guard let files = try? fileManager.contentsOfDirectory(
            at: cacheDirectory,
            includingPropertiesForKeys: [.fileSizeKey]
        ) else {
            return 0
        }

        return files.reduce(Int64(0)) { total, url in
            let size = (try? url.resourceValues(
                forKeys: [.fileSizeKey]
            ).fileSize) ?? 0

            return total + Int64(size)
        }
    }

    // MARK: - Expiry Management

    func removeExpiredEntries() {
        guard let files = try? fileManager.contentsOfDirectory(
            at: cacheDirectory,
            includingPropertiesForKeys: nil
        ) else {
            return
        }

        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .iso8601

        for url in files {
            guard let data = try? Data(contentsOf: url),
                  let entry = try? decoder.decode(
                      CacheEntry.self,
                      from: data
                  ) else {
                try? fileManager.removeItem(at: url)
                continue
            }

            if entry.expiresAt <= Date() {
                try? fileManager.removeItem(at: url)
            }
        }

        memoryCache.removeAllObjects()
    }

    // MARK: - File Helpers

    private func fileURL(forKey key: String) -> URL {
        let safeKey = Data(key.utf8)
            .base64EncodedString()
            .replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "=", with: "")

        return cacheDirectory.appendingPathComponent(
            safeKey,
            isDirectory: false
        )
    }
}
