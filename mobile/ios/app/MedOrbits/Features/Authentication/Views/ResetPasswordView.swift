//
//  ResetPasswordView.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//  Platform: iOS
//

import SwiftUI

struct ResetPasswordView: View {

    // MARK: - Properties

    let resetToken: String

    var onResetPassword: (String, String) async throws -> Void
    var onBackToLogin: () -> Void

    // MARK: - State

    @State private var newPassword = ""
    @State private var confirmPassword = ""

    @State private var isPasswordVisible = false
    @State private var isConfirmPasswordVisible = false

    @State private var isLoading = false
    @State private var isResetSuccessful = false

    @State private var errorMessage: String?
    @State private var successMessage: String?

    @FocusState private var focusedField: Field?

    private enum Field {
        case newPassword
        case confirmPassword
    }

    // MARK: - Validation

    private var passwordsMatch: Bool {
        !newPassword.isEmpty &&
        newPassword == confirmPassword
    }

    private var isPasswordValid: Bool {
        newPassword.count >= 8 &&
        newPassword.rangeOfCharacter(
            from: .uppercaseLetters
        ) != nil &&
        newPassword.rangeOfCharacter(
            from: .lowercaseLetters
        ) != nil &&
        newPassword.rangeOfCharacter(
            from: .decimalDigits
        ) != nil
    }

    private var isFormValid: Bool {
        !resetToken.isEmpty &&
        isPasswordValid &&
        passwordsMatch
    }

    // MARK: - Body

