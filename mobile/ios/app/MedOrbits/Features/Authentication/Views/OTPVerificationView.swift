//
//  OTPVerificationView.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//  Platform: iOS
//

import SwiftUI

struct OTPVerificationView: View {

    // MARK: - Properties

    let destination: String
    let otpLength: Int

    var onVerify: (String) async throws -> Void
    var onResend: () async throws -> Void
    var onBack: () -> Void

    // MARK: - State

    @State private var otp = ""
    @State private var isVerifying = false
    @State private var isResending = false
    @State private var resendCountdown = 30
    @State private var errorMessage: String?
    @State private var successMessage: String?

    @FocusState private var isOTPFocused: Bool

    private let timer = Timer.publish(
        every: 1,
        on: .main,
        in: .common
    ).autoconnect()

    // MARK: - Initialization

    init(
        destination: String,
        otpLength: Int = 6,
        onVerify: @escaping (String) async throws -> Void,
        onResend: @escaping () async throws -> Void,
        onBack: @escaping () -> Void
    ) {
        self.destination = destination
        self.otpLength = max(4, min(otpLength, 8))
        self.onVerify = onVerify
        self.onResend = onResend
        self.onBack = onBack
    }

    // MARK: - Body

    var body: some View {
        ZStack {
            AppColors.Background.primary
                .ignoresSafeArea()

            ScrollView {
                VStack(spacing: 28) {
                    header
                    illustration
                    verificationForm
                    footer
                }
                .padding(.horizontal, AppSpacing.Component.screenHorizontal)
                .padding(.top, 30)
                .padding(.bottom, 36)
                .frame(maxWidth: 520)
                .frame(maxWidth: .infinity)
            }
            .scrollIndicators(.hidden)
        }
        .navigationBarBackButtonHidden(true)
        .onReceive(timer) { _ in
            guard resendCountdown > 0 else { return }
            resendCountdown -= 1
        }
    }

    // MARK: - Header

    private var header: some View {
        HStack {
            Button(action: onBack) {
                Image(systemName: "arrow.left")
                    .font(.system(size: 18, weight: .semibold))
                    .foregroundStyle(AppColors.Brand.maroon)
                    .frame(width: 44, height: 44)
                    .background(AppColors.Background.sand)
                    .clipShape(Circle())
            }
            .accessibilityLabel("Go back")

            Spacer()

            Text("MEDORBIT GLOBAL")
                .font(.system(size: 15, weight: .bold))
                .tracking(1.5)
                .foregroundStyle(AppColors.Brand.maroon)
        }
    }

    // MARK: - Illustration

    private var illustration: some View {
        VStack(spacing: 16) {
            ZStack {
                Circle()
                    .fill(AppColors.Background.lavender)
                    .frame(width: 110, height: 110)

                Image(systemName: "message.badge.filled.fill")
                    .font(.system(size: 42))
                    .foregroundStyle(AppColors.Brand.maroon)
            }

            VStack(spacing: 8) {
                Text("Verify Your Account")
                    .font(AppTypography.headingLarge)
                    .foregroundStyle(AppColors.Text.primary)

                Text("Enter the \(otpLength)-digit verification code sent to")
                    .font(AppTypography.bodyMedium)
                    .foregroundStyle(AppColors.Text.secondary)
                    .multilineTextAlignment(.center)

                Text(destination)
                    .font(AppTypography.titleMedium)
                    .foregroundStyle(AppColors.Brand.maroon)
                    .multilineTextAlignment(.center)
                    .textSelection(.enabled)
            }
        }
        .frame(maxWidth: .infinity)
    }

    // MARK: - Verification Form

    private var verificationForm: some View {
        VStack(spacing: 20) {

            otpInput

            if let errorMessage {
                messageView(
                    errorMessage,
                    color: AppColors.Status.error,
                    icon: "exclamationmark.circle"
                )
            }

            if let successMessage {
                messageView(
                    successMessage,
                    color: AppColors.Status.success,
                    icon: "checkmark.circle"
                )
            }

            Button {
                Task {
                    await verifyOTP()
                }
            } label: {
                HStack(spacing: 10) {
                    if isVerifying {
                        ProgressView()
                            .tint(.white)
                    }

                    Text(isVerifying ? "Verifying..." : "Verify Code")
                }
                .frame(maxWidth: .infinity)
            }
            .buttonStyle(.medOrbitsPrimary)
            .disabled(
                otp.count != otpLength ||
                isVerifying ||
                isResending
            )
            .opacity(otp.count == otpLength ? 1 : 0.6)

            resendSection
        }
        .medOrbitsCard(
            background: AppColors.Background.sand,
            cornerRadius: AppRadius.Component.card,
            padding: 20
        )
    }

    // MARK: - OTP Input

