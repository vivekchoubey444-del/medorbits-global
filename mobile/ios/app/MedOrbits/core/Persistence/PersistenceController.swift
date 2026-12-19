//
//  PersistenceController.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//  Platform: iOS
//  Framework: Core Data
//

import Foundation
import CoreData

@MainActor
final class PersistenceController {

    // MARK: - Singleton

    static let shared = PersistenceController()

    // MARK: - Properties

    private(set) var isInitialized = false

    /// Uses the same Core Data context as DatabaseManager.
    /// Avoids opening a second persistent store.
    var viewContext: NSManagedObjectContext {
        DatabaseManager.shared.viewContext
    }

    // MARK: - Initialization

    private init() {}

    // MARK: - Setup

    func initialize() async throws {
        guard !isInitialized else { return }

        try await DatabaseManager.shared.initialize()
        configureContext()

        isInitialized = true
    }

    // MARK: - Context Configuration

    private func configureContext() {
        let context = viewContext

        context.mergePolicy =
            NSMergeByPropertyObjectTrumpMergePolicy

        context.automaticallyMergesChangesFromParent = true

        context.undoManager = nil

        context.shouldDeleteInaccessibleFaults = true
    }

    // MARK: - Save

    func saveContext() throws {
        guard isInitialized else {
            throw PersistenceError.notInitialized
        }

        guard viewContext.hasChanges else {
            return
        }

        do {
            try viewContext.save()
        } catch {
            viewContext.rollback()

            throw PersistenceError.saveFailed(
                error.localizedDescription
            )
        }
    }

    // MARK: - Background Context

    func newBackgroundContext() throws -> NSManagedObjectContext {
        guard isInitialized else {
            throw PersistenceError.notInitialized
        }

        let context = DatabaseManager.shared.viewContext
            .persistentStoreCoordinator

        let backgroundContext = NSManagedObjectContext(
            concurrencyType: .privateQueueConcurrencyType
        )

        backgroundContext.persistentStoreCoordinator = context
        backgroundContext.mergePolicy =
            NSMergeByPropertyObjectTrumpMergePolicy

        backgroundContext.undoManager = nil

        return backgroundContext
    }

    // MARK: - Perform Background Task

    func performBackgroundTask<T: Sendable>(
        _ operation: @escaping @Sendable (
            NSManagedObjectContext
        ) throws -> T
    ) async throws -> T {

        let context = try newBackgroundContext()

        return try await context.perform {
            do {
                let result = try operation(context)

                if context.hasChanges {
                    try context.save()
                }

                return result
            } catch {
                context.rollback()
                throw error
            }
        }
    }

    // MARK: - Reset

    func resetContext() throws {
        guard isInitialized else {
            throw PersistenceError.notInitialized
        }

        viewContext.reset()
    }
}

// MARK: - Persistence Errors

enum PersistenceError: LocalizedError {

    case notInitialized
    case saveFailed(String)
    case backgroundOperationFailed(String)

    var errorDescription: String? {
        switch self {
        case .notInitialized:
            return "Persistence controller has not been initialized."

        case .saveFailed:
            return "Unable to save local data."

        case .backgroundOperationFailed:
            return "The background persistence operation failed."
        }
    }
}
