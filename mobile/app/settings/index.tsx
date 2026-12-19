import React, { useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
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
  card: '#F9F2E6',
  danger: '#A63D40',
  success: '#397653',
};

type Preference = {
  notifications: boolean;
  admissionUpdates: boolean;
  careerUpdates: boolean;
  emailUpdates: boolean;
  biometricLogin: boolean;
};

type SettingItem = {
  title: string;
  subtitle: string;
  route?: string;
  icon: string;
};

const ACCOUNT_ITEMS: SettingItem[] = [
  {
    title: 'Personal information',
    subtitle: 'Manage your profile details',
    route: '/profile',
    icon: '◉',
  },
  {
    title: 'Account security',
    subtitle: 'Password and account protection',
    route: '/settings/security',
    icon: '◆',
  },
];

const SUPPORT_ITEMS: SettingItem[] = [
  {
    title: 'Help centre',
    subtitle: 'Find answers to common questions',
    route: '/help',
    icon: '?',
  },
  {
    title: 'Contact support',
    subtitle: 'Get assistance from MedOrbits',
    route: '/support',
    icon: '✉',
  },
  {
    title: 'Privacy policy',
    subtitle: 'How we handle your information',
    route: '/legal/privacy',
    icon: '◈',
  },
  {
    title: 'Terms of service',
    subtitle: 'Review the platform terms',
    route: '/legal/terms',
    icon: '§',
  },
];

function SectionTitle({ children }: { children: string }) {
  return <Text style={styles.sectionTitle}>{children}</Text>;
}

function SettingRow({
  item,
  onPress,
}: {
  item: SettingItem;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      style={styles.settingRow}
      onPress={onPress}
      activeOpacity={0.75}
      accessibilityRole="button"
      accessibilityLabel={`${item.title}. ${item.subtitle}`}
    >
      <View style={styles.itemIcon}>
        <Text style={styles.itemIconText}>{item.icon}</Text>
      </View>

      <View style={styles.settingTextContainer}>
        <Text style={styles.settingTitle}>{item.title}</Text>
        <Text style={styles.settingSubtitle}>{item.subtitle}</Text>
      </View>

      <Text style={styles.chevron}>›</Text>
    </TouchableOpacity>
  );
}

function PreferenceRow({
  title,
  subtitle,
  value,
  onChange,
}: {
  title: string;
  subtitle: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <View style={styles.preferenceRow}>
      <View style={styles.preferenceTextContainer}>
        <Text style={styles.settingTitle}>{title}</Text>
        <Text style={styles.settingSubtitle}>{subtitle}</Text>
      </View>

      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{
          false: COLORS.sand,
          true: COLORS.forestLight,
        }}
        thumbColor={value ? COLORS.gold : COLORS.cream}
        accessibilityLabel={title}
      />
    </View>
  );
}

