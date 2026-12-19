//
//  ButtonStyles.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//  Platform: iOS
//

import SwiftUI

// MARK: - Primary Button Style

struct PrimaryButtonStyle: ButtonStyle {

    var backgroundColor: Color = .medOrbitsMaroon
    var foregroundColor: Color = .white
    var cornerRadius: CGFloat = 14
    var isFullWidth: Bool = true

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(size: 16, weight: .semibold))
            .foregroundStyle(foregroundColor)
            .frame(
                maxWidth: isFullWidth ? .infinity : nil,
                minHeight: 50
            )
            .padding(.horizontal, 20)
            .background(
                backgroundColor.opacity(
                    configuration.isPressed ? 0.82 : 1
                )
            )
            .clipShape(
                RoundedRectangle(
                    cornerRadius: cornerRadius,
                    style: .continuous
                )
            )
            .scaleEffect(configuration.isPressed ? 0.98 : 1)
            .animation(
                .easeOut(duration: 0.16),
                value: configuration.isPressed
            )
    }
}

// MARK: - Secondary Button Style

struct SecondaryButtonStyle: ButtonStyle {

    var foregroundColor: Color = .medOrbitsMaroon
    var borderColor: Color = .medOrbitsMaroon
    var cornerRadius: CGFloat = 14

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(size: 16, weight: .semibold))
            .foregroundStyle(foregroundColor)
            .frame(maxWidth: .infinity, minHeight: 50)
            .padding(.horizontal, 20)
            .background(
                Color.sand.opacity(
                    configuration.isPressed ? 0.75 : 0.45
                )
            )
            .overlay {
                RoundedRectangle(cornerRadius: cornerRadius)
                    .stroke(borderColor, lineWidth: 1.2)
            }
            .clipShape(
                RoundedRectangle(cornerRadius: cornerRadius)
            )
    }
}

// MARK: - Tertiary Button Style

struct TertiaryButtonStyle: ButtonStyle {

    var foregroundColor: Color = .medOrbitsMaroon

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(size: 15, weight: .medium))
            .foregroundStyle(
                foregroundColor.opacity(
                    configuration.isPressed ? 0.6 : 1
                )
            )
            .padding(.vertical, 10)
            .contentShape(Rectangle())
    }
}

// MARK: - Destructive Button Style

struct DestructiveButtonStyle: ButtonStyle {

    var cornerRadius: CGFloat = 14

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(size: 16, weight: .semibold))
            .foregroundStyle(.white)
            .frame(maxWidth: .infinity, minHeight: 50)
            .padding(.horizontal, 20)
            .background(
                Color.red.opacity(
                    configuration.isPressed ? 0.78 : 0.92
                )
            )
            .clipShape(
                RoundedRectangle(cornerRadius: cornerRadius)
            )
    }
}

// MARK: - Icon Button Style

struct IconButtonStyle: ButtonStyle {

    var backgroundColor: Color = .warmGrey
    var foregroundColor: Color = .medOrbitsMaroon
    var size: CGFloat = 44

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(size: 17, weight: .semibold))
            .foregroundStyle(foregroundColor)
            .frame(width: size, height: size)
            .background(
                backgroundColor.opacity(
                    configuration.isPressed ? 0.65 : 1
                )
            )
            .clipShape(Circle())
            .scaleEffect(configuration.isPressed ? 0.94 : 1)
    }
}

// MARK: - Glass Button Style

struct GlassButtonStyle: ButtonStyle {

    var foregroundColor: Color = .medOrbitsMaroon

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(size: 15, weight: .semibold))
            .foregroundStyle(foregroundColor)
            .padding(.horizontal, 20)
            .frame(minHeight: 46)
            .background(.ultraThinMaterial)
            .clipShape(Capsule())
            .overlay {
                Capsule()
                    .strokeBorder(
                        Color.white.opacity(0.35),
                        lineWidth: 1
                    )
            }
            .opacity(configuration.isPressed ? 0.75 : 1)
    }
}

// MARK: - Loading Button Style

struct LoadingButtonStyle: ButtonStyle {

    var backgroundColor: Color = .medOrbitsMaroon
    var foregroundColor: Color = .white
    var isLoading: Bool = false
    var cornerRadius: CGFloat = 14

    func makeBody(configuration: Configuration) -> some View {
        HStack(spacing: 10) {
            if isLoading {
                ProgressView()
                    .tint(foregroundColor)
                    .scaleEffect(0.85)
            }

            configuration.label
        }
        .font(.system(size: 16, weight: .semibold))
        .foregroundStyle(foregroundColor)
        .frame(maxWidth: .infinity, minHeight: 50)
        .padding(.horizontal, 20)
        .background(
            backgroundColor.opacity(
                configuration.isPressed ? 0.82 : 1
            )
        )
        .clipShape(
            RoundedRectangle(cornerRadius: cornerRadius)
        )
        .animation(
            .easeInOut(duration: 0.2),
            value: isLoading
        )
    }
}

// MARK: - Button Style Extensions

extension ButtonStyle where Self == PrimaryButtonStyle {

    static var medOrbitsPrimary: PrimaryButtonStyle {
        PrimaryButtonStyle()
    }
}

extension ButtonStyle where Self == SecondaryButtonStyle {

    static var medOrbitsSecondary: SecondaryButtonStyle {
        SecondaryButtonStyle()
    }
}

extension ButtonStyle where Self == TertiaryButtonStyle {

    static var medOrbitsTertiary: TertiaryButtonStyle {
        TertiaryButtonStyle()
    }
}

extension ButtonStyle where Self == DestructiveButtonStyle {

    static var medOrbitsDestructive: DestructiveButtonStyle {
        DestructiveButtonStyle()
    }
}

extension ButtonStyle where Self == IconButtonStyle {

    static var medOrbitsIcon: IconButtonStyle {
        IconButtonStyle()
    }
}
