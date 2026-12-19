//
//  APIEndpoint.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//  Platform: iOS
//  Framework: Capacitor
//

import Foundation

enum APIEndpoint: Sendable {

    // MARK: - Authentication

    case login
    case register
    case logout
    case refreshToken
    case forgotPassword
    case resetPassword
    case verifyEmail
    case verifyOTP

    // MARK: - User

    case currentUser
    case updateProfile
    case deleteAccount
    case uploadProfileImage

    // MARK: - Admissions

    case admissions
    case admissionDetails(String)
    case submitAdmission
    case updateAdmission(String)
    case cancelAdmission(String)

    // MARK: - Education

    case courses
    case courseDetails(String)
    case colleges
    case collegeDetails(String)
    case universities
    case universityDetails(String)
    case scholarships
    case scholarshipDetails(String)

    // MARK: - Student Services

    case studentServices
    case careerGuidance
    case internships
    case jobs

    // MARK: - Documents

    case documents
    case uploadDocument
    case downloadDocument(String)
    case deleteDocument(String)

    // MARK: - Notifications

    case notifications
    case markNotificationRead(String)
    case registerDeviceToken

    // MARK: - Subscriptions

    case subscriptions
    case subscriptionDetails(String)
    case createSubscription
    case cancelSubscription(String)

    // MARK: - Support

    case supportTickets
    case createSupportTicket
    case supportTicketDetails(String)

    // MARK: - HTTP Method

    var method: String {
        switch self {
        case .login, .register, .logout, .refreshToken,
             .forgotPassword, .resetPassword, .verifyEmail,
             .verifyOTP, .submitAdmission, .uploadProfileImage,
             .uploadDocument, .registerDeviceToken,
             .createSubscription, .createSupportTicket:
            return APIConstants.Method.post

        case .updateProfile, .updateAdmission:
            return APIConstants.Method.patch

        case .deleteAccount, .cancelAdmission, .deleteDocument,
             .cancelSubscription:
            return APIConstants.Method.delete

        default:
            return APIConstants.Method.get
        }
    }

    // MARK: - Path

    var path: String {
        switch self {
        case .login:
            return "auth/login"
        case .register:
            return "auth/register"
        case .logout:
            return "auth/logout"
        case .refreshToken:
            return "auth/refresh"
        case .forgotPassword:
            return "auth/forgot-password"
        case .resetPassword:
            return "auth/reset-password"
        case .verifyEmail:
            return "auth/verify-email"
        case .verifyOTP:
            return "auth/verify-otp"

        case .currentUser:
            return "users/me"
        case .updateProfile:
            return "users/me"
        case .deleteAccount:
            return "users/me"
        case .uploadProfileImage:
            return "users/me/profile-image"

        case .admissions:
            return "admissions"
        case .admissionDetails(let id),
             .updateAdmission(let id),
             .cancelAdmission(let id):
            return "admissions/\(Self.encode(id))"
        case .submitAdmission:
            return "admissions"

        case .courses:
            return "courses"
        case .courseDetails(let id):
            return "courses/\(Self.encode(id))"
        case .colleges:
            return "colleges"
        case .collegeDetails(let id):
            return "colleges/\(Self.encode(id))"
        case .universities:
            return "universities"
        case .universityDetails(let id):
            return "universities/\(Self.encode(id))"
        case .scholarships:
            return "scholarships"
        case .scholarshipDetails(let id):
            return "scholarships/\(Self.encode(id))"

        case .studentServices:
            return "student-services"
        case .careerGuidance:
            return "career-guidance"
        case .internships:
            return "internships"
        case .jobs:
            return "jobs"

        case .documents:
            return "documents"
        case .uploadDocument:
            return "documents"
        case .downloadDocument(let id),
             .deleteDocument(let id):
            return "documents/\(Self.encode(id))"

        case .notifications:
            return "notifications"
        case .markNotificationRead(let id):
            return "notifications/\(Self.encode(id))/read"
        case .registerDeviceToken:
            return "notifications/device-token"

        case .subscriptions:
            return "subscriptions"
        case .subscriptionDetails(let id):
            return "subscriptions/\(Self.encode(id))"
        case .createSubscription:
            return "subscriptions"
        case .cancelSubscription(let id):
            return "subscriptions/\(Self.encode(id))"

        case .supportTickets:
            return "support/tickets"
        case .createSupportTicket:
            return "support/tickets"
        case .supportTicketDetails(let id):
            return "support/tickets/\(Self.encode(id))"
        }
    }

    // MARK: - Authentication Requirement

    var requiresAuthentication: Bool {
        switch self {
        case .login, .register, .forgotPassword,
             .resetPassword, .verifyEmail, .verifyOTP,
             .courses, .courseDetails,
             .colleges, .collegeDetails,
             .universities, .universityDetails,
             .scholarships, .scholarshipDetails:
            return false

        default:
            return true
        }
    }

    // MARK: - Request Construction

    func makeRequest(
        queryItems: [URLQueryItem] = [],
        headers: [String: String] = [:],
        body: Data? = nil
    ) -> APIRequest {
        APIRequest(
            path: path,
            method: method,
            queryItems: queryItems,
            headers: headers,
            body: body,
            requiresAuthentication: requiresAuthentication
        )
    }

    // MARK: - Identifier Encoding

    private static func encode(_ identifier: String) -> String {
        identifier.addingPercentEncoding(
            withAllowedCharacters: .urlPathAllowed
                .subtracting(CharacterSet(charactersIn: "/?#"))
        ) ?? identifier
    }
}
