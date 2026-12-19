//
//  AppTypography.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//  Platform: iOS
//

import SwiftUI

enum AppTypography {

    // MARK: - Font Families

    enum FontFamily {
        static let primary = "AvenirNext"
        static let secondary = "Georgia"
        static let system = "System"
        static let monospace = "Menlo"
    }

    // MARK: - Display

    static let displayLarge = Font.system(size: 38, weight: .bold, design: .rounded)
    static let displayMedium = Font.system(size: 34, weight: .bold, design: .rounded)
    static let displaySmall = Font.system(size: 30, weight: .bold, design: .rounded)

    // MARK: - Headings

    static let headingLarge = Font.system(size: 28, weight: .bold)
    static let headingMedium = Font.system(size: 24, weight: .semibold)
    static let headingSmall = Font.system(size: 20, weight: .semibold)

    // MARK: - Titles

    static let titleLarge = Font.system(size: 18, weight: .semibold)
    static let titleMedium = Font.system(size: 16, weight: .semibold)
    static let titleSmall = Font.system(size: 14, weight: .semibold)

    // MARK: - Body

    static let bodyLarge = Font.system(size: 17, weight: .regular)
    static let bodyMedium = Font.system(size: 15, weight: .regular)
    static let bodySmall = Font.system(size: 13, weight: .regular)

    // MARK: - Labels

    static let labelLarge = Font.system(size: 14, weight: .medium)
    static let labelMedium = Font.system(size: 12, weight: .medium)
    static let labelSmall = Font.system(size: 11, weight: .medium)

    // MARK: - Buttons

    static let buttonLarge = Font.system(size: 17, weight: .semibold)
    static let buttonMedium = Font.system(size: 15, weight: .semibold)
    static let buttonSmall = Font.system(size: 13, weight: .semibold)

    // MARK: - Caption

    static let caption = Font.system(size: 12, weight: .regular)
    static let captionSmall = Font.system(size: 10, weight: .regular)

    // MARK: - Special

    static let navigationTitle = Font.system(size: 20, weight: .bold)
    static let tabLabel = Font.system(size: 10, weight: .medium)
    static let badge = Font.system(size: 11, weight: .semibold)
    static let code = Font.system(size: 13, weight: .regular, design: .monospaced)

    // MARK: - Dynamic Type

    static func scaled(
        _ style: Font.TextStyle,
        weight: Font.Weight = .regular,
        design: Font.Design = .default
    ) -> Font {
        .system(style, design: design, weight: weight)
    }

    static func custom(
        _ name: String,
        size: CGFloat,
        relativeTo style: Font.TextStyle = .body
    ) -> Font {
        .custom(name, size: size, relativeTo: style)
    }
}

// MARK: - Text Style Modifier

struct AppTextStyle: ViewModifier {

    let font: Font
    var color: Color = AppColors.Text.primary
    var lineSpacing: CGFloat = 4

    func body(content: Content) -> some View {
        content
            .font(font)
            .foregroundStyle(color)
            .lineSpacing(lineSpacing)
            .fixedSize(horizontal: false, vertical: true)
    }
}

// MARK: - View Extensions

extension View {

    func appTextStyle(
        _ font: Font,
        color: Color = AppColors.Text.primary,
        lineSpacing: CGFloat = 4
    ) -> some View {
        modifier(
            AppTextStyle(
                font: font,
                color: color,
                lineSpacing: lineSpacing
            )
        )
    }

    func appHeading() -> some View {
        appTextStyle(
            AppTypography.headingLarge,
            color: AppColors.Text.primary
        )
    }

    func appBody() -> some View {
        appTextStyle(
            AppTypography.bodyMedium,
            color: AppColors.Text.secondary
        )
    }
}
