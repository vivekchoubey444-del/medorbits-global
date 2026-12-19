//
//  Date+Extensions.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//  Platform: iOS
//  Framework: Capacitor
//

import Foundation

extension Date {

    // MARK: - Formatting

    func formatted(
        as format: String = "dd MMM yyyy",
        locale: Locale = .current,
        timeZone: TimeZone = .current
    ) -> String {
        let formatter = DateFormatter()
        formatter.locale = locale
        formatter.timeZone = timeZone
        formatter.dateFormat = format
        return formatter.string(from: self)
    }

    var displayDate: String {
        formatted(as: "dd MMM yyyy")
    }

    var displayDateTime: String {
        formatted(as: "dd MMM yyyy, hh:mm a")
    }

    var displayTime: String {
        formatted(as: "hh:mm a")
    }

    var apiDate: String {
        formatted(as: "yyyy-MM-dd", locale: Locale(identifier: "en_US_POSIX"))
    }

    var iso8601String: String {
        ISO8601DateFormatter().string(from: self)
    }

    // MARK: - Date Components

    var calendar: Calendar {
        Calendar.current
    }

    var startOfDay: Date {
        calendar.startOfDay(for: self)
    }

    var endOfDay: Date {
        calendar.date(
            byAdding: DateComponents(day: 1, second: -1),
            to: startOfDay
        ) ?? self
    }

    var startOfMonth: Date {
        let components = calendar.dateComponents(
            [.year, .month],
            from: self
        )

        return calendar.date(from: components) ?? self
    }

    var startOfYear: Date {
        let components = calendar.dateComponents(
            [.year],
            from: self
        )

        return calendar.date(from: components) ?? self
    }

    var year: Int {
        calendar.component(.year, from: self)
    }

    var month: Int {
        calendar.component(.month, from: self)
    }

    var day: Int {
        calendar.component(.day, from: self)
    }

    // MARK: - Relative Dates

    var isToday: Bool {
        calendar.isDateInToday(self)
    }

    var isYesterday: Bool {
        calendar.isDateInYesterday(self)
    }

    var isTomorrow: Bool {
        calendar.isDateInTomorrow(self)
    }

    var isInPast: Bool {
        self < Date()
    }

    var isInFuture: Bool {
        self > Date()
    }

    var isWeekend: Bool {
        calendar.isDateInWeekend(self)
    }

    var isSameDayAsNow: Bool {
        calendar.isDateInToday(self)
    }

    // MARK: - Date Arithmetic

    func addingDays(_ days: Int) -> Date {
        calendar.date(
            byAdding: .day,
            value: days,
            to: self
        ) ?? self
    }

    func addingMonths(_ months: Int) -> Date {
        calendar.date(
            byAdding: .month,
            value: months,
            to: self
        ) ?? self
    }

    func addingYears(_ years: Int) -> Date {
        calendar.date(
            byAdding: .year,
            value: years,
            to: self
        ) ?? self
    }

    func addingHours(_ hours: Int) -> Date {
        calendar.date(
            byAdding: .hour,
            value: hours,
            to: self
        ) ?? self
    }

    // MARK: - Comparisons

    func isSameDay(as date: Date) -> Bool {
        calendar.isDate(self, inSameDayAs: date)
    }

    func daysBetween(_ date: Date) -> Int {
        calendar.dateComponents(
            [.day],
            from: calendar.startOfDay(for: self),
            to: calendar.startOfDay(for: date)
        ).day ?? 0
    }

    func isWithin(_ startDate: Date, and endDate: Date) -> Bool {
        self >= startDate && self <= endDate
    }

    // MARK: - Human Readable

    var relativeDescription: String {
        let formatter = RelativeDateTimeFormatter()
        formatter.locale = .current
        formatter.unitsStyle = .full
        return formatter.localizedString(for: self, relativeTo: Date())
    }

    var shortRelativeDescription: String {
        let formatter = RelativeDateTimeFormatter()
        formatter.locale = .current
        formatter.unitsStyle = .short
        return formatter.localizedString(for: self, relativeTo: Date())
    }

    // MARK: - Validation

    func isWithinPastDays(_ days: Int) -> Bool {
        guard days >= 0 else { return false }

        let earliestDate = Date().addingDays(-days)
        return self >= earliestDate && self <= Date()
    }

    func isWithinNextDays(_ days: Int) -> Bool {
        guard days >= 0 else { return false }

        let latestDate = Date().addingDays(days)
        return self >= Date() && self <= latestDate
    }
}