    private var otpInput: some View {
        VStack(spacing: 12) {
            Text("Verification Code")
                .font(AppTypography.labelLarge)
                .foregroundStyle(AppColors.Text.primary)

            ZStack {
                HStack(spacing: 9) {
                    ForEach(0..<otpLength, id: \.self) { index in
                        otpDigit(at: index)
                    }
                }

                TextField("", text: $otp)
                    .keyboardType(.numberPad)
                    .textContentType(.oneTimeCode)
                    .focused($isOTPFocused)
                    .foregroundStyle(.clear)
                    .tint(.clear)
                    .opacity(0.02)
                    .frame(height: 58)
                    .onChange(of: otp) { _, newValue in
                        let digits = String(
                            newValue.filter(\.isNumber).prefix(otpLength)
                        )

                        if digits != newValue {
                            otp = digits
                        }

                        errorMessage = nil
                    }
                    .accessibilityLabel("One-time verification code")
            }
            .contentShape(Rectangle())
            .onTapGesture {
                isOTPFocused = true
            }
        }
    }

    private func otpDigit(at index: Int) -> some View {
        let characters = Array(otp)
        let digit = index < characters.count
            ? String(characters[index])
            : ""

        let isCurrent = index == otp.count

        return Text(digit.isEmpty ? " " : digit)
            .font(.system(size: 22, weight: .semibold, design: .rounded))
            .foregroundStyle(AppColors.Text.primary)
            .frame(maxWidth: .infinity)
            .frame(height: 58)
            .background(AppColors.Background.secondary)
            .clipShape(
                RoundedRectangle(
                    cornerRadius: AppRadius.Component.textField
                )
            )
            .overlay {
                RoundedRectangle(
                    cornerRadius: AppRadius.Component.textField
                )
                .strokeBorder(
                    isCurrent
                        ? AppColors.Brand.maroon
                        : AppColors.Border.standard,
                    lineWidth: isCurrent ? 1.8 : 1
                )
            }
            .accessibilityHidden(true)
    }

    // MARK: - Resend

    private var resendSection: some View {
        HStack(spacing: 5) {
            Text("Didn't receive the code?")
                .foregroundStyle(AppColors.Text.secondary)

            if resendCountdown > 0 {
                Text("Resend in \(resendCountdown)s")
                    .foregroundStyle(AppColors.Text.tertiary)
            } else {
                Button {
                    Task {
                        await resendOTP()
                    }
                } label: {
                    Text(isResending ? "Sending..." : "Resend Code")
                        .fontWeight(.semibold)
                        .foregroundStyle(AppColors.Brand.maroon)
                }
                .disabled(isResending || isVerifying)
            }
        }
        .font(AppTypography.bodySmall)
        .frame(maxWidth: .infinity)
    }

    // MARK: - Message

    private func messageView(
        _ message: String,
        color: Color,
        icon: String
    ) -> some View {
        HStack(alignment: .top, spacing: 8) {
            Image(systemName: icon)

            Text(message)
                .fixedSize(horizontal: false, vertical: true)
        }
        .font(AppTypography.bodySmall)
        .foregroundStyle(color)
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(color.opacity(0.08))
        .clipShape(RoundedRectangle(cornerRadius: 10))
    }

    // MARK: - Footer

    private var footer: some View {
        VStack(spacing: 10) {
            Text("Keep your verification code private.")
                .font(AppTypography.bodySmall)
                .foregroundStyle(AppColors.Text.secondary)

            Text("MedOrbits Global • Secure Verification")
                .font(AppTypography.captionSmall)
                .foregroundStyle(AppColors.Text.tertiary)
        }
        .frame(maxWidth: .infinity)
    }

    // MARK: - Verify

    @MainActor
    private func verifyOTP() async {
        guard otp.count == otpLength,
              !isVerifying,
              !isResending else {
            return
        }

        isOTPFocused = false
        isVerifying = true
        errorMessage = nil
        successMessage = nil

        defer {
            isVerifying = false
        }

        do {
            try await onVerify(otp)
            successMessage = "Verification successful."
        } catch {
            errorMessage = "The code is invalid or has expired. Try again."
        }
    }

    // MARK: - Resend Action

    @MainActor
    private func resendOTP() async {
        guard resendCountdown == 0,
              !isResending,
              !isVerifying else {
            return
        }

        isResending = true
        errorMessage = nil
        successMessage = nil

        defer {
            isResending = false
        }

        do {
            try await onResend()
            otp = ""
            resendCountdown = 30
            successMessage = "A new verification code has been sent."
            isOTPFocused = true
        } catch {
            errorMessage = "Unable to resend the code. Please try again."
        }
    }
}

// MARK: - Preview

#Preview {
    NavigationStack {
        OTPVerificationView(
            destination: "v•••••@medorbits.in",
            onVerify: { _ in },
            onResend: {},
            onBack: {}
        )
    }
}
