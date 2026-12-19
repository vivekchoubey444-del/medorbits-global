//
//  PermissionManager.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//  Platform: iOS
//

import Foundation
import AVFoundation
import Photos
import CoreLocation
import UserNotifications
import Contacts
import EventKit
import LocalAuthentication

@MainActor
final class PermissionManager: NSObject {

    // MARK: - Singleton

    static let shared = PermissionManager()

    private override init() {
        super.init()
    }

    // MARK: - Permission Types

    enum Permission: CaseIterable {
        case camera
        case microphone
        case photoLibrary
        case locationWhenInUse
        case locationAlways
        case notifications
        case contacts
        case calendar
        case reminders
        case biometrics
    }

    enum PermissionStatus {
        case notDetermined
        case authorized
        case limited
        case denied
        case restricted
        case unavailable
    }

    // MARK: - Location Manager

    private lazy var locationManager: CLLocationManager = {
        let manager = CLLocationManager()
        manager.delegate = self
        return manager
    }()

    private var locationContinuation:
        CheckedContinuation<PermissionStatus, Never>?

    // MARK: - Status

    func status(for permission: Permission) async -> PermissionStatus {
        switch permission {
        case .camera:
            return map(AVCaptureDevice.authorizationStatus(for: .video))

        case .microphone:
            return map(AVCaptureDevice.authorizationStatus(for: .audio))

        case .photoLibrary:
            return map(PHPhotoLibrary.authorizationStatus(for: .readWrite))

        case .locationWhenInUse:
            return map(locationManager.authorizationStatus)

        case .locationAlways:
            return map(locationManager.authorizationStatus)

        case .notifications:
            let settings = await UNUserNotificationCenter.current()
                .notificationSettings()

            switch settings.authorizationStatus {
            case .authorized, .provisional, .ephemeral:
                return .authorized
            case .denied:
                return .denied
            case .notDetermined:
                return .notDetermined
            @unknown default:
                return .unavailable
            }

        case .contacts:
            return map(CNContactStore.authorizationStatus(for: .contacts))

        case .calendar:
            return map(EKEventStore.authorizationStatus(for: .event))

        case .reminders:
            return map(EKEventStore.authorizationStatus(for: .reminder))

        case .biometrics:
            let context = LAContext()
            var error: NSError?

            return context.canEvaluatePolicy(
                .deviceOwnerAuthenticationWithBiometrics,
                error: &error
            ) ? .authorized : .unavailable
        }
    }

    // MARK: - Request Permission

    func request(
        _ permission: Permission
    ) async -> PermissionStatus {

        switch permission {
        case .camera:
            return await requestAV(.video)

        case .microphone:
            return await requestAV(.audio)

        case .photoLibrary:
            return await requestPhotoLibrary()

        case .locationWhenInUse:
            return await requestLocation(always: false)

        case .locationAlways:
            return await requestLocation(always: true)

        case .notifications:
            return await requestNotifications()

        case .contacts:
            return await requestContacts()

        case .calendar:
            return await requestCalendar()

        case .reminders:
            return await requestReminders()

        case .biometrics:
            return await status(for: .biometrics)
        }
    }

    // MARK: - Camera and Microphone

    private func requestAV(
        _ mediaType: AVMediaType
    ) async -> PermissionStatus {

        let current = AVCaptureDevice.authorizationStatus(
            for: mediaType
        )

        guard current == .notDetermined else {
            return map(current)
        }

        let granted = await AVCaptureDevice.requestAccess(
            for: mediaType
        )

        return granted ? .authorized : .denied
    }

    // MARK: - Photo Library

    private func requestPhotoLibrary() async -> PermissionStatus {
        let current = PHPhotoLibrary.authorizationStatus(
            for: .readWrite
        )

        guard current == .notDetermined else {
            return map(current)
        }

        let result = await PHPhotoLibrary.requestAuthorization(
            for: .readWrite
        )

        return map(result)
    }

    // MARK: - Location