    var body: some View {
        ZStack {
            AppColors.Background.primary
                .ignoresSafeArea()

            ScrollView {
                VStack(spacing: 28) {
                    header
                    introduction
                    resetForm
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
            .accessibilityLabel("Back to sign in")

            Spacer()

            Text("MEDORBIT GLOBAL")
                .font(.system(size: 15, weight: .bold))
                .tracking(1.5)
                .foregroundStyle(AppColors.Brand.maroon)
        }
    }

    // MARK: - Introduction

    private var introduction: some View {
        VStack(spacing: 14) {
            ZStack {
                Circle()
                    .fill(AppColors.Background.lavender)
                    .frame(width: 108, height: 108)

                Image(systemName: "lock.rotation")
                    .font(.system(size: 42))
                    .foregroundStyle(AppColors.Brand.maroon)
            }

            VStack(spacing: 8) {
                Text(
                    isResetSuccessful
                        ? "Password Updated"
                        : "Create New Password"
                )
                .font(AppTypography.headingLarge)
                .foregroundStyle(AppColors.Text.primary)

                Text(
                    isResetSuccessful
                        ? "Your password has been successfully updated."
                        : "Choose a strong password to secure your MedOrbits account."
                )
                .font(AppTypography.bodyMedium)
                .foregroundStyle(AppColors.Text.secondary)
                .multilineTextAlignment(.center)
                .lineSpacing(4)
            }
        }
        .frame(maxWidth: .infinity)
    }

    // MARK: - Reset Form

    private var resetForm: some View {
        VStack(alignment: .leading, spacing: 18) {

            if !isResetSuccessful {
                passwordField(
                    title: "New Password",
                    placeholder: "Enter new password",
                    text: $newPassword,
                    isVisible: $isPasswordVisible,
                    field: .newPassword
                )

                passwordField(
                    title: "Confirm New Password",
                    placeholder: "Re-enter new password",
                    text: $confirmPassword,
                    isVisible: $isConfirmPasswordVisible,
                    field: .confirmPassword
                )

                passwordRequirements

                if let errorMessage {
                    messageView(
                        errorMessage,
                        color: AppColors.Status.error,
                        icon: "exclamationmark.circle"
                    )
                }

                Button {
                    Task {
                        await resetPassword()
                    }
                } label: {
                    HStack(spacing: 10) {
                        if isLoading {
                            ProgressView()
                                .tint(.white)
                        }

                        Text(
                            isLoading
                                ? "Updating Password..."
                                : "Update Password"
                        )
                    }
                    .frame(maxWidth: .infinity)
                }
                .buttonStyle(.medOrbitsPrimary)
                .disabled(!isFormValid || isLoading)
                .opacity(isFormValid && !isLoading ? 1 : 0.6)

            } else {
                if let successMessage {
                    messageView(
                        successMessage,
                        color: AppColors.Status.success,
                        icon: "checkmark.circle"
                    )
                }

                Button(action: onBackToLogin) {
                    Text("Continue to Sign In")
                        .frame(maxWidth: .infinity)
                }
                .buttonStyle(.medOrbitsPrimary)
            }
        }
        .medOrbitsCard(
            background: AppColors.Background.sand,
            cornerRadius: AppRadius.Component.card,
            padding: 20
        )
    }

    // MARK: - Password Field

    private func passwordField(
        title: String,
        placeholder: String,
        text: Binding<String>,
        isVisible: Binding<Bool>,
        field: Field
    ) -> some View {

        VStack(alignment: .leading, spacing: 8) {
            Text(title)
                .font(AppTypography.labelLarge)
                .foregroundStyle(AppColors.Text.primary)

            HStack(spacing: 12) {
                Image(systemName: "lock")
                    .foregroundStyle(AppColors.Text.tertiary)

                Group {
                    if isVisible.wrappedValue {
                        TextField(placeholder, text: text)
                    } else {
                        SecureField(placeholder, text: text)
                    }
                }
                .textContentType(.newPassword)
                .focused($focusedField, equals: field)

                Button {
                    isVisible.wrappedValue.toggle()
                } label: {
                    Image(
                        systemName: isVisible.wrappedValue
                            ? "eye.slash"
                            : "eye"
                    )
                    .foregroundStyle(AppColors.Text.secondary)
                }
                .accessibilityLabel(
                    isVisible.wrappedValue
                        ? "Hide password"
                        : "Show password"
                )
            }
            .padding(.horizontal, 16)
            .frame(minHeight: 54)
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
    }

    // MARK: - Password Requirements

    private var passwordRequirements: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Password requirements")
                .font(AppTypography.labelLarge)
                .foregroundStyle(AppColors.Text.primary)

            requirement(
                "At least 8 characters",
                valid: newPassword.count >= 8
            )

            requirement(
                "At least one uppercase letter",
                valid: newPassword.rangeOfCharacter(
                    from: .uppercaseLetters
                ) != nil
            )

            requirement(
                "At least one lowercase letter",
                valid: newPassword.rangeOfCharacter(
                    from: .lowercaseLetters
                ) != nil
            )

            requirement(
                "At least one number",
                valid: newPassword.rangeOfCharacter(
                    from: .decimalDigits
                ) != nil
            )

            requirement(
                "Passwords match",
                valid: passwordsMatch
            )
        }
        .padding(.vertical, 4)
    }

    private func requirement(
        _ title: String,
        valid: Bool
    ) -> some View {
        HStack(spacing: 8) {
            Image(
                systemName: valid
                    ? "checkmark.circle.fill"
                    : "circle"
            )
            .foregroundStyle(
                valid
                    ? AppColors.Status.success
                    : AppColors.Text.tertiary
            )

            Text(title)
                .font(AppTypography.caption)
                .foregroundStyle(AppColors.Text.secondary)
        }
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
        Text("MedOrbits Global • Secure Account Recovery")
            .font(AppTypography.captionSmall)
            .foregroundStyle(AppColors.Text.tertiary)
            .frame(maxWidth: .infinity)
    }

    // MARK: - Reset Action

    @MainActor
    private func resetPassword() async {
        guard isFormValid, !isLoading else {
            errorMessage = "Please check your password and try again."
            return
        }

        focusedField = nil
        isLoading = true
        errorMessage = nil
        successMessage = nil

        defer {
            isLoading = false
        }

        do {
            try await onResetPassword(
                resetToken,
                newPassword
            )

            isResetSuccessful = true
            successMessage =
                "Your password has been updated. You can now sign in with your new password."

            newPassword = ""
            confirmPassword = ""

        } catch {
            errorMessage =
                "Unable to reset your password. The link may have expired or is invalid."
        }
    }
}

// MARK: - Preview

#Preview {
    NavigationStack {
        ResetPasswordView(
            resetToken: "preview-token",
            onResetPassword: { _, _ in },
            onBackToLogin: {}
        )
    }
}