export default function SettingsScreen() {
  const [preferences, setPreferences] = useState<Preference>({
    notifications: true,
    admissionUpdates: true,
    careerUpdates: false,
    emailUpdates: true,
    biometricLogin: false,
  });

  const [language, setLanguage] = useState('English');
  const [appearance, setAppearance] = useState('System default');

  const updatePreference = (
    key: keyof Preference,
    value: boolean
  ) => {
    setPreferences((previous) => ({
      ...previous,
      [key]: value,
    }));
  };

  const navigateTo = (route?: string) => {
    if (!route) return;

    router.push(route as never);
  };

  const selectLanguage = () => {
    Alert.alert(
      'Select language',
      'Choose your preferred application language.',
      [
        {
          text: 'English',
          onPress: () => setLanguage('English'),
        },
        {
          text: 'हिन्दी',
          onPress: () => setLanguage('हिन्दी'),
        },
        {
          text: 'বাংলা',
          onPress: () => setLanguage('বাংলা'),
        },
        {
          text: 'অসমীয়া',
          onPress: () => setLanguage('অসমীয়া'),
        },
        {
          text: 'Cancel',
          style: 'cancel',
        },
      ]
    );
  };

  const selectAppearance = () => {
    Alert.alert(
      'Appearance',
      'Choose your preferred appearance.',
      [
        {
          text: 'System default',
          onPress: () => setAppearance('System default'),
        },
        {
          text: 'Light',
          onPress: () => setAppearance('Light'),
        },
        {
          text: 'Dark',
          onPress: () => setAppearance('Dark'),
        },
        {
          text: 'Cancel',
          style: 'cancel',
        },
      ]
    );
  };

  const confirmLogout = () => {
    Alert.alert(
      'Sign out',
      'Are you sure you want to sign out of your MedOrbits account?',
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Sign out',
          style: 'destructive',
          onPress: () => {
            /*
             * Integrate the authentication service here.
             *
             * Required:
             * 1. Revoke or invalidate the session on the backend.
             * 2. Remove credentials from native secure storage.
             * 3. Clear account-specific application state.
             * 4. Reset authenticated navigation.
             */
            router.replace('/(auth)/login');
          },
        },
      ]
    );
  };

  return (
    <View style={styles.container}>
      <StatusBar style="light" />

      <View style={styles.header}>
        <View style={styles.headerTop}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <Text style={styles.backIcon}>‹</Text>
          </TouchableOpacity>

          <Text style={styles.headerTitle}>Settings</Text>

          <View style={styles.headerSpacer} />
        </View>

        <Text style={styles.headerSubtitle}>
          Manage your account and preferences
        </Text>
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Account summary */}

        <View style={styles.profileCard}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>M</Text>
          </View>

          <View style={styles.profileInfo}>
            <Text style={styles.profileName}>MedOrbits Member</Text>
            <Text style={styles.profileDescription}>
              Manage your MedOrbits account
            </Text>
            <Text style={styles.accountBadge}>MEMBER ACCOUNT</Text>
          </View>

          <TouchableOpacity
            onPress={() => navigateTo('/profile')}
            accessibilityRole="button"
            accessibilityLabel="Edit profile"
          >
            <Text style={styles.editText}>Edit ›</Text>
          </TouchableOpacity>
        </View>

        {/* Account */}

        <SectionTitle>ACCOUNT</SectionTitle>

        <View style={styles.sectionCard}>
          {ACCOUNT_ITEMS.map((item) => (
            <SettingRow
              key={item.title}
              item={item}
              onPress={() => navigateTo(item.route)}
            />
          ))}
        </View>

        {/* Notifications */}

        <SectionTitle>NOTIFICATIONS</SectionTitle>

        <View style={styles.sectionCard}>
          <PreferenceRow
            title="Push notifications"
            subtitle="Receive notifications on your device"
            value={preferences.notifications}
            onChange={(value) =>
              updatePreference('notifications', value)
            }
          />

          <View style={styles.innerDivider} />

          <PreferenceRow
            title="Admission updates"
            subtitle="Admission and application announcements"
            value={preferences.admissionUpdates}
            onChange={(value) =>
              updatePreference('admissionUpdates', value)
            }
          />

          <View style={styles.innerDivider} />

          <PreferenceRow
            title="Career updates"
            subtitle="Internships and recruitment opportunities"
            value={preferences.careerUpdates}
            onChange={(value) =>
              updatePreference('careerUpdates', value)
            }
          />

          <View style={styles.innerDivider} />

          <PreferenceRow
            title="Email updates"
            subtitle="Receive approved updates by email"
            value={preferences.emailUpdates}
            onChange={(value) =>
              updatePreference('emailUpdates', value)
            }
          />
        </View>

        {/* Preferences */}

        <SectionTitle>PREFERENCES</SectionTitle>

        <View style={styles.sectionCard}>
          <TouchableOpacity
            style={styles.settingRow}
            onPress={selectLanguage}
            accessibilityRole="button"
          >
            <View style={styles.itemIcon}>
              <Text style={styles.itemIconText}>文</Text>
            </View>

            <View style={styles.settingTextContainer}>
              <Text style={styles.settingTitle}>Language</Text>
              <Text style={styles.settingSubtitle}>
                {language}
              </Text>
            </View>

            <Text style={styles.chevron}>›</Text>
          </TouchableOpacity>

          <View style={styles.innerDivider} />

          <TouchableOpacity
            style={styles.settingRow}
            onPress={selectAppearance}
            accessibilityRole="button"
          >
            <View style={styles.itemIcon}>
              <Text style={styles.itemIconText}>◐</Text>
            </View>

            <View style={styles.settingTextContainer}>
              <Text style={styles.settingTitle}>Appearance</Text>
              <Text style={styles.settingSubtitle}>
                {appearance}
              </Text>
            </View>

            <Text style={styles.chevron}>›</Text>
          </TouchableOpacity>
        </View>

        {/* Security */}

        <SectionTitle>SECURITY</SectionTitle>

        <View style={styles.sectionCard}>
          <PreferenceRow
            title="Biometric login"
            subtitle="Use device biometrics when supported"
            value={preferences.biometricLogin}
            onChange={(value) => {
              updatePreference('biometricLogin', value);

              if (value) {
                Alert.alert(
                  'Biometric setup required',
                  'Biometric authentication must be configured with the device secure-storage and authentication services.'
                );
              }
            }}
          />

          <View style={styles.innerDivider} />

          <SettingRow
            item={{
              title: 'Password and security',
              subtitle: 'Manage password and security options',
              route: '/settings/security',
              icon: '◆',
            }}
            onPress={() => navigateTo('/settings/security')}
          />
        </View>

        {/* Support */}

        <SectionTitle>SUPPORT & INFORMATION</SectionTitle>

        <View style={styles.sectionCard}>
          {SUPPORT_ITEMS.map((item) => (
            <SettingRow
              key={item.title}
              item={item}
              onPress={() => navigateTo(item.route)}
            />
          ))}
        </View>

        {/* Logout */}

        <TouchableOpacity
          style={styles.logoutButton}
          onPress={confirmLogout}
          accessibilityRole="button"
        >
          <Text style={styles.logoutText}>Sign out</Text>
        </TouchableOpacity>

        <View style={styles.footer}>
          <Text style={styles.footerBrand}>MedOrbits Global</Text>
          <Text style={styles.footerVersion}>Version 3.2.2</Text>
          <Text style={styles.footerCopyright}>
            Education · Admissions · Careers
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.cream,
  },

  header: {
    backgroundColor: COLORS.forest,
    paddingTop: 55,
    paddingHorizontal: 21,
    paddingBottom: 25,
    borderBottomLeftRadius: 23,
    borderBottomRightRadius: 23,
  },

  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  backButton: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: COLORS.forestLight,
    alignItems: 'center',
    justifyContent: 'center',
  },

  backIcon: {
    color: COLORS.gold,
    fontSize: 32,
    lineHeight: 35,
  },

  headerTitle: {
    color: COLORS.cream,
    fontSize: 23,
    fontWeight: '800',
  },

  headerSpacer: {
    width: 38,
  },

  headerSubtitle: {
    color: COLORS.gold,
    fontSize: 12,
    marginTop: 12,
    marginLeft: 3,
  },

  scrollView: {
    flex: 1,
  },

  content: {
    paddingHorizontal: 18,
    paddingTop: 20,
    paddingBottom: 35,
  },

  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.forest,
    borderRadius: 17,
    padding: 17,
    marginBottom: 27,
    borderWidth: 1,
    borderColor: COLORS.gold,
  },

  avatar: {
    width: 49,
    height: 49,
    borderRadius: 16,
    backgroundColor: COLORS.gold,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 13,
  },

  avatarText: {
    color: COLORS.forest,
    fontSize: 24,
    fontWeight: '900',
  },

  profileInfo: {
    flex: 1,
  },

  profileName: {
    color: COLORS.cream,
    fontSize: 15,
    fontWeight: '800',
  },

  profileDescription: {
    color: COLORS.sand,
    fontSize: 11,
    marginTop: 4,
  },

  accountBadge: {
    color: COLORS.gold,
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 1,
    marginTop: 7,
  },

  editText: {
    color: COLORS.gold,
    fontSize: 12,
    fontWeight: '800',
  },

  sectionTitle: {
    color: COLORS.forestLight,
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1.4,
    marginBottom: 10,
    marginLeft: 4,
    marginTop: 3,
  },

  sectionCard: {
    backgroundColor: COLORS.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.sand,
    paddingHorizontal: 14,
    marginBottom: 23,
  },

  settingRow: {
    minHeight: 73,
    flexDirection: 'row',
    alignItems: 'center',
  },

  itemIcon: {
    width: 37,
    height: 37,
    borderRadius: 11,
    backgroundColor: COLORS.sand,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },

  itemIconText: {
    color: COLORS.forest,
    fontSize: 17,
    fontWeight: '800',
  },

  settingTextContainer: {
    flex: 1,
    paddingVertical: 8,
  },

  settingTitle: {
    color: COLORS.forest,
    fontSize: 13,
    fontWeight: '800',
  },

  settingSubtitle: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 5,
    lineHeight: 16,
  },

  chevron: {
    color: COLORS.forestLight,
    fontSize: 25,
    paddingLeft: 10,
  },

  preferenceRow: {
    minHeight: 70,
    flexDirection: 'row',
    alignItems: 'center',
  },

  preferenceTextContainer: {
    flex: 1,
    paddingRight: 10,
  },

  innerDivider: {
    height: 1,
    backgroundColor: COLORS.sand,
  },

  logoutButton: {
    minHeight: 52,
    borderWidth: 1,
    borderColor: COLORS.danger,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 3,
  },

  logoutText: {
    color: COLORS.danger,
    fontSize: 14,
    fontWeight: '800',
  },

  footer: {
    alignItems: 'center',
    marginTop: 27,
  },

  footerBrand: {
    color: COLORS.forest,
    fontSize: 14,
    fontWeight: '900',
  },

  footerVersion: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 5,
  },

  footerCopyright: {
    color: COLORS.muted,
    fontSize: 10,
    marginTop: 5,
  },
});
