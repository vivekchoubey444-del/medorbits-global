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
  input: '#FBF6ED',
};

const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_BASE_URL ?? 'https://medorbits.in/api';

const LOGIN_ENDPOINT =
  process.env.EXPO_PUBLIC_LOGIN_ENDPOINT ?? '/auth/login';

type LoginForm = {
  email: string;
  password: string;
};

type FormErrors = Partial<Record<keyof LoginForm, string>>;

export default function LoginScreen() {
  const [form, setForm] = useState<LoginForm>({
    email: '',
    password: '',
  });

  const [errors, setErrors] = useState<FormErrors>({});
  const [showPassword, setShowPassword] = useState(false);
  const [rememberEmail, setRememberEmail] = useState(false);
  const [loading, setLoading] = useState(false);

  const updateField = (field: keyof LoginForm, value: string) => {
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

    const email = form.email.trim().toLowerCase();

    if (!email) {
      nextErrors.email = 'Please enter your email address.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      nextErrors.email = 'Please enter a valid email address.';
    }

    if (!form.password) {
      nextErrors.password = 'Please enter your password.';
    }

    setErrors(nextErrors);

    return Object.keys(nextErrors).length === 0;
  };

  const handleLogin = async () => {
    if (loading || !validateForm()) return;

    setLoading(true);

    try {
      const baseUrl = API_BASE_URL.replace(/\/+$/, '');
      const endpoint = LOGIN_ENDPOINT.startsWith('/')
        ? LOGIN_ENDPOINT
        : `/${LOGIN_ENDPOINT}`;

      const response = await fetch(`${baseUrl}${endpoint}`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email: form.email.trim().toLowerCase(),
          password: form.password,
        }),
      });

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        const message =
          typeof result?.message === 'string'
            ? result.message
            : 'Invalid email or password. Please try again.';

        throw new Error(message);
      }

      /*
       * Expected backend response:
       *
       * {
       *   "success": true,
       *   "data": {
       *     "accessToken": "...",
       *     "refreshToken": "...",
       *     "user": {}
       *   }
       * }
       *
       * Adapt this mapping to the actual backend contract.
       */

      const data = result?.data ?? result;

      if (!data?.accessToken) {
        throw new Error(
          'The authentication service returned an invalid response.'
        );
      }

      /*
       * Do not store access or refresh tokens in AsyncStorage,
       * localStorage or ordinary application state.
       *
       * Integrate an approved native secure-storage service
       * before enabling production authentication.
       */

      if (rememberEmail) {
        // Implement an approved privacy-safe email preference
        // mechanism if persistent email retention is required.
      }

      Alert.alert(
        'Login successful',
        'Your account has been authenticated.'
      );

      router.replace('/(tabs)');
    } catch (error) {
      Alert.alert(
        'Login unsuccessful',
        error instanceof Error
          ? error.message
          : 'Unable to sign in. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  const goToRegister = () => {
    router.push('/(auth)/register');
  };

  const goToForgotPassword = () => {
    router.push('/(auth)/forgot-password');
  };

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
            <Text style={styles.heading}>Welcome back</Text>

            <Text style={styles.description}>
              Sign in to continue exploring admissions, education
              opportunities and career services.
            </Text>

            <Text style={styles.label}>Email address</Text>

            <TextInput
              value={form.email}
              onChangeText={(value) => updateField('email', value)}
              placeholder="Enter your registered email"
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

            <View style={styles.passwordLabelRow}>
              <Text style={styles.label}>Password</Text>

              <TouchableOpacity
                onPress={goToForgotPassword}
                disabled={loading}
                accessibilityRole="button"
              >
                <Text style={styles.forgotText}>Forgot password?</Text>
              </TouchableOpacity>
            </View>

            <View
              style={[
                styles.passwordContainer,
                errors.password ? styles.inputError : null,
              ]}
            >
              <TextInput
                value={form.password}
                onChangeText={(value) =>
                  updateField('password', value)
                }
                placeholder="Enter your password"
                placeholderTextColor={COLORS.muted}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="current-password"
                textContentType="password"
                editable={!loading}
                returnKeyType="done"
                onSubmitEditing={handleLogin}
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
            ) : null}

            <TouchableOpacity
              style={styles.rememberRow}
              onPress={() => setRememberEmail((value) => !value)}
              disabled={loading}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: rememberEmail }}
              accessibilityLabel="Remember my email address"
            >
              <View
                style={[
                  styles.checkbox,
                  rememberEmail ? styles.checkboxSelected : null,
                ]}
              >
                {rememberEmail ? (
                  <Text style={styles.checkboxTick}>✓</Text>
                ) : null}
              </View>

              <Text style={styles.rememberText}>
                Remember my email
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.submitButton,
                loading ? styles.buttonDisabled : null,
              ]}
              onPress={handleLogin}
              disabled={loading}
              accessibilityRole="button"
              accessibilityLabel="Sign in to MedOrbits"
            >
              {loading ? (
                <ActivityIndicator color={COLORS.forest} />
              ) : (
                <Text style={styles.submitButtonText}>Sign in</Text>
              )}
            </TouchableOpacity>

            <View style={styles.dividerRow}>
              <View style={styles.divider} />
              <Text style={styles.dividerText}>NEW TO MEDORBITS?</Text>
              <View style={styles.divider} />
            </View>

            <TouchableOpacity
              style={styles.registerButton}
              onPress={goToRegister}
              disabled={loading}
              accessibilityRole="button"
            >
              <Text style={styles.registerButtonText}>
                Create an account
              </Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.footer}>
            Secure access · MedOrbits Global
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

  heading: {
    color: COLORS.forest,
    fontSize: 27,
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
    minHeight: 53,
    borderWidth: 1,
    borderColor: COLORS.sand,
    borderRadius: 12,
    paddingHorizontal: 14,
    color: COLORS.forest,
    backgroundColor: COLORS.input,
    fontSize: 14,
  },

  inputError: {
    borderColor: COLORS.danger,
  },

  passwordLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 22,
    marginBottom: 9,
  },

  forgotText: {
    color: COLORS.forestLight,
    fontSize: 11,
    fontWeight: '800',
  },

  passwordContainer: {
    minHeight: 53,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.sand,
    borderRadius: 12,
    backgroundColor: COLORS.input,
  },

  passwordInput: {
    flex: 1,
    minHeight: 51,
    paddingHorizontal: 14,
    color: COLORS.forest,
    fontSize: 14,
  },

  visibilityButton: {
    paddingHorizontal: 14,
    paddingVertical: 13,
  },

  visibilityText: {
    color: COLORS.forestLight,
    fontSize: 12,
    fontWeight: '700',
  },

  errorText: {
    color: COLORS.danger,
    fontSize: 11,
    marginTop: 6,
  },

  rememberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 21,
  },

  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: COLORS.forestLight,
    marginRight: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },

  checkboxSelected: {
    backgroundColor: COLORS.forest,
    borderColor: COLORS.forest,
  },

  checkboxTick: {
    color: COLORS.cream,
    fontSize: 13,
    fontWeight: '800',
  },

  rememberText: {
    color: COLORS.muted,
    fontSize: 12,
  },

  submitButton: {
    minHeight: 54,
    borderRadius: 13,
    backgroundColor: COLORS.gold,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 25,
  },

  buttonDisabled: {
    opacity: 0.65,
  },

  submitButtonText: {
    color: COLORS.forest,
    fontSize: 14,
    fontWeight: '800',
  },

  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 27,
    marginBottom: 20,
  },

  divider: {
    flex: 1,
    height: 1,
    backgroundColor: COLORS.sand,
  },

  dividerText: {
    color: COLORS.muted,
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1.2,
    marginHorizontal: 12,
  },

  registerButton: {
    minHeight: 51,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: COLORS.forest,
    alignItems: 'center',
    justifyContent: 'center',
  },

  registerButtonText: {
    color: COLORS.forest,
    fontSize: 13,
    fontWeight: '800',
  },

  footer: {
    color: COLORS.gold,
    textAlign: 'center',
    fontSize: 11,
    marginTop: 24,
    marginBottom: 10,
  },
});
