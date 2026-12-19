//
//  RegisterView.swift
//  MedOrbits Global
//
//  Version: 3.2.2
//  Platform: iOS
//

import SwiftUI

struct RegisterView: View {

    // MARK: - Actions

    var onRegister: (RegistrationData) async throws -> Void
    var onLogin: () -> Void
    var onTerms: () -> Void
    var onPrivacyPolicy: () -> Void

    // MARK: - State

    @State private var fullName = ""
    @State private var email = ""
    @State private var phone = ""
    @State private var password = ""
    @State private var confirmPassword = ""

    @State private var isPasswordVisible = false
    @State private var isConfirmPasswordVisible = false
    @State private var acceptedTerms = false
    @State private var isLoading = false
    @State private var errorMessage: String?
    @State private var successMessage: String?

    @FocusState private var focusedField: Field?

    private enum Field {
        case fullName
        case email
        case phone
        case password
        case confirmPassword
    }

    // MARK: - Registration Model

    struct RegistrationData {
        let fullName: String
        let email: String
        let phone: String
        let password: String
    }

    // MARK: - Validation

    private var passwordsMatch: Bool {
        !password.isEmpty && password == confirmPassword
    }

    private var isFormValid: Bool {
        fullName.trimmed.count >= 2 &&
        email.trimmed.isValidEmail &&
        phone.trimmed.isValidIndianMobileNumber &&
        password.count >= 8 &&
        passwordsMatch &&
        acceptedTerms
    }

    // MARK: - Body

