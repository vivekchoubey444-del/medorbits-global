import { useMemo, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";

type RegistrationForm = {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  confirmPassword: string;
};

const INITIAL_FORM: RegistrationForm = {
  fullName: "",
  email: "",
  phone: "",
  password: "",
  confirmPassword: "",
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^\+?[0-9]{10,15}$/;

export default function RegisterScreen() {
  const router = useRouter();

  const [form, setForm] = useState<RegistrationForm>(INITIAL_FORM);
  const [consent, setConsent] = useState(false);
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [confirmPasswordVisible, setConfirmPasswordVisible] =
    useState(false);

  const [errors, setErrors] = useState<
    Partial<Record<keyof RegistrationForm | "consent", string>>
  >({});

  const [submitting, setSubmitting] = useState(false);

  const updateField = (field: keyof RegistrationForm, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));

    setErrors((current) => {
      const next = { ...current };
      delete next[field];
      return next;
    });
  };

  const passwordChecks = useMemo(
    () => ({
      length: form.password.length >= 8,
      uppercase: /[A-Z]/.test(form.password),
      lowercase: /[a-z]/.test(form.password),
      number: /\d/.test(form.password),
    }),
    [form.password],
  );

  const validateForm = () => {
    const nextErrors: typeof errors = {};

    if (form.fullName.trim().length < 2) {
      nextErrors.fullName = "Enter your full name.";
    }

    if (!EMAIL_PATTERN.test(form.email.trim())) {
      nextErrors.email = "Enter a valid email address.";
    }

    const normalizedPhone = form.phone.replace(/[\s()-]/g, "");
    if (!PHONE_PATTERN.test(normalizedPhone)) {
      nextErrors.phone = "Enter a valid phone number with country code if needed.";
    }

    if (
      !passwordChecks.length ||
      !passwordChecks.uppercase ||
      !passwordChecks.lowercase ||
      !passwordChecks.number
    ) {
      nextErrors.password =
        "Use at least 8 characters with uppercase, lowercase, and a number.";
    }

    if (form.confirmPassword !== form.password) {
      nextErrors.confirmPassword = "Passwords do not match.";
    }

    if (!consent) {
      nextErrors.consent = "Please accept the required terms to continue.";
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleRegister = () => {
    if (submitting || !validateForm()) return;

    // Backend integration required before account creation:
    // 1. Send registration data over HTTPS.
    // 2. Validate all fields and consent on the server.
    // 3. Apply rate limiting, abuse detection, and bot protection.
    // 4. Hash passwords using a secure password-hashing algorithm.
    // 5. Verify email/phone ownership before activating the account.
    // 6. Return generic responses that do not expose existing accounts.

    Alert.alert(
      "Registration unavailable",
      "Account creation is not connected yet. Your information has not been submitted.",
    );
  };

  const renderInput = (
    label: string,
    field: keyof RegistrationForm,
    options: {
      placeholder: string;
      keyboardType?: "default" | "email-address" | "phone-pad";
      autoCapitalize?: "none" | "sentences" | "words";
      secureTextEntry?: boolean;
      visible?: boolean;
      toggleVisibility?: () => void;
      autoComplete?: "name" | "email" | "tel" | "new-password" | "off";
    } = { placeholder: "" },
  ) => (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>

      <View style={styles.inputContainer}>
        <TextInput
          accessibilityLabel={label}
          style={styles.input}
          value={form[field]}
          onChangeText={(value) => updateField(field, value)}
          placeholder={options.placeholder}
          placeholderTextColor="#9B8D8F"
          keyboardType={options.keyboardType ?? "default"}
          autoCapitalize={options.autoCapitalize ?? "sentences"}
          autoCorrect={false}
          secureTextEntry={
            options.secureTextEntry && !options.visible
          }
          autoComplete={options.autoComplete ?? "off"}
          textContentType={
            field === "password" || field === "confirmPassword"
              ? "newPassword"
              : "none"
          }
          editable={!submitting}
          returnKeyType="next"
        />

        {options.toggleVisibility ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              options.visible ? "Hide password" : "Show password"
            }
            onPress={options.toggleVisibility}
            style={styles.visibilityButton}
          >
            <Text style={styles.visibilityText}>
              {options.visible ? "Hide" : "Show"}
            </Text>
          </Pressable>
        ) : null}
      </View>

      {errors[field] ? (
        <Text accessibilityRole="alert" style={styles.errorText}>
          {errors[field]}
        </Text>
      ) : null}
    </View>
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.header}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Back to login"
              onPress={() => router.replace("/(auth)/login")}
              style={styles.backButton}
            >
              <Text style={styles.backButtonText}>‹</Text>
            </Pressable>

            <View style={styles.brandMark}>
              <Text style={styles.brandMarkText}>M</Text>
            </View>

            <Text style={styles.eyebrow}>MEDORBITS ACCOUNT</Text>
            <Text accessibilityRole="header" style={styles.title}>
              Create your account
            </Text>
            <Text style={styles.subtitle}>
              Register to access admissions guidance, college information,
              applications, and career resources.
            </Text>
          </View>

          <View style={styles.card}>
            {renderInput("Full name", "fullName", {
              placeholder: "Enter your full name",
              autoComplete: "name",
            })}

            {renderInput("Email address", "email", {
              placeholder: "you@example.com",
              keyboardType: "email-address",
              autoCapitalize: "none",
              autoComplete: "email",
            })}

            {renderInput("Phone number", "phone", {
              placeholder: "Enter your phone number",
              keyboardType: "phone-pad",
              autoComplete: "tel",
            })}

            {renderInput("Password", "password", {
              placeholder: "Create a strong password",
              secureTextEntry: true,
              visible: passwordVisible,
              toggleVisibility: () =>
                setPasswordVisible((visible) => !visible),
              autoComplete: "new-password",
            })}

            <View style={styles.passwordRules}>
              <Text style={styles.passwordRulesTitle}>
                Password requirements
              </Text>
              {[
                ["At least 8 characters", passwordChecks.length],
                ["One uppercase letter", passwordChecks.uppercase],
                ["One lowercase letter", passwordChecks.lowercase],
                ["One number", passwordChecks.number],
              ].map(([label, passed]) => (
                <Text
                  key={String(label)}
                  style={[
                    styles.passwordRule,
                    passed ? styles.passwordRulePassed : undefined,
                  ]}
                >
                  {passed ? "✓" : "○"} {String(label)}
                </Text>
              ))}
            </View>

            {renderInput("Confirm password", "confirmPassword", {
              placeholder: "Re-enter your password",
              secureTextEntry: true,
              visible: confirmPasswordVisible,
              toggleVisibility: () =>
                setConfirmPasswordVisible((visible) => !visible),
              autoComplete: "new-password",
            })}

            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: consent }}
              onPress={() => {
                setConsent((value) => !value);
                setErrors((current) => {
                  const next = { ...current };
                  delete next.consent;
                  return next;
                });
              }}
              style={styles.consentRow}
            >
              <View style={[styles.checkbox, consent && styles.checkboxChecked]}>
                {consent ? <Text style={styles.checkmark}>✓</Text> : null}
              </View>

              <Text style={styles.consentText}>
                I agree to the Terms of Service and Privacy Policy and consent
                to the processing of my information for account-related
                services.
              </Text>
            </Pressable>

            {errors.consent ? (
              <Text accessibilityRole="alert" style={styles.errorText}>
                {errors.consent}
              </Text>
            ) : null}

            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: submitting }}
              disabled={submitting}
              onPress={handleRegister}
              style={({ pressed }) => [
                styles.submitButton,
                pressed && styles.submitButtonPressed,
                submitting && styles.submitButtonDisabled,
              ]}
            >
              <Text style={styles.submitButtonText}>
                {submitting ? "Please wait..." : "Create account"}
              </Text>
            </Pressable>

            <Text style={styles.securityNote}>
              Your account must be verified before activation. Never share
              your password or verification code.
            </Text>
          </View>

          <View style={styles.loginRow}>
            <Text style={styles.loginText}>Already have an account?</Text>
            <Pressable
              accessibilityRole="link"
              onPress={() => router.replace("/(auth)/login")}
            >
              <Text style={styles.loginLink}> Sign in</Text>
            </Pressable>
          </View>

          <Text style={styles.footer}>
            © {new Date().getFullYear()} MedOrbits. All rights reserved.
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
    backgroundColor: "#F7F1EF",
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 22,
    paddingTop: 14,
    paddingBottom: 32,
  },
  header: {
    alignItems: "center",
    paddingTop: 12,
    paddingBottom: 24,
  },
  backButton: {
    alignSelf: "flex-start",
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: "#EFE3E3",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 22,
  },
  backButtonText: {
    color: "#762E42",
    fontSize: 30,
    lineHeight: 34,
  },
  brandMark: {
    width: 54,
    height: 54,
    borderRadius: 18,
    backgroundColor: "#762E42",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  brandMarkText: {
    color: "#FFFFFF",
    fontSize: 28,
    fontWeight: "800",
  },
  eyebrow: {
    color: "#946D76",
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 2,
    marginBottom: 8,
  },
  title: {
    color: "#35252A",
    fontSize: 28,
    fontWeight: "800",
    textAlign: "center",
  },
  subtitle: {
    color: "#786B6E",
    fontSize: 14,
    lineHeight: 21,
    textAlign: "center",
    marginTop: 9,
    maxWidth: 330,
  },
  card: {
    backgroundColor: "#FFF9F6",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "#EADBD9",
    padding: 20,
    gap: 17,
  },
  field: {
    gap: 8,
  },
  label: {
    color: "#49363B",
    fontSize: 13,
    fontWeight: "700",
  },
  inputContainer: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E3D3D2",
    borderRadius: 13,
    backgroundColor: "#FBF5F2",
    paddingHorizontal: 14,
  },
  input: {
    flex: 1,
    minHeight: 50,
    color: "#35252A",
    fontSize: 14,
    paddingVertical: 10,
  },
  visibilityButton: {
    paddingVertical: 8,
    paddingLeft: 10,
  },
  visibilityText: {
    color: "#762E42",
    fontSize: 12,
    fontWeight: "700",
  },
  errorText: {
    color: "#B42332",
    fontSize: 12,
    lineHeight: 17,
  },
  passwordRules: {
    backgroundColor: "#F5EBE8",
    borderRadius: 12,
    padding: 12,
    gap: 6,
    marginTop: -7,
  },
  passwordRulesTitle: {
    color: "#49363B",
    fontSize: 12,
    fontWeight: "700",
    marginBottom: 2,
  },
  passwordRule: {
    color: "#88777A",
    fontSize: 11,
  },
  passwordRulePassed: {
    color: "#28734F",
  },
  consentRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    marginTop: 2,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderWidth: 1.5,
    borderColor: "#B99DA2",
    borderRadius: 5,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  checkboxChecked: {
    backgroundColor: "#762E42",
    borderColor: "#762E42",
  },
  checkmark: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "800",
  },
  consentText: {
    flex: 1,
    color: "#75676B",
    fontSize: 11,
    lineHeight: 17,
  },
  submitButton: {
    minHeight: 52,
    borderRadius: 14,
    backgroundColor: "#762E42",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  submitButtonPressed: {
    opacity: 0.88,
  },
  submitButtonDisabled: {
    opacity: 0.6,
  },
  submitButtonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "800",
  },
  securityNote: {
    color: "#958589",
    fontSize: 10,
    lineHeight: 15,
    textAlign: "center",
  },
  loginRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    marginTop: 24,
  },
  loginText: {
    color: "#786B6E",
    fontSize: 13,
  },
  loginLink: {
    color: "#762E42",
    fontSize: 13,
    fontWeight: "800",
  },
  footer: {
    color: "#A18F93",
    fontSize: 10,
    textAlign: "center",
    marginTop: 24,
  },
});
