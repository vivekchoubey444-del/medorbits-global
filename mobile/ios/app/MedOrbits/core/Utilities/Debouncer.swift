//
//  Debouncer.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//  Platform: iOS
//

import Foundation

@MainActor
final class Debouncer {

    // MARK: - Properties

    private var task: Task<Void, Never>?
    private let delay: Duration

    // MARK: - Initialization

    init(delay: Duration = .milliseconds(400)) {
        self.delay = delay
    }

    // MARK: - Debounce

    func debounce(
        action: @escaping @MainActor @Sendable () async -> Void
    ) {
        cancel()

        task = Task { @MainActor [delay] in
            do {
                try await Task.sleep(for: delay)
                try Task.checkCancellation()

                await action()
            } catch is CancellationError {
                // Expected when a newer action replaces this one.
            } catch {
                // Task.sleep cancellation is handled above.
            }
        }
    }

    // MARK: - Cancel

    func cancel() {
        task?.cancel()
        task = nil
    }

    // MARK: - State

    var isPending: Bool {
        task != nil
    }

    // MARK: - Cleanup

    deinit {
        task?.cancel()
    }
}
