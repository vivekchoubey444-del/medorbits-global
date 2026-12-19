//
//  CardStyle.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//  Platform: iOS
//

import SwiftUI

// MARK: - Card Style

struct CardStyle: ViewModifier {

    var backgroundColor: Color = .sand
    var cornerRadius: CGFloat = 18
    var borderColor: Color = .warmGrey.opacity(0.5)
    var borderWidth: CGFloat = 1
    var shadowColor: Color = .black.opacity(0.06)
    var shadowRadius: CGFloat = 8
    var shadowY: CGFloat = 4
    var padding: CGFloat = 16

    func body(content: Content) -> some View {
        content
            .padding(padding)
            .background(backgroundColor)
            .clipShape(
                RoundedRectangle(
                    cornerRadius: cornerRadius,
                    style: .continuous
                )
            )
            .overlay {
                RoundedRectangle(
                    cornerRadius: cornerRadius,
                    style: .continuous
                )
                .strokeBorder(
                    borderColor,
                    lineWidth: borderWidth
                )
            }
            .shadow(
                color: shadowColor,
                radius: shadowRadius,
                x: 0,
                y: shadowY
            )
    }
}

// MARK: - Elevated Card Style

struct ElevatedCardStyle: ViewModifier {

    var backgroundColor: Color = .champagne
    var cornerRadius: CGFloat = 20
    var padding: CGFloat = 20

    func body(content: Content) -> some View {
        content
            .padding(padding)
            .background(backgroundColor)
            .clipShape(
                RoundedRectangle(
                    cornerRadius: cornerRadius,
                    style: .continuous
                )
            )
            .shadow(
                color: .black.opacity(0.09),
                radius: 14,
                x: 0,
                y: 6
            )
    }
}

// MARK: - Outlined Card Style

struct OutlinedCardStyle: ViewModifier {

    var backgroundColor: Color = .warmGrey.opacity(0.25)
    var borderColor: Color = .medOrbitsMaroon.opacity(0.25)
    var cornerRadius: CGFloat = 16
    var padding: CGFloat = 16

    func body(content: Content) -> some View {
        content
            .padding(padding)
            .background(backgroundColor)
            .clipShape(
                RoundedRectangle(cornerRadius: cornerRadius)
            )
            .overlay {
                RoundedRectangle(cornerRadius: cornerRadius)
                    .strokeBorder(
                        borderColor,
                        lineWidth: 1
                    )
            }
    }
}

// MARK: - Interactive Card Style

struct InteractiveCardStyle: ViewModifier {

    var cornerRadius: CGFloat = 18
    var backgroundColor: Color = .sand

    @Environment(\.isEnabled) private var isEnabled
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    @State private var isPressed = false

    func body(content: Content) -> some View {
        content
            .background(backgroundColor)
            .clipShape(
                RoundedRectangle(
                    cornerRadius: cornerRadius,
                    style: .continuous
                )
            )
            .overlay {
                RoundedRectangle(cornerRadius: cornerRadius)
                    .strokeBorder(
                        Color.medOrbitsMaroon.opacity(
                            isPressed ? 0.35 : 0.12
                        ),
                        lineWidth: 1
                    )
            }
            .shadow(
                color: .black.opacity(isPressed ? 0.03 : 0.07),
                radius: isPressed ? 4 : 10,
                x: 0,
                y: isPressed ? 2 : 5
            )
            .scaleEffect(
                isPressed && !reduceMotion ? 0.985 : 1
            )
            .opacity(isEnabled ? 1 : 0.55)
            .animation(
                reduceMotion ? nil : .easeOut(duration: 0.16),
                value: isPressed
            )
    }
}

// MARK: - Card View Extensions

extension View {

    func medOrbitsCard(
        background: Color = .sand,
        cornerRadius: CGFloat = 18,
        padding: CGFloat = 16
    ) -> some View {
        modifier(
            CardStyle(
                backgroundColor: background,
                cornerRadius: cornerRadius,
                padding: padding
            )
        )
    }

    func elevatedCard(
        background: Color = .champagne,
        cornerRadius: CGFloat = 20,
        padding: CGFloat = 20
    ) -> some View {
        modifier(
            ElevatedCardStyle(
                backgroundColor: background,
                cornerRadius: cornerRadius,
                padding: padding
            )
        )
    }

    func outlinedCard(
        background: Color = .warmGrey.opacity(0.25),
        border: Color = .medOrbitsMaroon.opacity(0.25),
        cornerRadius: CGFloat = 16,
        padding: CGFloat = 16
    ) -> some View {
        modifier(
            OutlinedCardStyle(
                backgroundColor: background,
                borderColor: border,
                cornerRadius: cornerRadius,
                padding: padding
            )
        )
    }

    func interactiveCard(
        background: Color = .sand,
        cornerRadius: CGFloat = 18
    ) -> some View {
        modifier(
            InteractiveCardStyle(
                cornerRadius: cornerRadius,
                backgroundColor: background
            )
        )
    }
}