    var body: some View {
        ZStack {
            AppColors.Background.primary
                .ignoresSafeArea()

            ScrollView {
                VStack(spacing: 26) {
                    header
                    introduction
                    registrationForm
                    footer
                }
                .padding(.horizontal, AppSpacing.Component.screenHorizontal)
                .padding(.top, 26)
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
            VStack(alignment: .leading, spacing: 4) {
                Text("MEDORBIT")
                    .font(.system(size: 21, weight: .bold))
                    .tracking(2)
                    .foregroundStyle(AppColors.Brand.maroon)

                Text("GLOBAL")
                    .font(.system(size: 10, weight: .semibold))
                    .tracking(4)
                    .foregroundStyle(AppColors.Text.secondary)
            }

            Spacer()

            Image(systemName: "person.crop.circle.badge.plus")
                .font(.system(size: 25))
                .foregroundStyle(AppColors.Brand.maroon)
                .frame(width: 52, height: 52)
                .background(AppColors.Background.champagne)
                .clipShape(Circle())
        }
    }

    // MARK: - Introduction

    private var introduction: some View {
        VStack(alignment: .leading, spacing: 9) {
            Text("Create Your Account")
                .font(AppTypography.displaySmall)
                .foregroundStyle(AppColors.Text.primary)

            Text(
                "Join MedOrbits Global to explore admissions, education and student support services."
            )
            .font(AppTypography.bodyMedium)
            .foregroundStyle(AppColors.Text.secondary)
            .lineSpacing(5)
            .fixedSize(horizontal: false, vertical: true)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    // MARK: - Registration Form

    private var registrationForm: some View {
        VStack(alignment: .leading, spacing: 17) {

            // Full Name

            formField("Full Name", icon: "person") {
                TextField("Enter your full name", text: $fullName)
                    .textContentType(.name)
                    .textInputAutocapitalization(.words)
                    .focused($focusedField, equals: .fullName)
                    .submitLabel(.next)
                    .onSubmit {
                        focusedField = .email
                    }
            }

            // Email

            formField("Email Address", icon: "envelope") {
                TextField("Enter your email", text: $email)
                    .keyboardType(.emailAddress)
                    .textContentType(.emailAddress)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .focused($focusedField, equals: .email)
                    .submitLabel(.next)
                    .onSubmit {
                        focusedField = .phone
                    }
            }

            // Phone

            formField("Mobile Number", icon: "phone") {
                TextField("10-digit mobile number", text: $phone)
                    .keyboardType(.phonePad)
                    .textContentType(.telephoneNumber)
                    .focused($focusedField, equals: .phone)
                    .onChange(of: phone) { _, newValue in
                        phone = String(
                            newValue.filter(\.isNumber).prefix(10)
                        )
                    }
            }

            // Password

            formField("Password", icon: "lock") {
                HStack {
                    Group {
                        if isPasswordVisible {
                            TextField(
                                "Create a password",
                                text: $password
                            )
                        } else {
                            SecureField(
                                "Create a password",
                                text: $password
                            )
                        }
                    }
                    .textContentType(.newPassword)
                    .focused($focusedField, equals: .password)
                    .submitLabel(.next)
                    .onSubmit {
                        focusedField = .confirmPassword
                    }

                    visibilityButton(
                        isVisible: $isPasswordVisible,
                        label: "password"
                    )
                }
            }

            // Confirm Password

            formField("Confirm Password", icon: "lock.fill") {
                HStack {
                    Group {
                        if isConfirmPasswordVisible {
                            TextField(
                                "Re-enter your password",
                                text: $confirmPassword
                            )
                        } else {
                            SecureField(
                                "Re-enter your password",
                                text: $confirmPassword
                            )
                        }
                    }
                    .textContentType(.newPassword)
                    .focused($focusedField, equals: .confirmPassword)
                    .submitLabel(.done)
                    .onSubmit {
                        Task {
                            await register()
                        }
                    }

                    visibilityButton(
                        isVisible: $isConfirmPasswordVisible,
                        label: "confirm password"
                    )
                }
            }

            // Password Validation

            VStack(alignment: .leading, spacing: 6) {
                passwordRule("At least 8 characters", valid: password.count >= 8)
                passwordRule(
                    "Passwords match",
                    valid: passwordsMatch
                )
            }
            .padding(.leading, 4)

            // Terms

            Button {
                acceptedTerms.toggle()
            } label: {
                HStack(alignment: .top, spacing: 10) {
                    Image(
                        systemName: acceptedTerms
                            ? "checkmark.square.fill"
                            : "square"
                    )
                    .font(.system(size: 19))
                    .foregroundStyle(AppColors.Brand.maroon)

                    Text("I agree to the Terms of Service and Privacy Policy.")
                        .font(AppTypography.bodySmall)
                        .foregroundStyle(AppColors.Text.secondary)
                        .multilineTextAlignment(.leading)
                }
            }

            HStack(spacing: 16) {
                Button("Terms of Service", action: onTerms)
                Button("Privacy Policy", action: onPrivacyPolicy)
            }
            .font(AppTypography.caption)
            .foregroundStyle(AppColors.Brand.maroon)

            // Messages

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

            // Register Button

            Button {
                Task {
                    await register()
                }
            } label: {
                HStack(spacing: 10) {
                    if isLoading {
                        ProgressView()
                            .tint(.white)
                    }

                    Text(
                        isLoading
                            ? "Creating Account..."
                            : "Create Account"
                    )
                }
                .frame(maxWidth: .infinity)
            }
            .buttonStyle(.medOrbitsPrimary)
            .disabled(!isFormValid || isLoading)
            .opacity(isFormValid && !isLoading ? 1 : 0.6)
        }
        .medOrbitsCard(
            background: AppColors.Background.sand,
            cornerRadius: AppRadius.Component.card,
            padding: 20
        )
    }

    // MARK: - Form Field

    private func formField<Content: View>(
        _ title: String,
        icon: String,
        @ViewBuilder content: () -> Content
    ) -> some View {

        VStack(alignment: .leading, spacing: 8) {
            Text(title)
                .font(AppTypography.labelLarge)
                .foregroundStyle(AppColors.Text.primary)

            HStack(spacing: 12) {
                Image(systemName: icon)
                    .foregroundStyle(AppColors.Text.tertiary)

                content()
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

    // MARK: - Password Visibility

    private func visibilityButton(
        isVisible: Binding<Bool>,
        label: String
    ) -> some View {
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
                ? "Hide \(label)"
                : "Show \(label)"
        )
    }

    // MARK: - Password Rules

    private func passwordRule(
        _ title: String,
        valid: Bool
    ) -> some View {
        HStack(spacing: 7) {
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
        HStack(spacing: 5) {
            Text("Already have an account?")
                .foregroundStyle(AppColors.Text.secondary)

            Button("Sign In", action: onLogin)
                .fontWeight(.semibold)
                .foregroundStyle(AppColors.Brand.maroon)
        }
        .font(AppTypography.bodyMedium)
    }

    // MARK: - Registration Action

    @MainActor
    private func register() async {
        guard isFormValid else {
            errorMessage = "Please complete all fields correctly."
            return
        }

        guard !isLoading else { return }

        focusedField = nil
        isLoading = true
        errorMessage = nil
        successMessage = nil

        defer {
            isLoading = false
        }

        let data = RegistrationData(
            fullName: fullName.trimmed,
            email: email.trimmed.lowercased(),
            phone: phone.trimmed,
            password: password
        )

        do {
            try await onRegister(data)
            successMessage = "Your registration request was submitted."
        } catch {
            errorMessage =
                "Unable to create your account. Please try again."
        }
    }
}

// MARK: - Preview

#Preview {
    NavigationStack {
        RegisterView(
            onRegister: { _ in },
            onLogin: {},
            onTerms: {},
            onPrivacyPolicy: {}
        )
    }
}
