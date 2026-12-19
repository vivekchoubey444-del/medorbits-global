//
//  TabNavigation.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//

import SwiftUI

struct TabNavigation: View {

    // MARK: - Properties

    @Bindable var coordinator: NavigationCoordinator

    let destination: (AppRoute) -> AnyView

    // MARK: - Body

    var body: some View {
        TabView(selection: selectedTabBinding) {

            ForEach(MainTab.allCases) { tab in
                tabContent(for: tab)
                    .tabItem {
                        Label(
                            tab.title,
                            systemImage: tab.systemImage
                        )
                    }
                    .tag(tab)
            }
        }
        .tint(AppColors.Brand.maroon)
        .background(AppColors.Background.primary)
        .onAppear {
            coordinator.start()
        }
    }

    // MARK: - Tab Content

    @ViewBuilder
    private func tabContent(for tab: MainTab) -> some View {
        NavigationStack {
            destination(tab.route)
        }
        .toolbarBackground(
            AppColors.Background.sand,
            for: .tabBar
        )
        .toolbarBackground(.visible, for: .tabBar)
    }

    // MARK: - Selection Binding

    private var selectedTabBinding: Binding<MainTab> {
        Binding(
            get: {
                coordinator.selectedTab
            },
            set: { newTab in
                coordinator.selectTab(newTab)
            }
        )
    }
}

// MARK: - Preview

#Preview {
    TabNavigation(
        coordinator: NavigationCoordinator(),
        destination: { route in
            AnyView(
                VStack(spacing: 12) {
                    Text(route.path)
                        .font(AppTypography.headingMedium)

                    Text("MedOrbits Global")
                        .foregroundStyle(AppColors.Text.secondary)
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(AppColors.Background.primary)
            )
        }
    )
}
