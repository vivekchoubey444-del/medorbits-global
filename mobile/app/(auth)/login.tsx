import { useState } from "react";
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
import { Link, useRouter } from "expo-router";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LoginScreen() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<{
    email?: string;
    password?: string;
  }>({});

  const updateEmail = (value: string) => {
    setEmail(value);
    setErrors((current) => ({ ...current, email: undefined }));
  };

  const updatePassword = (value: string) => {
    setPassword(value);
    setErrors((current) => ({ ...current, password: undefined }));
  };

  const validate = () => {
    const nextErrors: typeof errors = {};

    if (!EMAIL_PATTERN.test(email.trim())) {
      nextErrors.email = "Enter a valid email address.";
    }

    if (!password) {
      nextErrors.password = "Enter your password.";
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleLogin = () => {
    if (submitting || !validate()) return;

    // Backend integration required:
    // - Send credentials only over HTTPS.
    // - Authenticate against the verified MedOrbits API.
    // - Apply server-side rate limiting and abuse controls.
    // - Use secure token storage and session rotation.
    // - Handle MFA and account verification where required.
    // - Never store passwords or authentication tokens in logs.
    // - Return generic authentication errors.

    Alert.alert(
      "Sign-in unavailable",
      "Authentication is not connected yet. Your credentials have not been submitted.",
    );
  };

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
            <View style={styles.brandMark}>
              <Text style={styles.brandMarkText}>M</Text>
            </View>

            <Text style={styles.eyebrow}>WELCOME TO MEDORBITS</Text>

            <Text accessibilityRole="header" style={styles.title}>
              Sign in
            </Text>

            <Text style={styles.subtitle}>
              Access your admissions guidance, applications, college
              information, and career resources.
            </Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Welcome back</Text>
            <Text style={styles.cardSubtitle}>
              Enter your registered account details.
            </Text>

            <View style={styles.field}>
              <Text style={styles.label}>Email address</Text>

              <TextInput
                accessibilityLabel="Email address"
                style={styles.input}
                value={email}
                onChangeText={updateEmail}
                placeholder="you@example.com"
                placeholderTextColor="#9B8D8F"
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                textContentType="emailAddress"
                editable={!submitting}
                returnKeyType="next"
              />

              {errors.email ? (
                <Text accessibilityRole="alert" style={styles.errorText}>
                  {errors.email}
                </Text>
              ) : null}
            </View>

            <View style={styles.field}>
              <View style={styles.labelRow}>
                <Text style={styles.label}>Password</Text>

                <Link href="/(auth)/forgot-password" asChild>
                  <Pressable accessibilityRole="link">
                    <Text style={styles.forgotLink}>Forgot password?</Text>
                  </Pressable>
                </Link>
              </View>

              <View style={styles.passwordContainer}>
                <TextInput
                  accessibilityLabel="Password"
                  style={styles.passwordInput}
                  value={password}
                  onChangeText={updatePassword}
                  placeholder="Enter your password"
                  placeholderTextColor="#9B8D8F"
                  secureTextEntry={!passwordVisible}
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="current-password"
                  textContentType="password"
                  editable={!submitting}
                  returnKeyType="done"
                  onSubmitEditing={handleLogin}
                />

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    passwordVisible ? "Hide password" : "Show password"
                  }
                  onPress={() =>
                    setPasswordVisible((visible) => !visible)
                  }
                  style={styles.visibilityButton}
                >
                  <Text style={styles.visibilityText}>
                    {passwordVisible ? "Hide" : "Show"}
                  </Text>
                </Pressable>
              </View>

              {errors.password ? (
                <Text accessibilityRole="alert" style={styles.errorText}>
                  {errors.password}
                </Text>
              ) : null}
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: submitting }}
              disabled={submitting}
              onPress={handleLogin}
              style={({ pressed }) => [
                styles.submitButton,
                pressed && styles.submitButtonPressed,
                submitting && styles.submitButtonDisabled,
              ]}
            >
              <Text style={styles.submitButtonText}>
                {submitting ? "Signing in..." : "Sign in"}
              </Text>
            </Pressable>

            <View style={styles.dividerRow}>
              <View style={styles.divider} />
              <Text style={styles.dividerText}>NEW TO MEDORBITS?</Text>
              <View style={styles.divider} />
            </View>

            <Pressable
              accessibilityRole="button"
              onPress={() => router.push("/(auth)/register")}
              style={styles.createAccountButton}
            >
              <Text style={styles.createAccountText}>Create an account</Text>
            </Pressable>

            <Text style={styles.securityNote}>
              Protect your account. Never share your password or verification
              codes with anyone.
            </Text>
          </View>

          <Pressable
            accessibilityRole="link"
            onPress={() => router.replace("/(tabs)")}
            style={styles.publicLink}
          >
            <Text style={styles.publicLinkText}>
              Continue to public information
            </Text>
            <Text style={styles.publicLinkArrow}> →</Text>
          </Pressable>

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
    justifyContent: "center",
    paddingHorizontal: 22,
    paddingTop: 28,
    paddingBottom: 32,
  },
  header: {
    alignItems: "center",
    marginBottom: 26,
  },
  brandMark: {
    width: 58,
    height: 58,
    borderRadius: 19,
    backgroundColor: "#762E42",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  brandMarkText: {
    color: "#FFFFFF",
    fontSize: 30,
    fontWeight: "800",
  },
  eyebrow: {
    color: "#946D76",
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 2,
    marginBottom: 9,
  },
  title: {
    color: "#35252A",
    fontSize: 30,
    fontWeight: "800",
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
    padding: 21,
    gap: 19,
  },
  cardTitle: {
    color: "#35252A",
    fontSize: 21,
    fontWeight: "800",
  },
  cardSubtitle: {
    color: "#88777A",
    fontSize: 13,
    marginTop: -13,
  },
  field: {
    gap: 8,
  },
  labelRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  label: {
    color: "#49363B",
    fontSize: 13,
    fontWeight: "700",
  },
  input: {
    minHeight: 52,
    borderWidth: 1,
    borderColor: "#E3D3D2",
    borderRadius: 13,
    backgroundColor: "#FBF5F2",
    paddingHorizontal: 14,
    color: "#35252A",
    fontSize: 14,
  },
  passwordContainer: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E3D3D2",
    borderRadius: 13,
    backgroundColor: "#FBF5F2",
    paddingHorizontal: 14,
  },
  passwordInput: {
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
  forgotLink: {
    color: "#762E42",
    fontSize: 12,
    fontWeight: "700",
  },
  errorText: {
    color: "#B42332",
    fontSize: 12,
    lineHeight: 17,
  },
  submitButton: {
    minHeight: 53,
    borderRadius: 14,
    backgroundColor: "#762E42",
    alignItems: "center",
    justifyContent: "center",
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
  dividerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  divider: {
    flex: 1,
    height: 1,
    backgroundColor: "#E9DAD7",
  },
  dividerText: {
    color: "#A08D91",
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 1,
  },
  createAccountButton: {
    minHeight: 49,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: "#762E42",
    alignItems: "center",
    justifyContent: "center",
  },
  createAccountText: {
    color: "#762E42",
    fontSize: 14,
    fontWeight: "800",
  },
  securityNote: {
    color: "#958589",
    fontSize: 10,
    lineHeight: 15,
    textAlign: "center",
  },
  publicLink: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    marginTop: 25,
  },
  publicLinkText: {
    color: "#762E42",
    fontSize: 13,
    fontWeight: "700",
  },
  publicLinkArrow: {
    color: "#762E42",
    fontSize: 16,
  },
  footer: {
    color: "#A18F93",
    fontSize: 10,
    textAlign: "center",
    marginTop: 27,
  },
});
