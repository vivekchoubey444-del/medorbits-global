//
//  ShimmerModifier.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//  Platform: iOS
//

import SwiftUI

// MARK: - Shimmer Modifier

struct ShimmerModifier: ViewModifier {

    var duration: Double = 1.5
    var bandSize: CGFloat = 0.35
    var active: Bool = true

    @Environment(\.accessibilityReduceMotion)
    private var reduceMotion

    @State private var phase: CGFloat = -1

    func body(content: Content) -> some View {
        content
            .overlay {
                if active && !reduceMotion {
                    shimmerOverlay
                        .mask(content)
                        .allowsHitTesting(false)
                        .accessibilityHidden(true)
                }
            }
            .onAppear {
                startAnimation()
            }
            .onChange(of: active) { _, isActive in
                if isActive {
                    startAnimation()
                } else {
                    phase = -1
                }
            }
    }

    // MARK: - Shimmer Overlay

    private var shimmerOverlay: some View {
        GeometryReader { geometry in
            LinearGradient(
                stops: [
                    .init(
                        color: .clear,
                        location: 0
                    ),
                    .init(
                        color: .white.opacity(0.08),
                        location: 0.35
                    ),
                    .init(
                        color: .white.opacity(0.65),
                        location: 0.5
                    ),
                    .init(
                        color: .white.opacity(0.08),
                        location: 0.65
                    ),
                    .init(
                        color: .clear,
                        location: 1
                    )
                ],
                startPoint: .top,
                endPoint: .bottom
            )
            .rotationEffect(.degrees(20))
            .offset(
                x: phase * geometry.size.width * 2,
                y: 0
            )
        }
    }

    // MARK: - Animation

    private func startAnimation() {
        guard active, !reduceMotion else {
            phase = -1
            return
        }

        phase = -1

        withAnimation(
            .linear(duration: max(duration, 0.1))
            .repeatForever(autoreverses: false)
        ) {
            phase = 1
        }
    }
}

// MARK: - Skeleton Modifier

struct SkeletonModifier: ViewModifier {

    var active: Bool = true
    var cornerRadius: CGFloat = 8

    @Environment(\.accessibilityReduceMotion)
    private var reduceMotion

    func body(content: Content) -> some View {
        content
            .redacted(reason: active ? .placeholder : [])
            .foregroundStyle(.secondary)
            .background {
                if active {
                    RoundedRectangle(
                        cornerRadius: cornerRadius
                    )
                    .fill(Color.warmGrey.opacity(0.35))
                    .shimmer(active: !reduceMotion)
                }
            }
            .accessibilityHidden(active)
    }
}

// MARK: - View Extensions

extension View {

    func shimmer(
        active: Bool = true,
        duration: Double = 1.5,
        bandSize: CGFloat = 0.35
    ) -> some View {
        modifier(
            ShimmerModifier(
                duration: duration,
                bandSize: bandSize,
                active: active
            )
        )
    }

    func skeleton(
        active: Bool = true,
        cornerRadius: CGFloat = 8
    ) -> some View {
        modifier(
            SkeletonModifier(
                active: active,
                cornerRadius: cornerRadius
            )
        )
    }
}
