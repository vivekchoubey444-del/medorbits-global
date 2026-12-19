//
//  AppLogger.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//  Platform: iOS
//  Framework: Capacitor
//

import Foundation
import os

enum AppLogger {

    // MARK: - Categories

    enum Category: String {
        case application = "Application"
        case authentication = "Authentication"
        case networking = "Networking"
        case storage = "Storage"
        case database = "Database"
        case navigation = "Navigation"
        case notifications = "Notifications"
        case payments = "Payments"
        case admissions = "Admissions"
        case documents = "Documents"
        case security = "Security"
        case analytics = "Analytics"
        case performance = "Performance"
    }

    // MARK: - Log Levels

    enum Level {
        case debug
        case info
        case notice
        case warning
        case error
        case critical
    }

    // MARK: - Logger

    private static let subsystem =
        Bundle.main.bundleIdentifier ?? "com.medorbits.app"

    private static let loggers: [Category: Logger] = {
        Dictionary(
            uniqueKeysWithValues: Category.allCases.map {
                ($0, Logger(subsystem: subsystem, category: $0.rawValue))
            }
        )
    }()

    // MARK: - Public Logging Methods

    static func debug(
        _ message: String,
        category: Category = .application,
        file: String = #fileID,
        function: String = #function,
        line: Int = #line
    ) {
        log(
            message,
            level: .debug,
            category: category,
            file: file,
            function: function,
            line: line
        )
    }

    static func info(
        _ message: String,
        category: Category = .application,
        file: String = #fileID,
        function: String = #function,
        line: Int = #line
    ) {
        log(
            message,
            level: .info,
            category: category,
            file: file,
            function: function,
            line: line
        )
    }

    static func notice(
        _ message: String,
        category: Category = .application,
        file: String = #fileID,
        function: String = #function,
        line: Int = #line
    ) {
        log(
            message,
            level: .notice,
            category: category,
            file: file,
            function: function,
            line: line
        )
    }

    static func warning(
        _ message: String,
        category: Category = .application,
        file: String = #fileID,
        function: String = #function,
        line: Int = #line
    ) {
        log(
            message,
            level: .warning,
            category: category,
            file: file,
            function: function,
            line: line
        )
    }

    static func error(
        _ message: String,
        category: Category = .application,
        file: String = #fileID,
        function: String = #function,
        line: Int = #line
    ) {
        log(
            message,
            level: .error,
            category: category,
            file: file,
            function: function,
            line: line
        )
    }

    static func critical(
        _ message: String,
        category: Category = .application,
        file: String = #fileID,
        function: String = #function,
        line: Int = #line
    ) {
        log(
            message,
            level: .critical,
            category: category,
            file: file,
            function: function,
            line: line
        )
    }

    // MARK: - Core Logger

    private static func log(
        _ message: String,
        level: Level,
        category: Category,
        file: String,
        function: String,
        line: Int
    ) {
        guard loggingEnabled else { return }

        let logger = loggers[category] ??
            Logger(subsystem: subsystem, category: category.rawValue)

        let context = "\(file):\(line) \(function) -- \(message)"

        switch level {
        case .debug:
            logger.debug("\(context, privacy: .private)")
        case .info:
            logger.info("\(context, privacy: .private)")
        case .notice:
            logger.notice("\(context, privacy: .private)")
        case .warning:
            logger.warning("\(context, privacy: .private)")
        case .error:
            logger.error("\(context, privacy: .private)")
        case .critical:
            logger.critical("\(context, privacy: .private)")
        }
    }

    // MARK: - Configuration

    private static var loggingEnabled: Bool {
        #if DEBUG
        return true
        #else
        return Bundle.main.boolValue(
            forKey: "ENABLE_APP_LOGGING",
            default: false
        )
        #endif
    }
}

// MARK: - Category Enumeration

extension AppLogger.Category: CaseIterable {}
