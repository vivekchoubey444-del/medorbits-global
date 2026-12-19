MedOrbits Global — iOS Dependency Management

Version: 3.2.2
Platform: iOS 16+
Native Dependency Manager: Swift Package Manager (SPM)
JavaScript Dependency Manager: npm

1. Overview

MedOrbits uses:

* Swift Package Manager for native iOS dependencies.
* npm for JavaScript and Capacitor dependencies.
* Package.resolved for reproducible native dependency versions.
* package-lock.json for reproducible JavaScript dependency versions.

CocoaPods is not part of the current dependency strategy.

2. Dependency Structure

mobile/ios/app/
├── MedOrbits.xcodeproj/
├── Package.swift
├── Package.resolved
└── README.md
Repository Root/
├── package.json
├── package-lock.json
└── node_modules/

3. Swift Package Manager

Resolve dependencies:

cd mobile/ios/app
xcodebuild \
  -resolvePackageDependencies \
  -project MedOrbits.xcodeproj \
  -scheme MedOrbits

Update dependencies through Xcode or a controlled dependency-update workflow.

Keep Package.resolved committed to version control.

4. Capacitor Dependencies

Capacitor JavaScript and native packages must use compatible major versions.

Check installed packages:

npm ls @capacitor/core @capacitor/cli @capacitor/ios

Synchronize native iOS dependencies:

./mobile/ios/scripts/sync-capacitor.sh

Avoid manually modifying generated Capacitor files unless required by a documented native integration.

5. Dependency Installation

From the repository root:

npm ci

For local development without a lockfile:

npm install

Prefer npm ci in CI and release workflows.

6. Dependency Updates

Before upgrading:

1. Review release notes.
2. Check iOS deployment requirements.
3. Verify Capacitor compatibility.
4. Review breaking changes.
5. Update package versions.
6. Resolve dependencies.
7. Run validation.
8. Build and test.
9. Commit updated lockfiles.

7. Security Management

* Use trusted package sources.
* Avoid unmaintained dependencies.
* Review transitive dependencies.
* Monitor security advisories.
* Run npm audit.
* Review Swift package licenses.
* Avoid committing private credentials.
* Remove unused dependencies.

Run JavaScript dependency auditing:

npm audit

Review suggested fixes before applying them. Avoid automatically applying breaking upgrades.

8. Dependency Locking

Track these files:

package-lock.json
Package.resolved

Do not commit:

node_modules/
.build/
DerivedData/
Pods/

Pods/ is listed only as a defensive ignore rule; CocoaPods is not used by this project.

9. Troubleshooting

Issue	Recommended action
SPM resolution failure	Check network and package URL
Package version conflict	Review dependency constraints
Capacitor mismatch	Align JavaScript and Swift versions
Missing package product	Check Xcode package linkage
Lockfile conflict	Reconcile and resolve dependencies
npm installation failure	Verify Node.js and npm versions

10. Dependency Review Checklist

* [ ]	Package sources verified.
* [ ]	Capacitor versions aligned.
* [ ]	iOS deployment compatibility checked.
* [ ]	Package.resolved committed.
* [ ]	package-lock.json committed.
* [ ]	Security audit reviewed.
* [ ]	Licenses reviewed.
* [ ]	Build completed.
* [ ]	Tests completed.
* [ ]	Unused packages removed.

⸻

MedOrbits Global — Dependency Management