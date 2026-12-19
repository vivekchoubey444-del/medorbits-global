//
//  ForgotPasswordView.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//  Platform: iOS
//

import SwiftUI

struct ForgotPasswordView: View {

    // MARK: - Properties

    var onRequestReset: (String) async throws -> Void
    var onBackToLogin: () -> Void

    @State private var email = ""
    @State private var isLoading = false
    @State private var successMessage: String?
    @State private var errorMessage: String?

    @FocusState private var emailFocused: Bool

    // MARK: - Validation

    private var isValidEmail: Bool {
        email.trimmed.isValidEmail
    }

    // MARK: - Body

    var body: some View {
        ZStack {
            AppColors.Background.primary
                .ignoresSafeArea()

            ScrollView {
                VStack(alignment: .leading, spacing: 28) {
                    header

                    illustration

                    formSection

                    Spacer(minLength: 20)

                    footer
                }
                .padding(.horizontal, AppSpacing.Component.screenHorizontal)
                .padding(.top, 24)
                .padding(.bottom, 32)
                .frame(maxWidth: 520)
                .frame(maxWidth: .infinity)
            }
            .scrollIndicators(.hidden)
        }
        .navigationBarBackButtonHidden(true)
    }

    // MARK: - Header

    private var header: some View {
        HStack {
            Button(action: onBackToLogin) {
                Image(systemName: "arrow.left")
                    .font(.system(size: 18, weight: .semibold))
                    .foregroundStyle(AppColors.Brand.maroon)
                    .frame(width: 44, height: 44)
                    .background(AppColors.Background.sand)
                    .clipShape(Circle())
            }
            .accessibilityLabel("Back to login")

            Spacer()

            Text("MEDORBIT")
                .font(.system(size: 16, weight: .bold))
                .tracking(2)
                .foregroundStyle(AppColors.Brand.maroon)
        }
    }

    // MARK: - Illustration

    private var illustration: some View {
        VStack(spacing: 16) {
            ZStack {
                Circle()
                    .fill(AppColors.Background.lavender)
                    .frame(width: 112, height: 112)

                Image(systemName: "lock.rotation")
                    .font(.system(size: 44, weight: .medium))
                    .foregroundStyle(AppColors.Brand.maroon)
            }

            VStack(spacing: 8) {
                Text("Forgot Password?")
                    .font(AppTypography.headingLarge)
                    .foregroundStyle(AppColors.Text.primary)
                    .multilineTextAlignment(.center)

                Text(
                    "Don't worry. Enter your registered email address and we'll help you reset your password."
                )
                .font(AppTypography.bodyMedium)
                .foregroundStyle(AppColors.Text.secondary)
                .multilineTextAlignment(.center)
                .lineSpacing(4)
            }
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 12)
    }

    // MARK: - Form

    private var formSection: some View {
        VStack(alignment: .leading, spacing: 18) {

            VStack(alignment: .leading, spacing: 8) {
                Text("Email Address")
                    .font(AppTypography.labelLarge)
                    .foregroundStyle(AppColors.Text.primary)

                HStack(spacing: 12) {
                    Image(systemName: "envelope")
                        .foregroundStyle(AppColors.Text.tertiary)

                    TextField(
                        "Enter your registered email",
                        text: $email
                    )
                    .keyboardType(.emailAddress)
                    .textContentType(.emailAddress)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .focused($emailFocused)
                    .submitLabel(.send)
                    .onSubmit {
                        Task {
                            await requestPasswordReset()
                        }
                    }
                }
                .padding(.horizontal, 16)
                .frame(height: 54)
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
                        AppColors.Border.standard,
                        lineWidth: 1
                    )
                }
            }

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
                    await requestPasswordReset()
                }
            } label: {
                HStack(spacing: 10) {
                    if isLoading {
                        ProgressView()
                            .tint(.white)
                    }

                    Text(
                        isLoading
                            ? "Sending..."
                            : "Send Reset Instructions"
                    )
                }
                .frame(maxWidth: .infinity)
            }
            .buttonStyle(.medOrbitsPrimary)
            .disabled(!isValidEmail || isLoading)
            .opacity(isValidEmail && !isLoading ? 1 : 0.6)
        }
        .medOrbitsCard(
            background: AppColors.Background.sand,
            cornerRadius: AppRadius.Component.card,
            padding: 20
        )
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
                .font(AppTypography.bodySmall)
                .fixedSize(horizontal: false, vertical: true)
        }
        .foregroundStyle(color)
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(color.opacity(0.08))
        .clipShape(RoundedRectangle(cornerRadius: 10))
    }

    // MARK: - Footer

    private var footer: some View {
        VStack(spacing: 12) {
            Text("Remember your password?")
                .font(AppTypography.bodyMedium)
                .foregroundStyle(AppColors.Text.secondary)

            Button(action: onBackToLogin) {
                Text("Back to Sign In")
                    .font(AppTypography.titleMedium)
                    .foregroundStyle(AppColors.Brand.maroon)
            }
        }
        .frame(maxWidth: .infinity)
    }

    // MARK: - Password Reset

    @MainActor
    private func requestPasswordReset() async {
        let normalizedEmail = email.trimmed.lowercased()

        guard normalizedEmail.isValidEmail else {
            errorMessage = "Please enter a valid email address."
            successMessage = nil
            return
        }

        guard !isLoading else { return }

        emailFocused = false
        isLoading = true
        errorMessage = nil
        successMessage = nil

        defer {
            isLoading = false
        }

        do {
            try await onRequestReset(normalizedEmail)

            successMessage =
                "If an account exists for this email, password reset instructions will be sent."
        } catch {
            errorMessage =
                "Unable to process your request right now. Please try again."
        }
    }
}

// MARK: - Preview

#Preview {
    NavigationStack {
        ForgotPasswordView(
            onRequestReset: { _ in },
            onBackToLogin: {}
        )
    }
}
