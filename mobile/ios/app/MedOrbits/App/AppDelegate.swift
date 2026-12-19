//
//  AppDelegate.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//  Platform: iOS
//  Framework: Capacitor
//
//  Responsibilities:
//  - Native application lifecycle.
//  - Capacitor initialization.
//  - URL and Universal Link forwarding.
//  - APNs registration callbacks.
//  - Capacitor plugin compatibility.
//

import UIKit
import Capacitor
import UserNotifications
import os

@main
@objc final class AppDelegate: UIResponder,
                               UIApplicationDelegate {

    // MARK: - Window

    var window: UIWindow?

    // MARK: - Logger

    private let logger = Logger(
        subsystem: "com.medorbits.app",
        category: "AppDelegate"
    )

    // MARK: - Launch

    func application(
        _ application: UIApplication,
        didFinishLaunchingWithOptions launchOptions:
            [UIApplication.LaunchOptionsKey: Any]?
    ) -> Bool {

        configureApplication(application)

        logger.info("MedOrbits Global launched.")

        return true
    }

    // MARK: - Configuration

    private func configureApplication(
        _ application: UIApplication
    ) {
        // Capacitor manages its web application lifecycle.
        // Keep native startup lightweight.
        // Never store private API credentials in the app.

        logger.debug("Native configuration initialized.")
    }

    // MARK: - Lifecycle

    func applicationWillResignActive(
        _ application: UIApplication
    ) {
        logger.debug("Application will resign active.")
    }

    func applicationDidEnterBackground(
        _ application: UIApplication
    ) {
        logger.debug("Application entered background.")
    }

    func applicationWillEnterForeground(
        _ application: UIApplication
    ) {
        logger.debug("Application will enter foreground.")
    }

    func applicationDidBecomeActive(
        _ application: UIApplication
    ) {
        logger.debug("Application became active.")
    }

    func applicationWillTerminate(
        _ application: UIApplication
    ) {
        logger.info("Application terminating.")
    }

    // MARK: - Custom URL Schemes

    func application(
        _ app: UIApplication,
        open url: URL,
        options: [UIApplication.OpenURLOptionsKey: Any] = [:]
    ) -> Bool {

        return ApplicationDelegateProxy.shared.application(
            app,
            open: url,
            options: options
        )
    }

    // MARK: - Universal Links

    func application(
        _ application: UIApplication,
        continue userActivity: NSUserActivity,
        restorationHandler:
            @escaping ([UIUserActivityRestoring]?) -> Void
    ) -> Bool {

        return ApplicationDelegateProxy.shared.application(
            application,
            continue: userActivity,
            restorationHandler: restorationHandler
        )
    }

    // MARK: - APNs Registration

    func application(
        _ application: UIApplication,
        didRegisterForRemoteNotificationsWithDeviceToken
            deviceToken: Data
    ) {

        NotificationCenter.default.post(
            name: .capacitorDidRegisterForRemoteNotifications,
            object: deviceToken
        )

        logger.info("APNs registration succeeded.")
    }

    func application(
        _ application: UIApplication,
        didFailToRegisterForRemoteNotificationsWithError
            error: Error
    ) {

        NotificationCenter.default.post(
            name: .capacitorDidFailToRegisterForRemoteNotifications,
            object: error
        )

        logger.error(
            "APNs registration failed: \(error.localizedDescription, privacy: .public)"
        )
    }
}
