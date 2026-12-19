//
//  AppRouter.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//

import SwiftUI
import Observation

@MainActor
@Observable
final class AppRouter {

    // MARK: - Navigation State

    var navigationPath = NavigationPath()

    var presentedSheet: AppRoute?
    var presentedFullScreenCover: AppRoute?
    var presentedAlert: RouterAlert?

    // MARK: - Initialization

    init() {}

    // MARK: - Push Navigation

    func navigate(to route: AppRoute) {
        navigationPath.append(route)
    }

    func navigate(to routes: [AppRoute]) {
        routes.forEach { navigationPath.append($0) }
    }

    // MARK: - Sheet Presentation

    func presentSheet(_ route: AppRoute) {
        presentedSheet = route
    }

    func dismissSheet() {
        presentedSheet = nil
    }

    // MARK: - Full Screen Presentation

    func presentFullScreen(_ route: AppRoute) {
        presentedFullScreenCover = route
    }

    func dismissFullScreen() {
        presentedFullScreenCover = nil
    }

    // MARK: - Navigation Controls

    func pop() {
        guard !navigationPath.isEmpty else { return }
        navigationPath.removeLast()
    }

    func popToRoot() {
        navigationPath = NavigationPath()
    }

    func replaceRoot(with route: AppRoute) {
        popToRoot()
        navigationPath.append(route)
    }

    func replaceStack(with routes: [AppRoute]) {
        navigationPath = NavigationPath()

        routes.forEach {
            navigationPath.append($0)
        }
    }

    // MARK: - Deep Links

    @discardableResult
    func handleDeepLink(_ url: URL) -> Bool {
        guard let route = AppRoute.from(url: url) else {
            return false
        }

        navigate(to: route)
        return true
    }

    // MARK: - Alerts

    func showAlert(
        title: String,
        message: String,
        primaryButtonTitle: String = "OK"
    ) {
        presentedAlert = RouterAlert(
            title: title,
            message: message,
            primaryButtonTitle: primaryButtonTitle
        )
    }

    func dismissAlert() {
        presentedAlert = nil
    }

    // MARK: - Reset

    func reset() {
        popToRoot()
        dismissSheet()
        dismissFullScreen()
        dismissAlert()
    }
}

// MARK: - Router Alert

struct RouterAlert: Identifiable, Equatable {

    let id = UUID()
    let title: String
    let message: String
    let primaryButtonTitle: String

    static func == (
        lhs: RouterAlert,
        rhs: RouterAlert
    ) -> Bool {
        lhs.id == rhs.id
    }
}

// MARK: - Router Environment

private struct AppRouterKey: EnvironmentKey {
    @MainActor
    static let defaultValue = AppRouter()
}

extension EnvironmentValues {

    var appRouter: AppRouter {
        get { self[AppRouterKey.self] }
        set { self[AppRouterKey.self] = newValue }
    }
}

// MARK: - Navigation Host

struct AppNavigationHost<Content: View>: View {

    @State private var router: AppRouter

    private let content: Content
    private let destinationBuilder: (AppRoute) -> AnyView

    init(
        router: AppRouter = AppRouter(),
        @ViewBuilder content: () -> Content,
        destination: @escaping (AppRoute) -> AnyView
    ) {
        _router = State(initialValue: router)
        self.content = content()
        self.destinationBuilder = destination
    }

    var body: some View {
        NavigationStack(path: $router.navigationPath) {
            content
                .navigationDestination(for: AppRoute.self) { route in
                    destinationBuilder(route)
                }
        }
        .environment(\.appRouter, router)
        .sheet(item: $router.presentedSheet) { route in
            destinationBuilder(route)
        }
        .fullScreenCover(item: $router.presentedFullScreenCover) { route in
            destinationBuilder(route)
        }
        .alert(item: $router.presentedAlert) { alert in
            Alert(
                title: Text(alert.title),
                message: Text(alert.message),
                dismissButton: .default(
                    Text(alert.primaryButtonTitle)
                )
            )
        }
    }
}
