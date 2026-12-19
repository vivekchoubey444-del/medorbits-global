//
//  AppTheme.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//  Platform: iOS
//

import SwiftUI
import Observation

@MainActor
@Observable
final class AppTheme {

    // MARK: - Singleton

    static let shared = AppTheme()

    // MARK: - Theme Mode

    enum Mode: String, CaseIterable, Identifiable {
        case light
        case dark
        case system

        var id: String { rawValue }

        var displayName: String {
            switch self {
            case .light: return "Light"
            case .dark: return "Dark"
            case .system: return "System"
            }
        }

        var colorScheme: ColorScheme? {
            switch self {
            case .light: return .light
            case .dark: return .dark
            case .system: return nil
            }
        }
    }

    // MARK: - Properties

    private(set) var mode: Mode = .system

    var preferredColorScheme: ColorScheme? {
        mode.colorScheme
    }

    var isDarkMode: Bool {
        mode == .dark
    }

    // MARK: - Initialization

    private init() {
        let savedMode = UserDefaultsManager.shared.preferredTheme

        mode = Mode(rawValue: savedMode) ?? .system
    }

    // MARK: - Theme Updates

    func setMode(_ newMode: Mode) {
        guard mode != newMode else { return }

        mode = newMode
        UserDefaultsManager.shared.preferredTheme = newMode.rawValue
    }

    func toggleAppearance() {
        setMode(isDarkMode ? .light : .dark)
    }

    // MARK: - Theme Colors

    func backgroundColor(for colorScheme: ColorScheme) -> Color {
        switch colorScheme {
        case .dark:
            return Color(hex: 0x211A1D)
        default:
            return AppColors.Background.primary
        }
    }

    func surfaceColor(for colorScheme: ColorScheme) -> Color {
        switch colorScheme {
        case .dark:
            return Color(hex: 0x30262B)
        default:
            return AppColors.Background.sand
        }
    }

    func primaryTextColor(for colorScheme: ColorScheme) -> Color {
        switch colorScheme {
        case .dark:
            return Color(hex: 0xF5EDE8)
        default:
            return AppColors.Text.primary
        }
    }

    func secondaryTextColor(for colorScheme: ColorScheme) -> Color {
        switch colorScheme {
        case .dark:
            return Color(hex: 0xC5B8B9)
        default:
            return AppColors.Text.secondary
        }
    }
}

// MARK: - Theme Environment

private struct AppThemeKey: EnvironmentKey {
    static let defaultValue = AppTheme.shared
}

extension EnvironmentValues {

    var appTheme: AppTheme {
        get { self[AppThemeKey.self] }
        set { self[AppThemeKey.self] = newValue }
    }
}

// MARK: - View Extension

extension View {

    func medOrbitsTheme() -> some View {
        environment(\.appTheme, AppTheme.shared)
            .preferredColorScheme(
                AppTheme.shared.preferredColorScheme
            )
    }
}
