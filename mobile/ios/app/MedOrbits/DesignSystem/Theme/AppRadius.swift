//
//  AppRadius.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//  Platform: iOS
//

import SwiftUI

enum AppRadius {

    // MARK: - Radius Scale

    static let none: CGFloat = 0
    static let extraSmall: CGFloat = 4
    static let small: CGFloat = 8
    static let medium: CGFloat = 12
    static let large: CGFloat = 16
    static let extraLarge: CGFloat = 20
    static let xxLarge: CGFloat = 24
    static let xxxLarge: CGFloat = 32

    // MARK: - Component Radius

    enum Component {
        static let button: CGFloat = 14
        static let textField: CGFloat = 12
        static let card: CGFloat = 18
        static let modal: CGFloat = 24
        static let sheet: CGFloat = 28
        static let badge: CGFloat = 8
        static let avatar: CGFloat = 999
        static let image: CGFloat = 14
        static let navigationBar: CGFloat = 16
        static let bottomBar: CGFloat = 22
        static let searchBar: CGFloat = 14
        static let dropdown: CGFloat = 12
        static let tooltip: CGFloat = 8
    }

    // MARK: - Shape Helpers

    static let capsule = Capsule()
    static let circle = Circle()

    static func rounded(
        _ radius: CGFloat = medium
    ) -> RoundedRectangle {
        RoundedRectangle(
            cornerRadius: radius,
            style: .continuous
        )
    }

    static func card() -> RoundedRectangle {
        rounded(Component.card)
    }

    static func button() -> RoundedRectangle {
        rounded(Component.button)
    }

    static func modal() -> RoundedRectangle {
        rounded(Component.modal)
    }
}

// MARK: - View Extension

extension View {

    func appCornerRadius(
        _ radius: CGFloat = AppRadius.medium
    ) -> some View {
        clipShape(AppRadius.rounded(radius))
    }
}
