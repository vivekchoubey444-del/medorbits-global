//
//  NavigationCoordinator.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//

import SwiftUI
import Observation

@MainActor
@Observable
final class NavigationCoordinator {

    // MARK: - Dependencies

    let router: AppRouter
    let deepLinkHandler: DeepLinkHandler

    // MARK: - State

    private(set) var selectedTab: MainTab = .home
    private(set) var isReady = false

    // MARK: - Initialization

    init(router: AppRouter = AppRouter()) {
        self.router = router
        self.deepLinkHandler = DeepLinkHandler(router: router)
    }

    // MARK: - Setup

    func start() {
        guard !isReady else { return }
        isReady = true
    }

    // MARK: - Tab Navigation

    func selectTab(_ tab: MainTab) {
        selectedTab = tab
        router.popToRoot()
    }

    // MARK: - Route Navigation

    func navigate(to route: AppRoute) {
        router.navigate(to: route)
    }

    func navigate(to routes: [AppRoute]) {
        router.navigate(to: routes)
    }

    func replaceRoot(with route: AppRoute) {
        router.replaceRoot(with: route)
    }

    func pop() {
        router.pop()
    }

    func popToRoot() {
        router.popToRoot()
    }

    // MARK: - Presentation

    func presentSheet(_ route: AppRoute) {
        router.presentSheet(route)
    }

    func presentFullScreen(_ route: AppRoute) {
        router.presentFullScreen(route)
    }

    func dismissPresentedContent() {
        router.dismissSheet()
        router.dismissFullScreen()
    }

    // MARK: - Deep Links

    @discardableResult
    func open(_ url: URL) -> Bool {
        deepLinkHandler.handle(url)
    }

    // MARK: - Authentication Navigation

    func showLogin() {
        router.replaceStack(with: [.login])
    }

    func showRegistration() {
        router.replaceStack(with: [.register])
    }

    func showAuthenticatedHome() {
        router.replaceStack(with: [.home])
        selectedTab = .home
    }

    func logout() {
        router.reset()
        selectedTab = .home
    }
}

// MARK: - Main Tabs

enum MainTab: String, CaseIterable, Identifiable {

    case home
    case admissions
    case courses
    case applications
    case profile

    var id: String { rawValue }

    var title: String {
        switch self {
        case .home: return "Home"
        case .admissions: return "Admissions"
        case .courses: return "Courses"
        case .applications: return "Applications"
        case .profile: return "Profile"
        }
    }

    var systemImage: String {
        switch self {
        case .home: return "house"
        case .admissions: return "graduationcap"
        case .courses: return "book.closed"
        case .applications: return "doc.text"
        case .profile: return "person.crop.circle"
        }
    }

    var route: AppRoute {
        switch self {
        case .home: return .home
        case .admissions: return .admissions
        case .courses: return .courses
        case .applications: return .applications
        case .profile: return .profile
        }
    }
}
