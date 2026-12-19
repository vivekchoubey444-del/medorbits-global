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

const REGISTER_ENDPOINT =
  process.env.EXPO_PUBLIC_REGISTER_ENDPOINT ?? '/auth/register';

type RegistrationForm = {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  confirmPassword: string;
};

type FormErrors = Partial<Record<keyof RegistrationForm, string>> & {
  terms?: string;
};

const INITIAL_FORM: RegistrationForm = {
  fullName: '',
  email: '',
  phone: '',
  password: '',
  confirmPassword: '',
};

export default function RegisterScreen() {
  const [form, setForm] = useState<RegistrationForm>(INITIAL_FORM);
  const [errors, setErrors] = useState<FormErrors>({});
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const updateField = (
    field: keyof RegistrationForm,
    value: string
  ) => {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));

    setErrors((previous) => ({
      ...previous,
      [field]: undefined,
    }));
  };

  const validateForm = (): boolean => {
    const nextErrors: FormErrors = {};

    const name = form.fullName.trim();
    const email = form.email.trim().toLowerCase();
    const phone = form.phone.trim();
    const password = form.password;

    if (!name) {
      nextErrors.fullName = 'Please enter your full name.';
    } else if (name.length < 2 || name.length > 100) {
      nextErrors.fullName = 'Name must contain 2–100 characters.';
    }

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!email) {
      nextErrors.email = 'Please enter your email address.';
    } else if (!emailPattern.test(email)) {
      nextErrors.email = 'Please enter a valid email address.';
    }

    if (phone && !/^\+?[0-9\s()-]{7,20}$/.test(phone)) {
      nextErrors.phone = 'Please enter a valid phone number.';
    }

    if (!password) {
      nextErrors.password = 'Please create a password.';
    } else if (password.length < 8) {
      nextErrors.password = 'Password must contain at least 8 characters.';
    } else if (!/[A-Z]/.test(password)) {
      nextErrors.password = 'Include at least one uppercase letter.';
    } else if (!/[a-z]/.test(password)) {
      nextErrors.password = 'Include at least one lowercase letter.';
    } else if (!/[0-9]/.test(password)) {
      nextErrors.password = 'Include at least one number.';
    }

    if (!form.confirmPassword) {
      nextErrors.confirmPassword = 'Please confirm your password.';
    } else if (password !== form.confirmPassword) {
      nextErrors.confirmPassword = 'Passwords do not match.';
    }

    if (!acceptedTerms) {
      nextErrors.terms = 'Please accept the terms to continue.';
    }

    setErrors(nextErrors);

    return Object.keys(nextErrors).length === 0;
  };

  const handleRegister = async () => {
    if (loading || !validateForm()) return;

    setLoading(true);

    try {
      const baseUrl = API_BASE_URL.replace(/\/+$/, '');
      const endpoint = REGISTER_ENDPOINT.startsWith('/')
        ? REGISTER_ENDPOINT
        : `/${REGISTER_ENDPOINT}`;

      const response = await fetch(`${baseUrl}${endpoint}`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          fullName: form.fullName.trim(),
          email: form.email.trim().toLowerCase(),
          phone: form.phone.trim() || undefined,
          password: form.password,
          acceptedTerms: true,
        }),
      });

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        const message =
          typeof result?.message === 'string'
            ? result.message
            : 'Registration could not be completed. Please try again.';

        throw new Error(message);
      }

      setSubmitted(true);
    } catch (error) {
      Alert.alert(
        'Registration unsuccessful',
        error instanceof Error
          ? error.message
          : 'Something went wrong. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  const goToLogin = () => {
    router.replace('/(auth)/login');
  };

  if (submitted) {
    return (
      <View style={styles.container}>
        <StatusBar style="light" />

        <View style={styles.topSection}>
          <View style={styles.brandMark}>
            <Text style={styles.brandInitial}>M</Text>
          </View>
          <Text style={styles.brandName}>MedOrbits</Text>
          <Text style={styles.brandSubtitle}>
            GLOBAL EDUCATION PLATFORM
          </Text>
        </View>

        <View style={styles.successContainer}>
          <View style={styles.successCard}>
            <View style={styles.successIcon}>
              <Text style={styles.successCheck}>✓</Text>
            </View>

            <Text style={styles.heading}>Registration received</Text>

            <Text style={styles.description}>
              Your registration request has been received. Follow any
              verification instructions sent to your registered email
              address.
            </Text>

            <TouchableOpacity
              style={styles.submitButton}
              onPress={goToLogin}
              accessibilityRole="button"
            >
              <Text style={styles.submitButtonText}>Continue to login</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar style="light" />

      <View style={styles.topSection}>
        <View style={styles.brandMark}>
          <Text style={styles.brandInitial}>M</Text>
        </View>

        <Text style={styles.brandName}>MedOrbits</Text>
        <Text style={styles.brandSubtitle}>
          GLOBAL EDUCATION PLATFORM
        </Text>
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
            <Text style={styles.heading}>Create your account</Text>

            <Text style={styles.description}>
              Join MedOrbits to explore educational opportunities,
              admissions guidance and career services.
            </Text>

            <Text style={styles.label}>Full name *</Text>
            <TextInput
              value={form.fullName}
              onChangeText={(value) => updateField('fullName', value)}
              placeholder="Enter your full name"
              placeholderTextColor={COLORS.muted}
              autoCapitalize="words"
              autoCorrect={false}
              editable={!loading}
              returnKeyType="next"
              accessibilityLabel="Full name"
              style={[
                styles.input,
                errors.fullName ? styles.inputError : null,
              ]}
            />
            {errors.fullName ? (
              <Text style={styles.errorText}>{errors.fullName}</Text>
            ) : null}

            <Text style={styles.label}>Email address *</Text>
            <TextInput
              value={form.email}
              onChangeText={(value) => updateField('email', value)}
              placeholder="Enter your email address"
              placeholderTextColor={COLORS.muted}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              textContentType="emailAddress"
              editable={!loading}
              returnKeyType="next"
              accessibilityLabel="Email address"
              style={[
                styles.input,
                errors.email ? styles.inputError : null,
              ]}
            />
            {errors.email ? (
              <Text style={styles.errorText}>{errors.email}</Text>
            ) : null}

            <Text style={styles.label}>Phone number</Text>
            <TextInput
              value={form.phone}
              onChangeText={(value) => updateField('phone', value)}
              placeholder="Enter your phone number (optional)"
              placeholderTextColor={COLORS.muted}
              keyboardType="phone-pad"
              autoComplete="tel"
              textContentType="telephoneNumber"
              editable={!loading}
              returnKeyType="next"
              accessibilityLabel="Phone number, optional"
              style={[
                styles.input,
                errors.phone ? styles.inputError : null,
              ]}
            />
            {errors.phone ? (
              <Text style={styles.errorText}>{errors.phone}</Text>
            ) : null}

            <Text style={styles.label}>Password *</Text>
            <View style={styles.passwordContainer}>
              <TextInput
                value={form.password}
                onChangeText={(value) => updateField('password', value)}
                placeholder="Create a password"
                placeholderTextColor={COLORS.muted}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="new-password"
                textContentType="newPassword"
                editable={!loading}
                returnKeyType="next"
                accessibilityLabel="Password"
                style={styles.passwordInput}
              />

              <TouchableOpacity
                onPress={() => setShowPassword((value) => !value)}
                accessibilityRole="button"
                accessibilityLabel={
                  showPassword ? 'Hide password' : 'Show password'
                }
                style={styles.visibilityButton}
              >
                <Text style={styles.visibilityText}>
                  {showPassword ? 'Hide' : 'Show'}
                </Text>
              </TouchableOpacity>
            </View>
            {errors.password ? (
              <Text style={styles.errorText}>{errors.password}</Text>
            ) : (
              <Text style={styles.helperText}>
                Minimum 8 characters, including uppercase, lowercase and a number.
              </Text>
            )}

            <Text style={styles.label}>Confirm password *</Text>
            <View style={styles.passwordContainer}>
              <TextInput
                value={form.confirmPassword}
                onChangeText={(value) =>
                  updateField('confirmPassword', value)
                }
                placeholder="Re-enter your password"
                placeholderTextColor={COLORS.muted}
                secureTextEntry={!showConfirmPassword}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="new-password"
                textContentType="newPassword"
                editable={!loading}
                returnKeyType="done"
                onSubmitEditing={handleRegister}
                accessibilityLabel="Confirm password"
                style={styles.passwordInput}
              />

              <TouchableOpacity
                onPress={() =>
                  setShowConfirmPassword((value) => !value)
                }
                accessibilityRole="button"
                accessibilityLabel={
                  showConfirmPassword
                    ? 'Hide confirmation password'
                    : 'Show confirmation password'
                }
                style={styles.visibilityButton}
              >
                <Text style={styles.visibilityText}>
                  {showConfirmPassword ? 'Hide' : 'Show'}
                </Text>
              </TouchableOpacity>
            </View>
            {errors.confirmPassword ? (
              <Text style={styles.errorText}>
                {errors.confirmPassword}
              </Text>
            ) : null}

            <TouchableOpacity
              style={styles.termsRow}
              onPress={() => setAcceptedTerms((value) => !value)}
              disabled={loading}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: acceptedTerms }}
              accessibilityLabel="Accept terms and privacy policy"
            >
              <View
                style={[
                  styles.checkbox,
                  acceptedTerms ? styles.checkboxSelected : null,
                ]}
              >
                {acceptedTerms ? (
                  <Text style={styles.checkboxTick}>✓</Text>
                ) : null}
              </View>

              <Text style={styles.termsText}>
                I agree to the{' '}
                <Text style={styles.termsHighlight}>Terms of Service</Text>
                {' '}and{' '}
                <Text style={styles.termsHighlight}>Privacy Policy</Text>.
              </Text>
            </TouchableOpacity>

            {errors.terms ? (
              <Text style={styles.errorText}>{errors.terms}</Text>
            ) : null}

            <TouchableOpacity
              style={[
                styles.submitButton,
                loading ? styles.buttonDisabled : null,
              ]}
              onPress={handleRegister}
              disabled={loading}
              accessibilityRole="button"
              accessibilityLabel="Create MedOrbits account"
            >
              {loading ? (
                <ActivityIndicator color={COLORS.forest} />
              ) : (
                <Text style={styles.submitButtonText}>
                  Create account
                </Text>
              )}
            </TouchableOpacity>

            <View style={styles.loginRow}>
              <Text style={styles.loginText}>
                Already have an account?
              </Text>
              <TouchableOpacity
                onPress={goToLogin}
                disabled={loading}
                accessibilityRole="button"
              >
                <Text style={styles.loginLink}> Sign in</Text>
              </TouchableOpacity>
            </View>
          </View>

          <Text style={styles.footer}>
            Secure registration · MedOrbits Global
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
    paddingTop: Platform.OS === 'ios' ? 55 : 38,
    paddingBottom: 22,
  },

  brandMark: {
    width: 48,
    height: 48,
    borderRadius: 15,
    backgroundColor: COLORS.gold,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },

  brandInitial: {
    color: COLORS.forest,
    fontSize: 27,
    fontWeight: '900',
  },

  brandName: {
    color: COLORS.cream,
    fontSize: 23,
    fontWeight: '800',
    letterSpacing: 0.5,
  },

  brandSubtitle: {
    color: COLORS.gold,
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 2,
    marginTop: 4,
  },

  keyboardArea: {
    flex: 1,
  },

  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 18,
    paddingBottom: 24,
  },

  card: {
    backgroundColor: COLORS.cream,
    borderRadius: 24,
    paddingHorizontal: 21,
    paddingVertical: 27,
    borderWidth: 1,
    borderColor: COLORS.gold,
  },

  heading: {
    color: COLORS.forest,
    fontSize: 25,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 10,
  },

  description: {
    color: COLORS.muted,
    fontSize: 13,
    lineHeight: 21,
    textAlign: 'center',
    marginBottom: 23,
  },

  label: {
    color: COLORS.forest,
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 8,
    marginTop: 15,
  },

  input: {
    minHeight: 51,
    borderWidth: 1,
    borderColor: COLORS.sand,
    borderRadius: 11,
    paddingHorizontal: 13,
    color: COLORS.forest,
    backgroundColor: COLORS.input,
    fontSize: 14,
  },

  inputError: {
    borderColor: COLORS.danger,
  },

  passwordContainer: {
    minHeight: 51,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.sand,
    borderRadius: 11,
    backgroundColor: COLORS.input,
  },

  passwordInput: {
    flex: 1,
    minHeight: 49,
    paddingHorizontal: 13,
    color: COLORS.forest,
    fontSize: 14,
  },

  visibilityButton: {
    paddingHorizontal: 13,
    paddingVertical: 12,
  },

  visibilityText: {
    color: COLORS.forestLight,
    fontSize: 12,
    fontWeight: '700',
  },

  helperText: {
    color: COLORS.muted,
    fontSize: 11,
    lineHeight: 17,
    marginTop: 7,
  },

  errorText: {
    color: COLORS.danger,
    fontSize: 11,
    lineHeight: 17,
    marginTop: 6,
  },

  termsRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: 23,
  },

  checkbox: {
    width: 21,
    height: 21,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: COLORS.forestLight,
    marginRight: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },

  checkboxSelected: {
    backgroundColor: COLORS.forest,
    borderColor: COLORS.forest,
  },

  checkboxTick: {
    color: COLORS.cream,
    fontSize: 14,
    fontWeight: '800',
  },

  termsText: {
    flex: 1,
    color: COLORS.muted,
    fontSize: 12,
    lineHeight: 19,
  },

  termsHighlight: {
    color: COLORS.forest,
    fontWeight: '800',
  },

  submitButton: {
    minHeight: 53,
    borderRadius: 12,
    backgroundColor: COLORS.gold,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 24,
  },

  buttonDisabled: {
    opacity: 0.65,
  },

  submitButtonText: {
    color: COLORS.forest,
    fontSize: 14,
    fontWeight: '800',
  },

  loginRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    flexWrap: 'wrap',
    marginTop: 21,
  },

  loginText: {
    color: COLORS.muted,
    fontSize: 12,
  },

  loginLink: {
    color: COLORS.forest,
    fontSize: 12,
    fontWeight: '800',
  },

  footer: {
    color: COLORS.gold,
    textAlign: 'center',
    fontSize: 11,
    marginTop: 20,
  },

  successContainer: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 22,
    paddingBottom: 30,
  },

  successCard: {
    backgroundColor: COLORS.cream,
    borderRadius: 24,
    padding: 25,
    borderWidth: 1,
    borderColor: COLORS.gold,
  },

  successIcon: {
    width: 65,
    height: 65,
    borderRadius: 22,
    backgroundColor: '#E5EEDF',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: 20,
  },

  successCheck: {
    color: COLORS.success,
    fontSize: 35,
    fontWeight: '800',
  },
});
