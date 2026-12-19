//
//  CertificatePinning.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//  Platform: iOS
//

import Foundation
import Security
import CryptoKit

// MARK: - Certificate Pinning Configuration

struct CertificatePinningConfiguration: Sendable {

    /// Hostname mapped to accepted SHA-256 certificate fingerprints.
    /// Each fingerprint must contain exactly 32 bytes.
    let pins: [String: Set<Data>]

    init(pins: [String: Set<Data>]) throws {
        guard !pins.isEmpty else {
            throw CertificatePinningError.noPinsConfigured
        }

        for (host, fingerprints) in pins {
            guard !host.isEmpty,
                  host == host.lowercased(),
                  !fingerprints.isEmpty else {
                throw CertificatePinningError.invalidConfiguration
            }

            for fingerprint in fingerprints {
                guard fingerprint.count == 32 else {
                    throw CertificatePinningError.invalidFingerprint
                }
            }
        }

        self.pins = pins
    }

    func fingerprints(for host: String) -> Set<Data>? {
        pins[host.lowercased()]
    }
}

// MARK: - Certificate Pinning Errors

enum CertificatePinningError: LocalizedError {

    case noPinsConfigured
    case invalidConfiguration
    case invalidFingerprint
    case missingServerTrust
    case invalidServerTrust
    case certificateUnavailable
    case pinMismatch
    case unsupportedAuthenticationMethod

    var errorDescription: String? {
        switch self {
        case .noPinsConfigured:
            return "No certificate pins have been configured."

        case .invalidConfiguration:
            return "Certificate pinning configuration is invalid."

        case .invalidFingerprint:
            return "A certificate fingerprint must be 32 bytes."

        case .missingServerTrust:
            return "The server certificate could not be obtained."

        case .invalidServerTrust:
            return "The server TLS certificate is not trusted."

        case .certificateUnavailable:
            return "The server certificate is unavailable."

        case .pinMismatch:
            return "The server certificate does not match a trusted pin."

        case .unsupportedAuthenticationMethod:
            return "The TLS authentication method is unsupported."
        }
    }
}

// MARK: - Certificate Pinning Delegate

final class CertificatePinningDelegate:
    NSObject,
    URLSessionDelegate,
    @unchecked Sendable {

    private let configuration: CertificatePinningConfiguration

    init(configuration: CertificatePinningConfiguration) {
        self.configuration = configuration
        super.init()
    }

    // MARK: TLS Authentication

    func urlSession(
        _ session: URLSession,
        didReceive challenge: URLAuthenticationChallenge,
        completionHandler: @escaping (
            URLSession.AuthChallengeDisposition,
            URLCredential?
        ) -> Void
    ) {

        guard challenge.protectionSpace.authenticationMethod
                == NSURLAuthenticationMethodServerTrust else {

            completionHandler(.performDefaultHandling, nil)
            return
        }

        guard let serverTrust =
                challenge.protectionSpace.serverTrust else {

            completionHandler(.cancelAuthenticationChallenge, nil)
            return
        }

        let host = challenge.protectionSpace.host.lowercased()

        guard let acceptedPins =
                configuration.fingerprints(for: host) else {

            completionHandler(.cancelAuthenticationChallenge, nil)
            return
        }

        // Validate the normal system certificate chain first.
        guard SecTrustEvaluateWithError(serverTrust, nil) else {
            completionHandler(.cancelAuthenticationChallenge, nil)
            return
        }

        guard let certificate =
                SecTrustCopyCertificateChain(serverTrust) as? [SecCertificate],
              let leafCertificate = certificate.first else {

            completionHandler(.cancelAuthenticationChallenge, nil)
            return
        }

        // Hash the DER-encoded leaf certificate.
        let certificateData = SecCertificateCopyData(
            leafCertificate
        ) as Data

        let fingerprint = Data(
            SHA256.hash(data: certificateData)
        )

        guard acceptedPins.contains(fingerprint) else {
            completionHandler(.cancelAuthenticationChallenge, nil)
            return
        }

        completionHandler(
            .useCredential,
            URLCredential(trust: serverTrust)
        )
    }
}

// MARK: - Pinned URL Session Factory

enum PinnedURLSession {

    static func make(
        configuration pinConfiguration:
            CertificatePinningConfiguration,
        timeout: TimeInterval = 30
    ) -> URLSession {

        let delegate = CertificatePinningDelegate(
            configuration: pinConfiguration
        )

        let sessionConfiguration =
            URLSessionConfiguration.ephemeral

        sessionConfiguration.timeoutIntervalForRequest = timeout
        sessionConfiguration.timeoutIntervalForResource = 120
        sessionConfiguration.httpShouldSetCookies = false
        sessionConfiguration.httpCookieAcceptPolicy = .never
        sessionConfiguration.urlCache = nil

        return URLSession(
            configuration: sessionConfiguration,
            delegate: delegate,
            delegateQueue: nil
        )
    }
}
