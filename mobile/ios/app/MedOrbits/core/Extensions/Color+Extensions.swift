//
//  Color+Extensions.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//  Platform: iOS
//  Framework: Capacitor
//

import SwiftUI

extension Color {

    // MARK: - Hex Initializer

    init(hex: UInt32, opacity: Double = 1.0) {
        self.init(
            .sRGB,
            red: Double((hex >> 16) & 0xFF) / 255,
            green: Double((hex >> 8) & 0xFF) / 255,
            blue: Double(hex & 0xFF) / 255,
            opacity: opacity
        )
    }

    init?(hexString: String, opacity: Double = 1.0) {
        var value = hexString
            .trimmingCharacters(in: .whitespacesAndNewlines)
            .replacingOccurrences(of: "#", with: "")

        if value.hasPrefix("0x") || value.hasPrefix("0X") {
            value = String(value.dropFirst(2))
        }

        guard value.count == 6 || value.count == 8,
              let number = UInt64(value, radix: 16) else {
            return nil
        }

        if value.count == 8 {
            let red = Double((number >> 24) & 0xFF) / 255
            let green = Double((number >> 16) & 0xFF) / 255
            let blue = Double((number >> 8) & 0xFF) / 255
            let alpha = Double(number & 0xFF) / 255

            self.init(
                .sRGB,
                red: red,
                green: green,
                blue: blue,
                opacity: alpha * opacity
            )
        } else {
            self.init(
                hex: UInt32(number),
                opacity: opacity
            )
        }
    }

    // MARK: - MedOrbits Brand Palette

    static let medOrbitsMaroon = Color(hex: 0x702B3A)
    static let medOrbitsDeepMaroon = Color(hex: 0x48202B)
    static let medOrbitsRose = Color(hex: 0xB76E79)
    static let medOrbitsChampagne = Color(hex: 0xE8D8BD)
    static let medOrbitsSand = Color(hex: 0xF1E8D9)
    static let medOrbitsSage = Color(hex: 0xA8B5A0)
    static let medOrbitsLavender = Color(hex: 0xDCD5E8)
    static let medOrbitsPeach = Color(hex: 0xF2D5C4)
    static let medOrbitsWarmGrey = Color(hex: 0xE5E0DA)
    static let medOrbitsBlueGrey = Color(hex: 0xCBD5DF)

    // MARK: - Semantic Colors

    static let appBackground = Color(hex: 0xF4EEE7)
    static let surfaceBackground = Color(hex: 0xEDE4DA)
    static let elevatedSurface = Color(hex: 0xF8F2EA)

    static let primaryText = Color(hex: 0x30262A)
    static let secondaryText = Color(hex: 0x74666A)
    static let mutedText = Color(hex: 0x968A8D)

    static let success = Color(hex: 0x39765B)
    static let warning = Color(hex: 0xB77932)
    static let error = Color(hex: 0xB3424A)
    static let information = Color(hex: 0x456F91)

    static let borderColor = Color(hex: 0xD8CDC3)
    static let dividerColor = Color(hex: 0xDED5CC)

    // MARK: - Opacity Helpers

    func withOpacity(_ opacity: Double) -> Color {
        opacity > 0
            ? self.opacity(min(opacity, 1))
            : self.opacity(0)
    }

    // MARK: - Gradient Helpers

    static var brandGradient: LinearGradient {
        LinearGradient(
            colors: [
                .medOrbitsDeepMaroon,
                .medOrbitsMaroon,
                .medOrbitsRose
            ],
            startPoint: .topLeading,
            endPoint: .bottomTrailing
        )
    }

    static var warmBackgroundGradient: LinearGradient {
        LinearGradient(
            colors: [
                .medOrbitsSand,
                .medOrbitsPeach,
                .medOrbitsChampagne
            ],
            startPoint: .topLeading,
            endPoint: .bottomTrailing
        )
    }
}
