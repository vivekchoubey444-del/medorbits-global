//
//  DeepLinkHandler.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//

import Foundation
import SwiftUI
import Observation

@MainActor
@Observable
final class DeepLinkHandler {

    // MARK: - Dependencies

    private let router: AppRouter

    // MARK: - State

    private(set) var lastHandledURL: URL?
    private(set) var lastError: DeepLinkError?
    private(set) var isProcessing = false

    // MARK: - Configuration

    private let allowedCustomScheme = "medorbits"

    private let allowedHosts: Set<String> = [
        "medorbits.in",
        "www.medorbits.in"
    ]

    // MARK: - Initialization

    init(router: AppRouter) {
        self.router = router
    }

    // MARK: - Handle URL

    @discardableResult
    func handle(_ url: URL) -> Bool {
        guard !isProcessing else {
            lastError = .alreadyProcessing
            return false
        }

        guard isAllowedURL(url) else {
            lastError = .untrustedURL
            return false
        }

        guard let route = AppRoute.from(url: url) else {
            lastError = .unsupportedRoute
            return false
        }

        isProcessing = true
        defer { isProcessing = false }

        router.navigate(to: route)

        lastHandledURL = url
        lastError = nil

        return true
    }

    // MARK: - URL Validation

    private func isAllowedURL(_ url: URL) -> Bool {
        guard let scheme = url.scheme?.lowercased() else {
            return false
        }

        if scheme == allowedCustomScheme {
            return true
        }

        guard
            scheme == "https",
            let host = url.host?.lowercased(),
            allowedHosts.contains(host),
            url.port == nil || url.port == 443
        else {
            return false
        }

        return true
    }

    // MARK: - Reset

    func resetError() {
        lastError = nil
    }

    func resetState() {
        lastHandledURL = nil
        lastError = nil
        isProcessing = false
    }
}

// MARK: - Deep Link Errors

enum DeepLinkError: LocalizedError, Equatable {

    case untrustedURL
    case unsupportedRoute
    case alreadyProcessing

    var errorDescription: String? {
        switch self {

        case .untrustedURL:
            return "This link is not trusted or supported."

        case .unsupportedRoute:
            return "This destination is not available."

        case .alreadyProcessing:
            return "A link is already being processed."
        }
    }
}

// MARK: - SwiftUI Integration

struct DeepLinkHandlerModifier: ViewModifier {

    @State private var handler: DeepLinkHandler

    init(router: AppRouter) {
        _handler = State(
            initialValue: DeepLinkHandler(router: router)
        )
    }

    func body(content: Content) -> some View {
        content
            .onOpenURL { url in
                _ = handler.handle(url)
            }
    }
}

extension View {

    func medOrbitsDeepLinks(
        router: AppRouter
    ) -> some View {
        modifier(
            DeepLinkHandlerModifier(router: router)
        )
    }
}
