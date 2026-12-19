// swift-tools-version: 5.10

import PackageDescription

let package = Package(
    name: "MedOrbits",
    platforms: [
        .iOS(.v16)
    ],
    products: [
        .library(
            name: "MedOrbitsCore",
            targets: ["MedOrbitsCore"]
        )
    ],
    dependencies: [
        .package(
            url: "https://github.com/ionic-team/capacitor-swift-pm.git",
            from: "7.0.0"
        )
    ],
    targets: [
        .target(
            name: "MedOrbitsCore",
            dependencies: [],
            path: "MedOrbits",
            exclude: [
                "App/AppDelegate.swift",
                "App/MedOrbitsApp.swift",
                "App/SceneDelegate.swift",
                "Info.plist",
                "SupportingFiles"
            ]
        )
    ],
    swiftLanguageVersions: [.v5]
)
