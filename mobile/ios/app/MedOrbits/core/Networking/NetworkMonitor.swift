//
//  NetworkMonitor.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//  Platform: iOS
//  Framework: Capacitor
//

import Foundation
@preconcurrency import Network
import Observation

@MainActor
@Observable
final class NetworkMonitor: NetworkMonitoring {

    // MARK: - Connection Type

    enum ConnectionType: String, Sendable {
        case wifi
        case cellular
        case ethernet
        case loopback
        case other
        case unavailable
    }

    // MARK: - Published State

    private(set) var isConnected = false
    private(set) var connectionType: ConnectionType = .unavailable
    private(set) var isExpensive = false
    private(set) var isConstrained = false
    private(set) var isMonitoring = false
    private(set) var lastUpdated: Date?

    // MARK: - Private Properties

    @ObservationIgnored
    private let monitor: NWPathMonitor

    @ObservationIgnored
    private let monitorQueue = DispatchQueue(
        label: "com.medorbits.network-monitor",
        qos: .utility
    )

    // MARK: - Initialization

    init(requiredInterfaceType: NWInterface.InterfaceType? = nil) {
        if let requiredInterfaceType {
            monitor = NWPathMonitor(
                requiredInterfaceType: requiredInterfaceType
            )
        } else {
            monitor = NWPathMonitor()
        }
    }

    // MARK: - Start Monitoring

    func startMonitoring() async throws {
        guard !isMonitoring else { return }

        monitor.pathUpdateHandler = { [weak self] path in
            Task { @MainActor [weak self] in
                self?.updateStatus(from: path)
            }
        }

        monitor.start(queue: monitorQueue)
        isMonitoring = true
    }

    // MARK: - Stop Monitoring

    func stopMonitoring() {
        guard isMonitoring else { return }

        monitor.pathUpdateHandler = nil
        monitor.cancel()

        isMonitoring = false
        isConnected = false
        connectionType = .unavailable
        isExpensive = false
        isConstrained = false
        lastUpdated = Date()
    }

    // MARK: - Path Updates

    private func updateStatus(from path: NWPath) {
        isConnected = path.status == .satisfied
        isExpensive = path.isExpensive
        isConstrained = path.isConstrained
        connectionType = determineConnectionType(path)
        lastUpdated = Date()
    }

    // MARK: - Interface Detection

    private func determineConnectionType(
        _ path: NWPath
    ) -> ConnectionType {

        guard path.status == .satisfied else {
            return .unavailable
        }

        if path.usesInterfaceType(.wifi) {
            return .wifi
        }

        if path.usesInterfaceType(.cellular) {
            return .cellular
        }

        if path.usesInterfaceType(.wiredEthernet) {
            return .ethernet
        }

        if path.usesInterfaceType(.loopback) {
            return .loopback
        }

        return .other
    }

    // MARK: - Convenience Properties

    var isWiFi: Bool {
        isConnected && connectionType == .wifi
    }

    var isCellular: Bool {
        isConnected && connectionType == .cellular
    }

    var canPerformNetworkRequests: Bool {
        isConnected
    }

    var connectionDescription: String {
        switch connectionType {
        case .wifi:
            return "Wi-Fi"
        case .cellular:
            return "Cellular"
        case .ethernet:
            return "Ethernet"
        case .loopback:
            return "Loopback"
        case .other:
            return "Other connection"
        case .unavailable:
            return "No connection"
        }
    }
}
