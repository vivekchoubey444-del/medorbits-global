//
//  ImageCompressor.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//  Platform: iOS
//

import Foundation
import UIKit
import ImageIO
import UniformTypeIdentifiers

enum ImageCompressor {

    // MARK: - Configuration

    struct Configuration {
        var maximumDimension: CGFloat = 2048
        var compressionQuality: CGFloat = 0.75
        var maximumOutputSize: Int = 5 * 1024 * 1024
        var outputFormat: OutputFormat = .jpeg

        enum OutputFormat {
            case jpeg
            case png

            var fileExtension: String {
                switch self {
                case .jpeg: return "jpg"
                case .png: return "png"
                }
            }

            var mimeType: String {
                switch self {
                case .jpeg: return "image/jpeg"
                case .png: return "image/png"
                }
            }

            var imageType: UTType {
                switch self {
                case .jpeg: return .jpeg
                case .png: return .png
                }
            }
        }
    }

    struct CompressionResult {
        let data: Data
        let fileName: String
        let mimeType: String
        let originalSize: Int
        let compressedSize: Int

        var compressionRatio: Double {
            guard originalSize > 0 else { return 0 }

            return 1.0 - (
                Double(compressedSize) / Double(originalSize)
            )
        }

        var savedBytes: Int {
            max(0, originalSize - compressedSize)
        }
    }

    // MARK: - Errors

    enum CompressionError: LocalizedError {
        case invalidImage
        case invalidConfiguration
        case compressionFailed
        case outputTooLarge

        var errorDescription: String? {
            switch self {
            case .invalidImage:
                return "The selected image could not be decoded."
            case .invalidConfiguration:
                return "Image compression settings are invalid."
            case .compressionFailed:
                return "Image compression failed."
            case .outputTooLarge:
                return "The compressed image exceeds the allowed size."
            }
        }
    }

    // MARK: - Compress Data

    static func compress(
        _ data: Data,
        fileName: String = "image",
        configuration: Configuration = Configuration()
    ) throws -> CompressionResult {

        try validate(configuration)

        guard let image = UIImage(data: data) else {
            throw CompressionError.invalidImage
        }

        let resizedImage = resize(
            image,
            maximumDimension: configuration.maximumDimension
        )

        guard let output = encode(
            resizedImage,
            format: configuration.outputFormat,
            quality: configuration.compressionQuality,
            maximumSize: configuration.maximumOutputSize
        ) else {
            throw CompressionError.compressionFailed
        }

        guard output.count <= configuration.maximumOutputSize else {
            throw CompressionError.outputTooLarge
        }

        let safeName = URL(fileURLWithPath: fileName)
            .deletingPathExtension()
            .lastPathComponent

        return CompressionResult(
            data: output,
            fileName: "\(safeName).\(configuration.outputFormat.fileExtension)",
            mimeType: configuration.outputFormat.mimeType,
            originalSize: data.count,
            compressedSize: output.count
        )
    }

    // MARK: - Compress File

    static func compress(
        fileURL: URL,
        configuration: Configuration = Configuration()
    ) throws -> CompressionResult {

        let data = try Data(contentsOf: fileURL)

        return try compress(
            data,
            fileName: fileURL.lastPathComponent,
            configuration: configuration
        )
    }

    // MARK: - Resize

    private static func resize(
        _ image: UIImage,
        maximumDimension: CGFloat
    ) -> UIImage {

        let originalSize = image.size

        guard originalSize.width > 0,
              originalSize.height > 0 else {
            return image
        }

        let longestSide = max(
            originalSize.width,
            originalSize.height
        )

        guard longestSide > maximumDimension else {
            return image
        }

        let scale = maximumDimension / longestSide

        let targetSize = CGSize(
            width: originalSize.width * scale,
            height: originalSize.height * scale
        )

        let renderer = UIGraphicsImageRenderer(
            size: targetSize
        )

        return renderer.image { _ in
            image.draw(
                in: CGRect(origin: .zero, size: targetSize)
            )
        }
    }

    // MARK: - Encode

    private static func encode(
        _ image: UIImage,
        format: Configuration.OutputFormat,
        quality: CGFloat,
        maximumSize: Int
    ) -> Data? {

        switch format {
        case .png:
            return image.pngData()

        case .jpeg:
            var currentQuality = quality

            for _ in 0..<8 {
                guard let data = image.jpegData(
                    compressionQuality: currentQuality
                ) else {
                    return nil
                }

                if data.count <= maximumSize {
                    return data
                }

                currentQuality = max(
                    0.1,
                    currentQuality - 0.1
                )
            }

            return image.jpegData(compressionQuality: 0.1)
        }
    }

    // MARK: - Validation

    private static func validate(
        _ configuration: Configuration
    ) throws {

        guard configuration.maximumDimension > 0,
              configuration.maximumDimension.isFinite,
              (0...1).contains(configuration.compressionQuality),
              configuration.maximumOutputSize > 0 else {
            throw CompressionError.invalidConfiguration
        }
    }
}
