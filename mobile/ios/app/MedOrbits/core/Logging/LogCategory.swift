//
//  LogCategory.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//  Platform: iOS
//  Framework: Capacitor
//

import Foundation

enum LogCategory: String, CaseIterable, Codable, Sendable {

    // MARK: - Application Lifecycle

    case application = "Application"
    case lifecycle = "Lifecycle"
    case configuration = "Configuration"
    case environment = "Environment"

    // MARK: - Authentication

    case authentication = "Authentication"
    case authorization = "Authorization"
    case session = "Session"
    case biometrics = "Biometrics"

    // MARK: - Networking

    case networking = "Networking"
    case api = "API"
    case connectivity = "Connectivity"
    case synchronization = "Synchronization"

    // MARK: - Data and Storage

    case storage = "Storage"
    case database = "Database"
    case cache = "Cache"
    case persistence = "Persistence"

    // MARK: - Navigation and UI

    case navigation = "Navigation"
    case interface = "Interface"
    case accessibility = "Accessibility"
    case deepLinks = "DeepLinks"

    // MARK: - Business Modules

    case admissions = "Admissions"
    case courses = "Courses"
    case colleges = "Colleges"
    case universities = "Universities"
    case scholarships = "Scholarships"
    case applications = "Applications"
    case studentServices = "StudentServices"
    case careerGuidance = "CareerGuidance"
    case recruitment = "Recruitment"
    case internships = "Internships"

    // MARK: - Documents and Files

    case documents = "Documents"
    case fileManagement = "FileManagement"
    case uploads = "Uploads"
    case downloads = "Downloads"

    // MARK: - Notifications

    case notifications = "Notifications"
    case pushNotifications = "PushNotifications"
    case emailNotifications = "EmailNotifications"

    // MARK: - Payments

    case payments = "Payments"
    case subscriptions = "Subscriptions"
    case billing = "Billing"

    // MARK: - Security and Privacy

    case security = "Security"
    case privacy = "Privacy"
    case encryption = "Encryption"
    case permissions = "Permissions"

    // MARK: - Monitoring

    case analytics = "Analytics"
    case performance = "Performance"
    case diagnostics = "Diagnostics"
    case crashReporting = "CrashReporting"

    // MARK: - Development

    case testing = "Testing"
    case debugging = "Debugging"
    case integration = "Integration"
    case backgroundTasks = "BackgroundTasks"
    case unknown = "Unknown"
}
