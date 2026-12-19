//
//  AppRoute.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//

import Foundation

enum AppRoute: Hashable {

    // MARK: - Authentication

    case login
    case register
    case forgotPassword
    case resetPassword(token: String)
    case otpVerification(destination: String)

    // MARK: - Main

    case home
    case dashboard
    case profile
    case settings
    case notifications

    // MARK: - Admissions

    case admissions
    case admissionDetails(id: String)
    case applications
    case applicationDetails(id: String)

    // MARK: - Education

    case courses
    case courseDetails(id: String)
    case colleges
    case collegeDetails(id: String)
    case universities
    case universityDetails(id: String)

    // MARK: - Student Services

    case documents
    case documentUpload
    case scholarships
    case careerGuidance
    case jobAssistance

    // MARK: - Support

    case helpCentre
    case faq
    case contactUs
    case about

    // MARK: - Legal

    case termsAndConditions
    case privacyPolicy
}

// MARK: - Route Path

extension AppRoute {

    var path: String {
        switch self {

        // Authentication
        case .login:
            return "/login"

        case .register:
            return "/register"

        case .forgotPassword:
            return "/forgot-password"

        case .resetPassword:
            return "/reset-password"

        case .otpVerification:
            return "/verify-otp"

        // Main
        case .home:
            return "/"

        case .dashboard:
            return "/dashboard"

        case .profile:
            return "/profile"

        case .settings:
            return "/settings"

        case .notifications:
            return "/notifications"

        // Admissions
        case .admissions:
            return "/admissions"

        case .admissionDetails(let id):
            return "/admissions/\(id)"

        case .applications:
            return "/applications"

        case .applicationDetails(let id):
            return "/applications/\(id)"

        // Education
        case .courses:
            return "/courses"

        case .courseDetails(let id):
            return "/courses/\(id)"

        case .colleges:
            return "/colleges"

        case .collegeDetails(let id):
            return "/colleges/\(id)"

        case .universities:
            return "/universities"

        case .universityDetails(let id):
            return "/universities/\(id)"

        // Student Services
        case .documents:
            return "/documents"

        case .documentUpload:
            return "/documents/upload"

        case .scholarships:
            return "/scholarships"

        case .careerGuidance:
            return "/career-guidance"

        case .jobAssistance:
            return "/job-assistance"

        // Support
        case .helpCentre:
            return "/help-centre"

        case .faq:
            return "/faq"

        case .contactUs:
            return "/contact"

        case .about:
            return "/about"

        // Legal
        case .termsAndConditions:
            return "/terms"

        case .privacyPolicy:
            return "/privacy-policy"
        }
    }
}

// MARK: - Deep Link Parsing

extension AppRoute {

    static func from(url: URL) -> AppRoute? {
        guard
            let components = URLComponents(
                url: url,
                resolvingAgainstBaseURL: false
            )
        else {
            return nil
        }

        let segments = components.path
            .split(separator: "/")
            .map(String.init)

        let path: String

        if url.scheme == "medorbits" {
            path = ([url.host].compactMap { $0 } + segments)
                .joined(separator: "/")
        } else {
            path = segments.joined(separator: "/")
        }

        switch path {

        case "login":
            return .login

        case "register":
            return .register

        case "forgot-password":
            return .forgotPassword

        case "dashboard":
            return .dashboard

        case "profile":
            return .profile

        case "settings":
            return .settings

        case "notifications":
            return .notifications

        case "admissions":
            return .admissions

        case "applications":
            return .applications

        case "courses":
            return .courses

        case "colleges":
            return .colleges

        case "universities":
            return .universities

        case "documents":
            return .documents

        case "documents/upload":
            return .documentUpload

        case "scholarships":
            return .scholarships

        case "career-guidance":
            return .careerGuidance

        case "job-assistance":
            return .jobAssistance

        case "help-centre":
            return .helpCentre

        case "faq":
            return .faq

        case "contact":
            return .contactUs

        case "about":
            return .about

        case "terms":
            return .termsAndConditions

        case "privacy-policy":
            return .privacyPolicy

        case "reset-password":
            guard
                let token = components.queryItems?
                    .first(where: { $0.name == "token" })?
                    .value,
                !token.isEmpty
            else {
                return nil
            }

            return .resetPassword(token: token)

        case "verify-otp":
            guard
                let destination = components.queryItems?
                    .first(where: { $0.name == "destination" })?
                    .value,
                !destination.isEmpty
            else {
                return nil
            }

            return .otpVerification(destination: destination)

        default:
            return parseDynamicRoute(path)
        }
    }

    private static func parseDynamicRoute(
        _ path: String
    ) -> AppRoute? {

        let segments = path.split(separator: "/").map(String.init)

        guard segments.count == 2 else {
            return nil
        }

        let section = segments[0]
        let identifier = segments[1]

        guard !identifier.isEmpty else {
            return nil
        }

        switch section {
        case "admissions":
            return .admissionDetails(id: identifier)

        case "applications":
            return .applicationDetails(id: identifier)

        case "courses":
            return .courseDetails(id: identifier)

        case "colleges":
            return .collegeDetails(id: identifier)

        case "universities":
            return .universityDetails(id: identifier)

        default:
            return nil
        }
    }
}

// MARK: - URL Generation

extension AppRoute {

    func makeURL(
        scheme: String = "medorbits"
    ) -> URL? {

        var components = URLComponents()
        components.scheme = scheme

        let routePath = path
            .split(separator: "/")
            .map(String.init)

        if let first = routePath.first {
            components.host = first

            if routePath.count > 1 {
                components.path = "/" + routePath.dropFirst().joined(separator: "/")
            }
        }

        switch self {
        case .resetPassword(let token):
            components.queryItems = [
                URLQueryItem(name: "token", value: token)
            ]

        case .otpVerification(let destination):
            components.queryItems = [
                URLQueryItem(
                    name: "destination",
                    value: destination
                )
            ]

        default:
            break
        }

        return components.url
    }
}
