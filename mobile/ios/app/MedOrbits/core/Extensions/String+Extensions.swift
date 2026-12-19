//
//  String+Extensions.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//  Platform: iOS
//  Framework: Capacitor
//

import Foundation

extension String {

    // MARK: - Trimming

    var trimmed: String {
        trimmingCharacters(in: .whitespacesAndNewlines)
    }

    var isBlank: Bool {
        trimmed.isEmpty
    }

    var isNotBlank: Bool {
        !isBlank
    }

    // MARK: - Validation

    var isValidEmail: Bool {
        let pattern = #"^[A-Z0-9a-z._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$"#
        return range(
            of: pattern,
            options: .regularExpression
        ) != nil
    }

    var isValidIndianMobileNumber: Bool {
        let normalized = filter(\.isNumber)
        return normalized.count == 10 &&
            normalized.first.map { ("6"..."9").contains(String($0)) } == true
    }

    var isValidURL: Bool {
        guard
            let url = URL(string: trimmed),
            let scheme = url.scheme?.lowercased(),
            ["http", "https"].contains(scheme),
            url.host != nil
        else {
            return false
        }

        return true
    }

    var containsOnlyDigits: Bool {
        !isEmpty && allSatisfy(\.isNumber)
    }

    var containsOnlyLetters: Bool {
        !isEmpty && allSatisfy(\.isLetter)
    }

    // MARK: - Case Conversion

    var capitalizedFirst: String {
        guard let firstCharacter = first else { return self }

        return String(firstCharacter).uppercased() +
            String(dropFirst())
    }

    var camelCaseToWords: String {
        replacingOccurrences(
            of: #"([a-z0-9])([A-Z])"#,
            with: "$1 $2",
            options: .regularExpression
        )
    }

    // MARK: - Safe Access

    subscript(safe index: Int) -> Character? {
        guard index >= 0, index < count else { return nil }
        return self[self.index(startIndex, offsetBy: index)]
    }

    func truncated(to length: Int, trailing: String = "...") -> String {
        guard length >= 0, count > length else { return self }

        let endIndex = index(startIndex, offsetBy: length)
        return String(self[..<endIndex]) + trailing
    }

    // MARK: - Formatting

    var digitsOnly: String {
        filter(\.isNumber)
    }

    var normalizedWhitespace: String {
        split(whereSeparator: \.isWhitespace)
            .joined(separator: " ")
    }

    var removingHTMLTags: String {
        replacingOccurrences(
            of: #"<[^>]+>"#,
            with: "",
            options: .regularExpression
        )
    }

    // MARK: - Encoding

    var urlEncoded: String? {
        addingPercentEncoding(
            withAllowedCharacters: .urlQueryAllowed
        )
    }

    var base64Encoded: String {
        Data(utf8).base64EncodedString()
    }

    var base64Decoded: String? {
        guard
            let data = Data(base64Encoded: self),
            let decoded = String(data: data, encoding: .utf8)
        else {
            return nil
        }

        return decoded
    }

    // MARK: - Search

    func containsIgnoringCase(_ value: String) -> Bool {
        range(
            of: value,
            options: [.caseInsensitive, .diacriticInsensitive]
        ) != nil
    }

    func matches(_ pattern: String) -> Bool {
        range(
            of: pattern,
            options: .regularExpression
        ) != nil
    }

    // MARK: - Display

    var initials: String {
        let words = trimmed.split(whereSeparator: \.isWhitespace)

        return words
            .prefix(2)
            .compactMap(\.first)
            .map { String($0).uppercased() }
            .joined()
    }

    var nilIfBlank: String? {
        isBlank ? nil : trimmed
    }
}
