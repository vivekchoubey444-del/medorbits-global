//
//  RouteConstants.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//  Platform: iOS
//  Framework: Capacitor
//

import Foundation

enum RouteConstants {

    // MARK: - URL Schemes

    enum URLScheme {
        static let app = "medorbits"
        static let https = "https"
    }

    // MARK: - Universal Links

    enum UniversalLink {
        static let domain = "medorbits.in"
        static let host = "www.medorbits.in"

        static let allowedHosts: Set<String> = [
            domain,
            host
        ]

        static let pathPrefix = "/"
    }

    // MARK: - Application Routes

    enum Path {
        static let home = "/"
        static let login = "/login"
        static let register = "/register"
        static let forgotPassword = "/forgot-password"
        static let resetPassword = "/reset-password"

        static let dashboard = "/dashboard"
        static let profile = "/profile"
        static let settings = "/settings"

        static let admissions = "/admissions"
        static let courses = "/courses"
        static let colleges = "/colleges"
        static let universities = "/universities"
        static let scholarships = "/scholarships"

        static let applications = "/applications"
        static let documents = "/documents"
        static let notifications = "/notifications"

        static let studentServices = "/student-services"
        static let careerGuidance = "/career-guidance"
        static let jobs = "/jobs"
        static let internships = "/internships"

        static let help = "/help"
        static let contact = "/contact"
        static let privacy = "/privacy-policy"
        static let terms = "/terms-and-conditions"
    }

    // MARK: - Deep Link Parameters

    enum QueryParameter {
        static let token = "token"
        static let code = "code"
        static let redirect = "redirect"
        static let applicationID = "applicationId"
        static let notificationID = "notificationId"
        static let source = "source"
    }

    // MARK: - Custom URL Handling

    static func isSupportedScheme(_ url: URL) -> Bool {
        guard let scheme = url.scheme?.lowercased() else {
            return false
        }

        return scheme == URLScheme.app
    }

    static func isSupportedUniversalLink(_ url: URL) -> Bool {
        guard
            let scheme = url.scheme?.lowercased(),
            scheme == URLScheme.https,
            let host = url.host?.lowercased()
        else {
            return false
        }

        return UniversalLink.allowedHosts.contains(host)
    }

    static func normalizedPath(from url: URL) -> String {
        let path = url.path.isEmpty ? Path.home : url.path

        if path.count > 1 {
            return path.hasSuffix("/")
                ? String(path.dropLast())
                : path
        }

        return path
    }

    static func isValidApplicationRoute(_ path: String) -> Bool {
        let normalized = path.hasPrefix("/") ? path : "/" + path

        return applicationRoutes.contains(normalized)
    }

    // MARK: - Registered Routes

    static let applicationRoutes: Set<String> = [
        Path.home,
        Path.login,
        Path.register,
        Path.forgotPassword,
        Path.resetPassword,
        Path.dashboard,
        Path.profile,
        Path.settings,
        Path.admissions,
        Path.courses,
        Path.colleges,
        Path.universities,
        Path.scholarships,
        Path.applications,
        Path.documents,
        Path.notifications,
        Path.studentServices,
        Path.careerGuidance,
        Path.jobs,
        Path.internships,
        Path.help,
        Path.contact,
        Path.privacy,
        Path.terms
    ]
}
