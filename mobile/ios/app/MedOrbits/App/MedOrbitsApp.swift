//
//  MedOrbitsApp.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//  Platform: iOS
//  Framework: Capacitor
//

import SwiftUI

/// Optional SwiftUI integration for native MedOrbits screens.
///
/// IMPORTANT:
/// - Do not add @main here.
/// - AppDelegate.swift remains the Capacitor entry point.
/// - Do not instantiate a second application lifecycle.
@MainActor
struct MedOrbitsAppView: View {

    var body: some View {
        Color.clear
            .ignoresSafeArea()
            .accessibilityHidden(true)
    }
}
