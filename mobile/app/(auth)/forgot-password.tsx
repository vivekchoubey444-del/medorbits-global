import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { router } from 'expo-router';

const COLORS = {
  forest: '#162D25',
  forestLight: '#203B30',
  gold: '#D6B779',
  cream: '#F5EBD8',
  sand: '#E8DDC9',
  muted: '#857E70',
  danger: '#A63D40',
  success: '#397653',
  input: '#FBF6ED',
};

const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_BASE_URL ?? 'https://medorbits.in/api';

const FORGOT_PASSWORD_ENDPOINT =
  process.env.EXPO_PUBLIC_FORGOT_PASSWORD_ENDPOINT ??
  '/auth/forgot-password';

type FormErrors = {
  email?: string;
};

export default function ForgotPasswordScreen() {
  const [email, setEmail] = useState('');
  const [errors, setErrors] = useState<FormErrors>({});
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const validateEmail = (): boolean => {
    const normalizedEmail = email.trim().toLowerCase();

    if (!normalizedEmail) {
      setErrors({ email: 'Please enter your email address.' });
      return false;
    }

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailPattern.test(normalizedEmail)) {
      setErrors({ email: 'Please enter a valid email address.' });
      return false;
    }

    setErrors({});
    return true;
  };

  const handleSubmit = async () => {
    if (loading || !validateEmail()) return;

    setLoading(true);

    try {
      const baseUrl = API_BASE_URL.replace(/\/+$/, '');
      const endpoint = FORGOT_PASSWORD_ENDPOINT.startsWith('/')
        ? FORGOT_PASSWORD_ENDPOINT
        : `/${FORGOT_PASSWORD_ENDPOINT}`;

      const response = await fetch(`${baseUrl}${endpoint}`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
        }),
      });

      if (!response.ok) {
        throw new Error(`Password reset request failed (${response.status}).`);
      }

      setSubmitted(true);
    } catch {
      Alert.alert(
        'Unable to process request',
        'We could not connect to the password recovery service. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = () => {
    router.replace('/(auth)/login');
  };

  return (
    <View style={styles.container}>
      <StatusBar style="light" />

      <View style={styles.topSection}>
        <View style={styles.brandMark}>
          <Text style={styles.brandInitial}>M</Text>
        </View>

        <Text style={styles.brandName}>MedOrbits</Text>
        <Text style={styles.brandSubtitle}>GLOBAL EDUCATION PLATFORM</Text>
      </View>

      <KeyboardAvoidingView
        style={styles.keyboardArea}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.card}>
            <View style={styles.iconContainer}>
              <Text style={styles.lockIcon}>⌑</Text>
            </View>

            {!submitted ? (
              <>
                <Text style={styles.heading}>Forgot password?</Text>

                <Text style={styles.description}>
                  Don't worry. Enter the email address associated with your
                  MedOrbits account and we'll help you reset your password.
                </Text>

                <Text style={styles.label}>Email address</Text>

                <TextInput
                  value={email}
                  onChangeText={(value) => {
                    setEmail(value);
                    if (errors.email) setErrors({});
                  }}
                  placeholder="Enter your registered email"
                  placeholderTextColor={COLORS.muted}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="email"
                  textContentType="emailAddress"
                  editable={!loading}
                  returnKeyType="send"
                  onSubmitEditing={handleSubmit}
                  accessibilityLabel="Registered email address"
                  style={[
                    styles.input,
                    errors.email ? styles.inputError : null,
                  ]}
                />

                {errors.email ? (
                  <Text style={styles.errorText}>{errors.email}</Text>
                ) : null}

                <TouchableOpacity
                  style={[
                    styles.submitButton,
                    loading ? styles.buttonDisabled : null,
                  ]}
                  onPress={handleSubmit}
                  disabled={loading}
                  accessibilityRole="button"
                  accessibilityLabel="Send password reset instructions"
                >
                  {loading ? (
                    <ActivityIndicator color={COLORS.forest} />
                  ) : (
                    <Text style={styles.submitButtonText}>
                      Send reset instructions
                    </Text>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={handleLogin}
                  disabled={loading}
                  style={styles.backButton}
                  accessibilityRole="button"
                >
                  <Text style={styles.backButtonText}>
                    ← Back to login
                  </Text>
                </TouchableOpacity>
              </>
            ) : (
              <>
                <Text style={styles.heading}>Check your inbox</Text>

                <Text style={styles.description}>
                  If an account exists for the email address you entered,
                  password reset instructions will be sent shortly.
                </Text>

                <View style={styles.successNotice}>
                  <Text style={styles.successNoticeText}>
                    Please check your inbox and spam folder.
                  </Text>
                </View>

                <TouchableOpacity
                  style={styles.submitButton}
                  onPress={handleLogin}
                  accessibilityRole="button"
                >
                  <Text style={styles.submitButtonText}>
                    Return to login
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => {
                    setSubmitted(false);
                    setEmail('');
                    setErrors({});
                  }}
                  style={styles.backButton}
                >
                  <Text style={styles.backButtonText}>
                    Use another email address
                  </Text>
                </TouchableOpacity>
              </>
            )}
          </View>

          <Text style={styles.footer}>
            Secure account recovery · MedOrbits Global
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.forest,
  },

  topSection: {
    alignItems: 'center',
    paddingTop: Platform.OS === 'ios' ? 65 : 48,
    paddingBottom: 30,
  },

  brandMark: {
    width: 54,
    height: 54,
    borderRadius: 17,
    backgroundColor: COLORS.gold,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },

  brandInitial: {
    color: COLORS.forest,
    fontSize: 30,
    fontWeight: '900',
  },

  brandName: {
    color: COLORS.cream,
    fontSize: 25,
    fontWeight: '800',
    letterSpacing: 0.5,
  },

  brandSubtitle: {
    color: COLORS.gold,
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 2.2,
    marginTop: 5,
  },

  keyboardArea: {
    flex: 1,
  },

  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 22,
    paddingBottom: 25,
  },

  card: {
    backgroundColor: COLORS.cream,
    borderRadius: 25,
    paddingHorizontal: 23,
    paddingVertical: 30,
    borderWidth: 1,
    borderColor: COLORS.gold,
  },

  iconContainer: {
    alignSelf: 'center',
    width: 62,
    height: 62,
    borderRadius: 20,
    backgroundColor: COLORS.sand,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },

  lockIcon: {
    color: COLORS.forest,
    fontSize: 36,
    fontWeight: '700',
  },

  heading: {
    color: COLORS.forest,
    fontSize: 25,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 12,
  },

  description: {
    color: COLORS.muted,
    fontSize: 14,
    lineHeight: 22,
    textAlign: 'center',
    marginBottom: 27,
  },

  label: {
    color: COLORS.forest,
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 9,
  },

  input: {
    height: 54,
    borderWidth: 1,
    borderColor: COLORS.sand,
    borderRadius: 12,
    paddingHorizontal: 15,
    color: COLORS.forest,
    backgroundColor: COLORS.input,
    fontSize: 14,
  },

  inputError: {
    borderColor: COLORS.danger,
  },

  errorText: {
    color: COLORS.danger,
    fontSize: 12,
    marginTop: 7,
  },

  submitButton: {
    minHeight: 54,
    borderRadius: 13,
    backgroundColor: COLORS.gold,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 23,
  },

  buttonDisabled: {
    opacity: 0.65,
  },

  submitButtonText: {
    color: COLORS.forest,
    fontSize: 14,
    fontWeight: '800',
  },

  backButton: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 18,
  },

  backButtonText: {
    color: COLORS.forestLight,
    fontSize: 13,
    fontWeight: '700',
  },

  successNotice: {
    backgroundColor: '#E5EEDF',
    borderRadius: 12,
    padding: 14,
    marginTop: 3,
  },

  successNoticeText: {
    color: COLORS.success,
    fontSize: 13,
    lineHeight: 20,
    textAlign: 'center',
    fontWeight: '600',
  },

  footer: {
    color: COLORS.gold,
    textAlign: 'center',
    fontSize: 11,
    marginTop: 24,
    marginBottom: 10,
  },
});
