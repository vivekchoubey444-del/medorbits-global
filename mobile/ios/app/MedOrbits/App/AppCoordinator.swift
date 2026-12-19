//
//  AppCoordinator.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//  Platform: iOS
//  Framework: Capacitor
//

import Foundation
import Observation

@MainActor
@Observable
final class AppCoordinator {

    // MARK: - Application State

    enum AppState: Equatable {
        case launching
        case onboarding
        case unauthenticated
        case authenticated
        case maintenance
        case failed(String)
    }

    // MARK: - Destinations

    enum Destination: String, Hashable {
        case dashboard
        case admissions
        case neet
        case colleges
        case universities
        case applications
        case documents
        case payments
        case subscriptions
        case scholarships
        case careerGuidance
        case jobs
        case internships
        case notifications
        case profile
        case settings
        case helpCentre
    }

    // MARK: - Dependencies

    private let sessionManager: SessionManaging
    private let onboardingStore: OnboardingStoring

    // MARK: - State

    private(set) var appState: AppState = .launching

    private(set) var navigationPath: [Destination] = []

    private(set) var selectedTab: AppTab = .home

    private(set) var pendingDeepLink: URL?

    private(set) var errorMessage: String?

    private(set) var isLoading = false

    // MARK: - Initialization

    init(
        sessionManager: SessionManaging,
        onboardingStore: OnboardingStoring
    ) {
        self.sessionManager = sessionManager
        self.onboardingStore = onboardingStore
    }

    // MARK: - Startup

    func start() async {
        guard appState == .launching else {
            return
        }

        isLoading = true
        defer { isLoading = false }

        if !onboardingStore.hasCompletedOnboarding {
            appState = .onboarding
            return
        }

        do {
            let authenticated =
                try await sessionManager.restoreSession()

            appState = authenticated
                ? .authenticated
                : .unauthenticated

            processPendingDeepLink()

        } catch {
            errorMessage = error.localizedDescription
            appState = .unauthenticated
        }
    }

    // MARK: - Authentication

    func authenticationDidComplete() {
        errorMessage = nil
        appState = .authenticated
        processPendingDeepLink()
    }

    func logout() async {
        isLoading = true
        defer { isLoading = false }

        do {
            try await sessionManager.clearSession()

            navigationPath.removeAll()
            selectedTab = .home
            pendingDeepLink = nil
            errorMessage = nil
            appState = .unauthenticated

        } catch {
            errorMessage = error.localizedDescription
        }
    }

    // MARK: - Onboarding

    func completeOnboarding() {
        onboardingStore.markCompleted()
        appState = .unauthenticated
    }

    // MARK: - Navigation

    func navigate(to destination: Destination) {
        guard appState == .authenticated else {
            return
        }

        navigationPath.append(destination)
    }

    func popToRoot() {
        navigationPath.removeAll()
    }

    func goBack() {
        guard !navigationPath.isEmpty else {
            return
        }

        navigationPath.removeLast()
    }

    func selectTab(_ tab: AppTab) {
        guard appState == .authenticated else {
            return
        }

        selectedTab = tab
        popToRoot()
    }

    // MARK: - Deep Links

    func handleDeepLink(_ url: URL) {
        guard isSupportedURL(url) else {
            errorMessage = "Unsupported application link."
            return
        }

        guard appState == .authenticated else {
            pendingDeepLink = url

            if appState != .launching &&
                appState != .onboarding {
                appState = .unauthenticated
            }

            return
        }

        routeDeepLink(url)
    }

    private func processPendingDeepLink() {
        guard
            let url = pendingDeepLink,
            appState == .authenticated
        else {
            return
        }

        pendingDeepLink = nil
        routeDeepLink(url)
    }

    private func isSupportedURL(_ url: URL) -> Bool {
        guard let scheme = url.scheme?.lowercased() else {
            return false
        }

        if scheme == "medorbits" {
            return true
        }

        guard scheme == "https" else {
            return false
        }

        return [
            "medorbits.in",
            "www.medorbits.in"
        ].contains(url.host?.lowercased() ?? "")
    }

    private func routeDeepLink(_ url: URL) {
        let components = url.pathComponents
            .filter { $0 != "/" }
            .map { $0.lowercased() }

        let routeComponents: [String]

        if url.scheme?.lowercased() == "medorbits" {
            routeComponents = [
                url.host?.lowercased()
            ].compactMap { $0 } + components
        } else {
            routeComponents = components
        }

        guard let route = routeComponents.first else {
            return
        }

        let destination: Destination?

        switch route {
        case "dashboard":
            destination = .dashboard
        case "admissions":
            destination = .admissions
        case "neet":
            destination = .neet
        case "colleges":
            destination = .colleges
        case "universities":
            destination = .universities
        case "applications":
            destination = .applications
        case "documents":
            destination = .documents
        case "payments":
            destination = .payments
        case "subscriptions":
            destination = .subscriptions
        case "scholarships":
            destination = .scholarships
        case "career":
            destination = .careerGuidance
        case "jobs":
            destination = .jobs
        case "internships":
            destination = .internships
        case "notifications":
            destination = .notifications
        case "profile":
            destination = .profile
        case "settings":
            destination = .settings
        case "help":
            destination = .helpCentre
        default:
            destination = nil
        }

        guard let destination else {
            errorMessage = "Unknown application destination."
            return
        }

        navigate(to: destination)
    }

    // MARK: - Error Handling

    func clearError() {
        errorMessage = nil
    }

    func showMaintenanceScreen() {
        appState = .maintenance
    }

    func showFailure(_ message: String) {
        errorMessage = message
        appState = .failed(message)
    }

    func retryStartup() async {
        appState = .launching
        errorMessage = nil
        await start()
    }
}

// MARK: - Application Tabs

enum AppTab: String, CaseIterable, Hashable {

    case home
    case admissions
    case applications
    case notifications
    case profile

    var title: String {
        switch self {
        case .home: return "Home"
        case .admissions: return "Admissions"
        case .applications: return "Applications"
        case .notifications: return "Notifications"
        case .profile: return "Profile"
        }
    }

    var systemImage: String {
        switch self {
        case .home: return "house"
        case .admissions: return "graduationcap"
        case .applications: return "doc.text"
        case .notifications: return "bell"
        case .profile: return "person.crop.circle"
        }
    }
}

// MARK: - Session Protocol

@MainActor
protocol SessionManaging {
    func restoreSession() async throws -> Bool
    func clearSession() async throws
}

// MARK: - Onboarding Protocol

@MainActor
protocol OnboardingStoring {
    var hasCompletedOnboarding: Bool { get }
    func markCompleted()
}

// MARK: - Onboarding Storage

@MainActor
final class UserDefaultsOnboardingStore: OnboardingStoring {

    private let defaults: UserDefaults

    private let storageKey =
        "com.medorbits.app.onboarding.completed"

    init(defaults: UserDefaults = .standard) {
        self.defaults = defaults
    }

    var hasCompletedOnboarding: Bool {
        defaults.bool(forKey: storageKey)
    }

    func markCompleted() {
        defaults.set(true, forKey: storageKey)
    }
}