    private func requestLocation(
        always: Bool
    ) async -> PermissionStatus {

        let current = locationManager.authorizationStatus

        guard current == .notDetermined else {
            return map(current)
        }

        return await withCheckedContinuation { continuation in
            locationContinuation = continuation

            if always {
                locationManager.requestAlwaysAuthorization()
            } else {
                locationManager.requestWhenInUseAuthorization()
            }
        }
    }

    // MARK: - Notifications

    private func requestNotifications() async -> PermissionStatus {
        do {
            let granted = try await UNUserNotificationCenter.current()
                .requestAuthorization(
                    options: [.alert, .badge, .sound]
                )

            return granted ? .authorized : .denied
        } catch {
            return .unavailable
        }
    }

    // MARK: - Contacts

    private func requestContacts() async -> PermissionStatus {
        let store = CNContactStore()
        let current = CNContactStore.authorizationStatus(
            for: .contacts
        )

        guard current == .notDetermined else {
            return map(current)
        }

        do {
            let granted = try await store.requestAccess(for: .contacts)
            return granted ? .authorized : .denied
        } catch {
            return .unavailable
        }
    }

    // MARK: - Calendar

    private func requestCalendar() async -> PermissionStatus {
        let store = EKEventStore()
        let current = EKEventStore.authorizationStatus(for: .event)

        guard current == .notDetermined else {
            return map(current)
        }

        do {
            let granted = try await store.requestFullAccessToEvents()
            return granted ? .authorized : .denied
        } catch {
            return .unavailable
        }
    }

    // MARK: - Reminders

    private func requestReminders() async -> PermissionStatus {
        let store = EKEventStore()
        let current = EKEventStore.authorizationStatus(for: .reminder)

        guard current == .notDetermined else {
            return map(current)
        }

        do {
            let granted = try await store.requestFullAccessToReminders()
            return granted ? .authorized : .denied
        } catch {
            return .unavailable
        }
    }

    // MARK: - Status Mapping

    private func map(
        _ status: AVAuthorizationStatus
    ) -> PermissionStatus {
        switch status {
        case .authorized: return .authorized
        case .denied: return .denied
        case .restricted: return .restricted
        case .notDetermined: return .notDetermined
        @unknown default: return .unavailable
        }
    }

    private func map(
        _ status: PHAuthorizationStatus
    ) -> PermissionStatus {
        switch status {
        case .authorized: return .authorized
        case .limited: return .limited
        case .denied: return .denied
        case .restricted: return .restricted
        case .notDetermined: return .notDetermined
        @unknown default: return .unavailable
        }
    }

    private func map(
        _ status: CLAuthorizationStatus
    ) -> PermissionStatus {
        switch status {
        case .authorizedAlways, .authorizedWhenInUse:
            return .authorized
        case .denied:
            return .denied
        case .restricted:
            return .restricted
        case .notDetermined:
            return .notDetermined
        @unknown default:
            return .unavailable
        }
    }

    private func map(
        _ status: CNAuthorizationStatus
    ) -> PermissionStatus {
        switch status {
        case .authorized: return .authorized
        case .denied: return .denied
        case .restricted: return .restricted
        case .notDetermined: return .notDetermined
        @unknown default: return .unavailable
        }
    }

    private func map(
        _ status: EKAuthorizationStatus
    ) -> PermissionStatus {
        switch status {
        case .fullAccess, .writeOnly:
            return .authorized
        case .denied:
            return .denied
        case .restricted:
            return .restricted
        case .notDetermined:
            return .notDetermined
        @unknown default:
            return .unavailable
        }
    }
}

// MARK: - CLLocationManagerDelegate

extension PermissionManager: CLLocationManagerDelegate {

    func locationManagerDidChangeAuthorization(
        _ manager: CLLocationManager
    ) {
        guard let continuation = locationContinuation else {
            return
        }

        let current = manager.authorizationStatus

        guard current != .notDetermined else {
            return
        }

        locationContinuation = nil
        continuation.resume(returning: map(current))
    }
}
