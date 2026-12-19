//
//  DocumentPickerHelper.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//  Platform: iOS
//

import Foundation
import UIKit
import UniformTypeIdentifiers

@MainActor
final class DocumentPickerHelper: NSObject {

    // MARK: - Singleton

    static let shared = DocumentPickerHelper()

    // MARK: - Properties

    private var continuation:
        CheckedContinuation<[PickedDocument], Error>?

    private weak var activePicker: UIDocumentPickerViewController?

    private override init() {
        super.init()
    }

    // MARK: - Document Model

    struct PickedDocument: Sendable {
        let url: URL
        let name: String
        let fileExtension: String
        let mimeType: String
        let size: Int64
    }

    // MARK: - Errors

    enum PickerError: LocalizedError {
        case pickerAlreadyActive
        case presentationFailed
        case accessDenied
        case invalidFile
        case fileTooLarge
        case cancelled

        var errorDescription: String? {
            switch self {
            case .pickerAlreadyActive:
                return "A document picker is already active."
            case .presentationFailed:
                return "Unable to open the document picker."
            case .accessDenied:
                return "Access to the selected document was denied."
            case .invalidFile:
                return "The selected file is invalid."
            case .fileTooLarge:
                return "The selected file exceeds the allowed size."
            case .cancelled:
                return "Document selection was cancelled."
            }
        }
    }

    // MARK: - Pick Documents

    func pickDocuments(
        allowedTypes: [UTType] = [.pdf, .image, .plainText],
        allowsMultipleSelection: Bool = false,
        maximumFileSize: Int64 = 20 * 1024 * 1024
    ) async throws -> [PickedDocument] {

        guard continuation == nil else {
            throw PickerError.pickerAlreadyActive
        }

        guard let presenter = Self.topViewController() else {
            throw PickerError.presentationFailed
        }

        let picker = UIDocumentPickerViewController(
            forOpeningContentTypes: allowedTypes,
            asCopy: false
        )

        picker.allowsMultipleSelection = allowsMultipleSelection
        picker.delegate = self

        return try await withCheckedThrowingContinuation { continuation in
            self.continuation = continuation
            self.activePicker = picker

            presenter.present(picker, animated: true)
        }
    }

    // MARK: - File Validation

    private func validate(
        url: URL,
        maximumFileSize: Int64
    ) throws -> PickedDocument {

        let hasAccess = url.startAccessingSecurityScopedResource()

        defer {
            if hasAccess {
                url.stopAccessingSecurityScopedResource()
            }
        }

        guard FileManager.default.fileExists(
            atPath: url.path
        ) else {
            throw PickerError.invalidFile
        }

        let attributes = try FileManager.default.attributesOfItem(
            atPath: url.path
        )

        let size = (attributes[.size] as? NSNumber)?.int64Value ?? 0

        guard size <= maximumFileSize else {
            throw PickerError.fileTooLarge
        }

        let fileExtension = url.pathExtension.lowercased()

        let mimeType = UTType(filenameExtension: fileExtension)?
            .preferredMIMEType ?? "application/octet-stream"

        return PickedDocument(
            url: url,
            name: url.lastPathComponent,
            fileExtension: fileExtension,
            mimeType: mimeType,
            size: size
        )
    }

    // MARK: - View Controller

    private static func topViewController(
        from controller: UIViewController? = {
            UIApplication.shared.connectedScenes
                .compactMap { $0 as? UIWindowScene }
                .flatMap(\.windows)
                .first(where: \.isKeyWindow)?
                .rootViewController
        }()
    ) -> UIViewController? {

        if let navigation = controller as? UINavigationController {
            return topViewController(from: navigation.visibleViewController)
        }

        if let tab = controller as? UITabBarController {
            return topViewController(from: tab.selectedViewController)
        }

        if let presented = controller?.presentedViewController {
            return topViewController(from: presented)
        }

        return controller
    }

    // MARK: - Completion

    private func finish(
        with result: Result<[PickedDocument], Error>
    ) {
        let currentContinuation = continuation

        continuation = nil
        activePicker = nil

        currentContinuation?.resume(with: result)
    }
}

// MARK: - UIDocumentPickerDelegate

extension DocumentPickerHelper: UIDocumentPickerDelegate {

    func documentPicker(
        _ controller: UIDocumentPickerViewController,
        didPickDocumentsAt urls: [URL]
    ) {

        let maximumFileSize = Int64(20 * 1024 * 1024)

        do {
            let documents = try urls.map {
                try validate(
                    url: $0,
                    maximumFileSize: maximumFileSize
                )
            }

            finish(with: .success(documents))
        } catch {
            finish(with: .failure(error))
        }
    }

    func documentPickerWasCancelled(
        _ controller: UIDocumentPickerViewController
    ) {
        finish(with: .failure(PickerError.cancelled))
    }
}
