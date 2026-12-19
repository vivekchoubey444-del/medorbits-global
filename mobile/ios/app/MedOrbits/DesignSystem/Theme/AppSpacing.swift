//
//  AppSpacing.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//  Platform: iOS
//

import SwiftUI

enum AppSpacing {

    // MARK: - Base Spacing Scale

    static let none: CGFloat = 0
    static let xxxSmall: CGFloat = 2
    static let xxSmall: CGFloat = 4
    static let xSmall: CGFloat = 6
    static let small: CGFloat = 8
    static let medium: CGFloat = 12
    static let large: CGFloat = 16
    static let xLarge: CGFloat = 20
    static let xxLarge: CGFloat = 24
    static let xxxLarge: CGFloat = 32
    static let huge: CGFloat = 40
    static let xHuge: CGFloat = 48
    static let xxHuge: CGFloat = 56
    static let xxxHuge: CGFloat = 64

    // MARK: - Component Spacing

    enum Component {
        static let buttonHorizontal: CGFloat = 20
        static let buttonVertical: CGFloat = 14

        static let cardPadding: CGFloat = 16
        static let cardSpacing: CGFloat = 12

        static let screenHorizontal: CGFloat = 20
        static let screenVertical: CGFloat = 24

        static let sectionSpacing: CGFloat = 28
        static let formFieldSpacing: CGFloat = 16
        static let listItemSpacing: CGFloat = 12

        static let navigationItemSpacing: CGFloat = 16
        static let toolbarSpacing: CGFloat = 12

        static let modalPadding: CGFloat = 24
        static let sheetPadding: CGFloat = 20

        static let iconTextSpacing: CGFloat = 8
        static let avatarSpacing: CGFloat = 10
    }

    // MARK: - Layout Constraints

    enum Layout {
        static let minimumTouchTarget: CGFloat = 44
        static let compactTouchTarget: CGFloat = 40

        static let maximumContentWidth: CGFloat = 720
        static let readableTextWidth: CGFloat = 640

        static let minimumScreenMargin: CGFloat = 16
        static let tabletScreenMargin: CGFloat = 32

        static let gridSpacing: CGFloat = 16
        static let columnSpacing: CGFloat = 20
        static let rowSpacing: CGFloat = 16
    }

    // MARK: - View Helpers

    static func horizontal(_ value: CGFloat) -> EdgeInsets {
        EdgeInsets(
            top: 0,
            leading: value,
            bottom: 0,
            trailing: value
        )
    }

    static func vertical(_ value: CGFloat) -> EdgeInsets {
        EdgeInsets(
            top: value,
            leading: 0,
            bottom: value,
            trailing: 0
        )
    }

    static func all(_ value: CGFloat) -> EdgeInsets {
        EdgeInsets(
            top: value,
            leading: value,
            bottom: value,
            trailing: value
        )
    }
}

// MARK: - View Extension

extension View {

    func appScreenPadding() -> some View {
        padding(.horizontal, AppSpacing.Component.screenHorizontal)
            .padding(.vertical, AppSpacing.Component.screenVertical)
    }

    func appCardPadding() -> some View {
        padding(AppSpacing.Component.cardPadding)
    }

    func appSectionSpacing() -> some View {
        padding(.bottom, AppSpacing.Component.sectionSpacing)
    }

    func appMinimumTouchTarget() -> some View {
        frame(
            minWidth: AppSpacing.Layout.minimumTouchTarget,
            minHeight: AppSpacing.Layout.minimumTouchTarget
        )
        .contentShape(Rectangle())
    }
}
