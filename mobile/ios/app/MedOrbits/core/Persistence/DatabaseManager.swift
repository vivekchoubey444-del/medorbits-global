//
//  DatabaseManager.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//  Platform: iOS
//  Framework: Capacitor
//

import Foundation
import CoreData

@MainActor
final class DatabaseManager {

    // MARK: - Singleton

    static let shared = DatabaseManager()

    // MARK: - Configuration

    private enum Configuration {
        static let databaseName = "MedOrbitsDatabase"
        static let entityName = "StoredRecord"
        static let modelVersion = 1
    }

    // MARK: - Properties

    private let container: NSPersistentContainer
    private(set) var isInitialized = false

    var viewContext: NSManagedObjectContext {
        container.viewContext
    }

    // MARK: - Initialization

    private init() {
        let model = Self.createManagedObjectModel()

        container = NSPersistentContainer(
            name: Configuration.databaseName,
            managedObjectModel: model
        )

        container.viewContext.mergePolicy =
            NSMergeByPropertyObjectTrumpMergePolicy

        container.viewContext.automaticallyMergesChangesFromParent = true
    }

    // MARK: - Database Setup

    func initialize() async throws {
        guard !isInitialized else { return }

        try await withCheckedThrowingContinuation {
            (continuation: CheckedContinuation<Void, Error>) in

            container.loadPersistentStores { _, error in
                if let error {
                    continuation.resume(
                        throwing: DatabaseError.initializationFailed(
                            error.localizedDescription
                        )
                    )
                    return
                }

                continuation.resume()
            }
        }

        isInitialized = true
    }

    // MARK: - Save Record

    func save<T: Encodable & Sendable>(
        _ value: T,
        forKey key: String
    ) async throws {

        try ensureInitialized()
        try validateKey(key)

        let payload: Data

        do {
            payload = try JSONEncoder().encode(value)
        } catch {
            throw DatabaseError.encodingFailed
        }

        let context = container.newBackgroundContext()
        context.mergePolicy = NSMergeByPropertyObjectTrumpMergePolicy

        do {
            try await context.perform {
                let request = NSFetchRequest<NSManagedObject>(
                    entityName: Configuration.entityName
                )

                request.predicate = NSPredicate(
                    format: "key == %@",
                    key
                )

                request.fetchLimit = 1

                let record = try context.fetch(request).first
                    ?? NSManagedObject(
                        entity: NSEntityDescription.entity(
                            forEntityName: Configuration.entityName,
                            in: context
                        )!,
                        insertInto: context
                    )

                record.setValue(key, forKey: "key")
                record.setValue(payload, forKey: "payload")
                record.setValue(Date(), forKey: "updatedAt")

                if context.hasChanges {
                    try context.save()
                }
            }
        } catch let error as DatabaseError {
            throw error
        } catch {
            throw DatabaseError.saveFailed(
                error.localizedDescription
            )
        }
    }

    // MARK: - Fetch Record

    func fetch<T: Decodable & Sendable>(
        _ type: T.Type,
        forKey key: String
    ) async throws -> T? {

        try ensureInitialized()
        try validateKey(key)

        let context = container.newBackgroundContext()

        let payload: Data?

        do {
            payload = try await context.perform {
                let request = NSFetchRequest<NSManagedObject>(
                    entityName: Configuration.entityName
                )

                request.predicate = NSPredicate(
                    format: "key == %@",
                    key
                )

                request.fetchLimit = 1

                return try context.fetch(request)
                    .first?
                    .value(forKey: "payload") as? Data
            }
        } catch {
            throw DatabaseError.fetchFailed(
                error.localizedDescription
            )
        }

        guard let payload else {
            return nil
        }

        do {
            return try JSONDecoder().decode(type, from: payload)
        } catch {
            throw DatabaseError.decodingFailed
        }
    }

    // MARK: - Delete Record

    func delete(forKey key: String) async throws {
        try ensureInitialized()
        try validateKey(key)

        let context = container.newBackgroundContext()

        do {
            try await context.perform {
                let request = NSFetchRequest<NSManagedObject>(
                    entityName: Configuration.entityName
                )

                request.predicate = NSPredicate(
                    format: "key == %@",
                    key
                )

                let records = try context.fetch(request)

                records.forEach(context.delete)

                if context.hasChanges {
                    try context.save()
                }
            }
        } catch {
            throw DatabaseError.deleteFailed(
                error.localizedDescription
            )
        }
    }

