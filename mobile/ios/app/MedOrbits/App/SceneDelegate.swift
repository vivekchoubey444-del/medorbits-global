//
//  SceneDelegate.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//  Platform: iOS
//  Framework: Capacitor
//

import UIKit
import os

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {

    var window: UIWindow?

    private let logger = Logger(
        subsystem: "com.medorbits.app",
        category: "SceneDelegate"
    )

    func scene(
        _ scene: UIScene,
        willConnectTo session: UISceneSession,
        options connectionOptions: UIScene.ConnectionOptions
    ) {
        guard scene is UIWindowScene else {
            logger.error("Invalid window scene.")
            return
        }

        logger.info("MedOrbits scene connected.")

        // Capacitor manages the primary application window.
        // Do not create a second UIWindow or root view controller here.
    }

    func sceneDidDisconnect(_ scene: UIScene) {
        logger.info("MedOrbits scene disconnected.")
    }

    func sceneDidBecomeActive(_ scene: UIScene) {
        logger.debug("MedOrbits scene became active.")
    }

    func sceneWillResignActive(_ scene: UIScene) {
        logger.debug("MedOrbits scene will resign active.")
    }

    func sceneWillEnterForeground(_ scene: UIScene) {
        logger.debug("MedOrbits scene entering foreground.")
    }

    func sceneDidEnterBackground(_ scene: UIScene) {
        logger.debug("MedOrbits scene entered background.")
    }
}
