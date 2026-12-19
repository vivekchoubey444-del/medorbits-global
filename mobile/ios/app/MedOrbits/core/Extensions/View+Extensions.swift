//
//  View+Extensions.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//  Platform: iOS
//  Framework: Capacitor
//

import SwiftUI

extension View {

    // MARK: - Conditional Modifiers

    @ViewBuilder
    func `if`<Content: View>(
        _ condition: Bool,
        transform: (Self) -> Content
    ) -> some View {
        if condition {
            transform(self)
        } else {
            self
        }
    }

    @ViewBuilder
    func ifLet<Value, Content: View>(
        _ value: Value?,
        transform: (Self, Value) -> Content
    ) -> some View {
        if let value {
            transform(self, value)
        } else {
            self
        }
    }

    // MARK: - Layout

    func fillWidth(alignment: Alignment = .center) -> some View {
        frame(maxWidth: .infinity, alignment: alignment)
    }

    func fillHeight(alignment: Alignment = .center) -> some View {
        frame(maxHeight: .infinity, alignment: alignment)
    }

    func centered() -> some View {
        frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    func horizontalPadding(_ value: CGFloat = 16) -> some View {
        padding(.horizontal, value)
    }

    func verticalPadding(_ value: CGFloat = 16) -> some View {
        padding(.vertical, value)
    }

    // MARK: - Styling

    func cardStyle(
        background: Color = .elevatedSurface,
        cornerRadius: CGFloat = 16,
        borderColor: Color = .borderColor
    ) -> some View {
        background {
            RoundedRectangle(cornerRadius: cornerRadius)
                .fill(background)
                .overlay {
                    RoundedRectangle(cornerRadius: cornerRadius)
                        .stroke(borderColor, lineWidth: 1)
                }
        }
    }

    func roundedBackground(
        _ color: Color,
        radius: CGFloat = 12
    ) -> some View {
        background {
            RoundedRectangle(cornerRadius: radius)
                .fill(color)
        }
    }

    func brandGradientBackground() -> some View {
        background(Color.brandGradient)
    }

    // MARK: - Borders

    func roundedBorder(
        _ color: Color = .borderColor,
        radius: CGFloat = 12,
        lineWidth: CGFloat = 1
    ) -> some View {
        overlay {
            RoundedRectangle(cornerRadius: radius)
                .stroke(color, lineWidth: lineWidth)
        }
    }

    // MARK: - Shadows

    func softShadow(
        color: Color = .black.opacity(0.08),
        radius: CGFloat = 8,
        x: CGFloat = 0,
        y: CGFloat = 4
    ) -> some View {
        shadow(
            color: color,
            radius: radius,
            x: x,
            y: y
        )
    }

    // MARK: - Interaction

    func hideKeyboardOnTap() -> some View {
        simultaneousGesture(
            TapGesture().onEnded {
                #if canImport(UIKit)
                UIApplication.shared.sendAction(
                    #selector(UIResponder.resignFirstResponder),
                    to: nil,
                    from: nil,
                    for: nil
                )
                #endif
            }
        )
    }

    // MARK: - Accessibility

    func accessibleLabel(
        _ label: String,
        hint: String? = nil
    ) -> some View {
        accessibilityLabel(label)
            .ifLet(hint) { view, value in
                view.accessibilityHint(value)
            }
    }

    // MARK: - Animation

    func smoothAnimation(
        duration: Double = 0.25,
        value: some Equatable
    ) -> some View {
        animation(
            .easeInOut(duration: duration),
            value: value
        )
    }

    // MARK: - Visibility

    @ViewBuilder
    func hidden(_ isHidden: Bool) -> some View {
        if isHidden {
            hidden()
        } else {
            self
        }
    }
}
