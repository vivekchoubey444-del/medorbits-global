//
//  AppColors.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//  Platform: iOS
//

import SwiftUI

enum AppColors {

    // MARK: - Brand Colors

    enum Brand {
        static let maroon = Color(hex: 0x762B3D)
        static let deepMaroon = Color(hex: 0x4A1728)
        static let burgundy = Color(hex: 0x8B3A50)
        static let rose = Color(hex: 0xC98591)
        static let champagne = Color(hex: 0xE8D7B9)
        static let gold = Color(hex: 0xB99A62)
    }

    // MARK: - Background Colors

    enum Background {
        static let primary = Color(hex: 0xF5EFE8)
        static let secondary = Color(hex: 0xEEE4DA)
        static let elevated = Color(hex: 0xE8DDD2)
        static let sand = Color(hex: 0xE9DCCB)
        static let warmGrey = Color(hex: 0xD9D1CA)
        static let blueGrey = Color(hex: 0xDCE3E8)
        static let sage = Color(hex: 0xDCE5D9)
        static let lavender = Color(hex: 0xE7E0EE)
        static let peach = Color(hex: 0xF2DED2)
    }

    // MARK: - Text Colors

    enum Text {
        static let primary = Color(hex: 0x30252A)
        static let secondary = Color(hex: 0x65565B)
        static let tertiary = Color(hex: 0x82767A)
        static let inverse = Color(hex: 0xFFF8F1)
        static let link = Color(hex: 0x762B3D)
        static let disabled = Color(hex: 0xA99FA1)
    }

    // MARK: - Status Colors

    enum Status {
        static let success = Color(hex: 0x28734B)
        static let warning = Color(hex: 0xA66A16)
        static let error = Color(hex: 0xB33A42)
        static let information = Color(hex: 0x356A91)
        static let pending = Color(hex: 0x8B6A3E)
    }

    // MARK: - Border Colors

    enum Border {
        static let subtle = Color(hex: 0xD8CEC5)
        static let standard = Color(hex: 0xC8B9AE)
        static let strong = Color(hex: 0xA58E88)
        static let focused = Brand.maroon
    }

    // MARK: - Overlay Colors

    enum Overlay {
        static let scrim = Color.black.opacity(0.42)
        static let light = Color.white.opacity(0.25)
        static let dark = Color.black.opacity(0.12)
    }

    // MARK: - Gradients

    enum Gradient {

        static let brand = LinearGradient(
            colors: [
                Brand.deepMaroon,
                Brand.maroon,
                Brand.burgundy
            ],
            startPoint: .topLeading,
            endPoint: .bottomTrailing
        )

        static let champagne = LinearGradient(
            colors: [
                Brand.champagne,
                Background.sand
            ],
            startPoint: .topLeading,
            endPoint: .bottomTrailing
        )

        static let sage = LinearGradient(
            colors: [
                Background.sage,
                Background.primary
            ],
            startPoint: .topLeading,
            endPoint: .bottomTrailing
        )

        static let warm = LinearGradient(
            colors: [
                Background.peach,
                Background.primary,
                Background.lavender
            ],
            startPoint: .topLeading,
            endPoint: .bottomTrailing
        )
    }

    // MARK: - Semantic Colors

    static let primary = Brand.maroon
    static let secondary = Brand.burgundy
    static let accent = Brand.gold

    static let screenBackground = Background.primary
    static let cardBackground = Background.sand

    static let primaryText = Text.primary
    static let secondaryText = Text.secondary

    // MARK: - Color Scheme

    static func colorScheme(
        for style: ColorScheme
    ) -> ColorScheme {
        style
    }
}

// MARK: - Color Hex Initializer

private extension Color {

    init(hex: UInt32) {
        self.init(
            .sRGB,
            red: Double((hex >> 16) & 0xFF) / 255,
            green: Double((hex >> 8) & 0xFF) / 255,
            blue: Double(hex & 0xFF) / 255,
            opacity: 1
        )
    }
}