    // MARK: - Database Maintenance

    func clearDatabase() async throws {
        try ensureInitialized()

        let context = container.newBackgroundContext()

        do {
            try await context.perform {
                let request = NSFetchRequest<NSFetchRequestResult>(
                    entityName: Configuration.entityName
                )

                let deleteRequest = NSBatchDeleteRequest(
                    fetchRequest: request
                )

                deleteRequest.resultType = .resultTypeObjectIDs

                let result = try context.execute(deleteRequest)
                    as? NSBatchDeleteResult

                if let objectIDs = result?.result
                    as? [NSManagedObjectID] {

                    NSManagedObjectContext.mergeChanges(
                        fromRemoteContextSave: [
                            NSDeletedObjectsKey: objectIDs
                        ],
                        into: [self.container.viewContext]
                    )
                }
            }
        } catch {
            throw DatabaseError.deleteFailed(
                error.localizedDescription
            )
        }
    }

    // MARK: - Record Inspection

    func contains(key: String) async throws -> Bool {
        try ensureInitialized()
        try validateKey(key)

        let context = container.newBackgroundContext()

        do {
            return try await context.perform {
                let request = NSFetchRequest<NSFetchRequestResult>(
                    entityName: Configuration.entityName
                )

                request.predicate = NSPredicate(
                    format: "key == %@",
                    key
                )

                request.fetchLimit = 1

                return try context.count(for: request) > 0
            }
        } catch {
            throw DatabaseError.fetchFailed(
                error.localizedDescription
            )
        }
    }

    // MARK: - Private Helpers

    private func ensureInitialized() throws {
        guard isInitialized else {
            throw DatabaseError.notInitialized
        }
    }

    private func validateKey(_ key: String) throws {
        guard !key.trimmingCharacters(
            in: .whitespacesAndNewlines
        ).isEmpty else {
            throw DatabaseError.invalidKey
        }
    }

    // MARK: - Core Data Model

    private static func createManagedObjectModel()
        -> NSManagedObjectModel {

        let model = NSManagedObjectModel()

        let entity = NSEntityDescription()
        entity.name = Configuration.entityName
        entity.managedObjectClassName = "NSManagedObject"

        let keyAttribute = NSAttributeDescription()
        keyAttribute.name = "key"
        keyAttribute.attributeType = .stringAttributeType
        keyAttribute.isOptional = false

        let payloadAttribute = NSAttributeDescription()
        payloadAttribute.name = "payload"
        payloadAttribute.attributeType = .binaryDataAttributeType
        payloadAttribute.isOptional = false
        payloadAttribute.allowsExternalBinaryDataStorage = true

        let updatedAtAttribute = NSAttributeDescription()
        updatedAtAttribute.name = "updatedAt"
        updatedAtAttribute.attributeType = .dateAttributeType
        updatedAtAttribute.isOptional = false

        entity.properties = [
            keyAttribute,
            payloadAttribute,
            updatedAtAttribute
        ]

        entity.uniquenessConstraints = [["key"]]

        model.entities = [entity]

        return model
    }
}

// MARK: - Database Errors

enum DatabaseError: LocalizedError {

    case initializationFailed(String)
    case notInitialized
    case invalidKey
    case encodingFailed
    case decodingFailed
    case saveFailed(String)
    case fetchFailed(String)
    case deleteFailed(String)

    var errorDescription: String? {
        switch self {
        case .initializationFailed:
            return "The local database could not be initialized."

        case .notInitialized:
            return "The database has not been initialized."

        case .invalidKey:
            return "A valid database key is required."

        case .encodingFailed:
            return "The data could not be encoded."

        case .decodingFailed:
            return "The stored data could not be decoded."

        case .saveFailed:
            return "The database could not save the record."

        case .fetchFailed:
            return "The database could not retrieve the record."

        case .deleteFailed:
            return "The database could not delete the record."
        }
    }
}
