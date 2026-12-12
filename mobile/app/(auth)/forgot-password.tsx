import { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");

  const isValidIdentifier = identifier.trim().length > 0;

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={styles.keyboardContainer}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={styles.container}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Return to login"
            onPress={() => router.back()}
            style={({ pressed }) => [
              styles.backButton,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.backButtonText}>‹  Back to login</Text>
          </Pressable>

          <View style={styles.content}>
            <View style={styles.iconContainer}>
              <Text style={styles.icon} accessibilityElementsHidden>
                🔐
              </Text>
            </View>

            <Text accessibilityRole="header" style={styles.title}>
              Forgot password?
            </Text>

            <Text style={styles.description}>
              Don't worry. Enter the email address or phone number associated
              with your MedOrbits account to begin the recovery process.
            </Text>

            <View style={styles.form}>
              <Text style={styles.label}>
                Email address or phone number
              </Text>

              <TextInput
                accessibilityLabel="Email address or phone number"
                accessibilityHint="Enter the contact information associated with your account"
                autoCapitalize="none"
                autoComplete="email"
                autoCorrect={false}
                keyboardType="email-address"
                onChangeText={setIdentifier}
                placeholder="Enter your email or phone"
                placeholderTextColor="#8A8585"
                returnKeyType="done"
                style={styles.input}
                value={identifier}
              />

              <Pressable
                accessibilityRole="button"
                accessibilityState={{
                  disabled: !isValidIdentifier,
                }}
                disabled={!isValidIdentifier}
                onPress={() => {
                  // TODO: Connect to the verified backend recovery endpoint.
                  // Do not disclose whether an account exists.
                }}
                style={({ pressed }) => [
                  styles.submitButton,
                  !isValidIdentifier && styles.submitButtonDisabled,
                  pressed && isValidIdentifier && styles.pressed,
                ]}
              >
                <Text style={styles.submitButtonText}>
                  Continue
                </Text>
              </Pressable>

              <Text style={styles.securityNote}>
                For your security, recovery responses should not reveal
                whether an email address or phone number is registered.
              </Text>
            </View>
          </View>

          <View style={styles.footer}>
            <Text style={styles.footerText}>
              Need assistance? Contact MedOrbits Support.
            </Text>
            <Text style={styles.footerBrand}>
              MEDORBITS
            </Text>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#F7F1EF",
  },
  keyboardContainer: {
    flex: 1,
  },
  container: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 16,
    paddingBottom: 20,
    justifyContent: "space-between",
  },
  backButton: {
    alignSelf: "flex-start",
    paddingVertical: 10,
    paddingHorizontal: 4,
  },
  backButtonText: {
    color: "#762E42",
    fontSize: 15,
    fontWeight: "600",
  },
  content: {
    width: "100%",
    maxWidth: 480,
    alignSelf: "center",
    gap: 18,
  },
  iconContainer: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: "#EBD9DC",
    alignItems: "center",
    justifyContent: "center",
  },
  icon: {
    fontSize: 29,
  },
  title: {
    color: "#342329",
    fontSize: 30,
    lineHeight: 38,
    fontWeight: "800",
  },
  description: {
    color: "#706267",
    fontSize: 15,
    lineHeight: 24,
  },
  form: {
    marginTop: 12,
    gap: 14,
  },
  label: {
    color: "#49373D",
    fontSize: 14,
    fontWeight: "700",
  },
  input: {
    minHeight: 54,
    borderWidth: 1,
    borderColor: "#D8C5C8",
    borderRadius: 13,
    backgroundColor: "#FBF7F5",
    paddingHorizontal: 16,
    color: "#342329",
    fontSize: 15,
  },
  submitButton: {
    minHeight: 54,
    borderRadius: 13,
    backgroundColor: "#762E42",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 5,
  },
  submitButtonDisabled: {
    backgroundColor: "#BCA6AC",
  },
  submitButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "700",
  },
  securityNote: {
    color: "#76696D",
    fontSize: 12,
    lineHeight: 19,
    marginTop: 3,
  },
  footer: {
    alignItems: "center",
    gap: 9,
    paddingTop: 20,
  },
  footerText: {
    color: "#75686C",
    fontSize: 12,
    textAlign: "center",
  },
  footerBrand: {
    color: "#762E42",
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 2.5,
  },
  pressed: {
    opacity: 0.75,
  },
});
