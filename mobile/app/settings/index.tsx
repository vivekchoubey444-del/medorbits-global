import React from 'react';
import {
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

const COLORS = {
  forest: '#162D25',
  forestLight: '#203B30',
  gold: '#D6B779',
  cream: '#F5EBD8',
  sand: '#E8DDC9',
  muted: '#857E70',
  sage: '#DDE6D9',
  peach: '#F0DFCF',
  lavender: '#E7E0ED',
  card: '#F9F2E6',
  border: '#E4D8C3',
};

type SettingItem = {
  id: string;
  icon: string;
  title: string;
  description: string;
  value?: string;
  route?: string;
};

type SettingSection = {
  title: string;
  items: SettingItem[];
};

const SECTIONS: SettingSection[] = [
  {
    title: 'ACCOUNT',
    items: [
      {
        id: 'profile',
        icon: '◎',
        title: 'My profile',
        description: 'Manage your personal information',
        value: 'Account',
      },
      {
        id: 'security',
        icon: '◇',
        title: 'Security',
        description: 'Manage your account security',
      },
    ],
  },
  {
    title: 'APP PREFERENCES',
    items: [
      {
        id: 'language',
        icon: '文',
        title: 'Language',
        description: 'Choose your preferred language',
        value: 'English',
      },
      {
        id: 'appearance',
        icon: '◐',
        title: 'Appearance',
        description: 'Personalize your app experience',
        value: 'System',
      },
      {
        id: 'notifications',
        icon: '♧',
        title: 'Notifications',
        description: 'Manage notification preferences',
      },
    ],
  },
  {
    title: 'SUPPORT & INFORMATION',
    items: [
      {
        id: 'help',
        icon: '?',
        title: 'Help centre',
        description: 'Find answers and platform guidance',
        route: '/help',
      },
      {
        id: 'support',
        icon: '✉',
        title: 'Contact support',
        description: 'Get assistance from our support team',
        route: '/support',
      },
      {
        id: 'privacy',
        icon: '◈',
        title: 'Privacy policy',
        description: 'Learn how your information is handled',
        route: '/legal/privacy',
      },
      {
        id: 'terms',
        icon: '▤',
        title: 'Terms and conditions',
        description: 'Review the platform terms',
        route: '/legal/terms',
      },
    ],
  },
];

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
      activeOpacity={0.75}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${item.title}. ${item.description}`}
      accessibilityHint={
        item.value
          ? `Current setting: ${item.value}`
          : `Open ${item.title}`
      }
    >
      <View style={styles.settingIcon}>
        <Text style={styles.settingIconText}>
          {item.icon}
        </Text>
      </View>

      <View style={styles.settingContent}>
        <Text style={styles.settingTitle}>
          {item.title}
        </Text>

        <Text style={styles.settingDescription}>
          {item.description}
        </Text>
      </View>

      {item.value ? (
        <Text style={styles.settingValue}>
          {item.value}
        </Text>
      ) : null}

      <Text style={styles.settingArrow}>›</Text>
    </TouchableOpacity>
  );
}

function SettingGroup({
  section,
  onItemPress,
}: {
  section: SettingSection;
  onItemPress: (item: SettingItem) => void;
}) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionLabel}>
        {section.title}
      </Text>

      <View style={styles.sectionCard}>
        {section.items.map((item, index) => (
          <React.Fragment key={item.id}>
            <SettingRow
              item={item}
              onPress={() => onItemPress(item)}
            />

            {index < section.items.length - 1 && (
              <View style={styles.rowDivider} />
            )}
          </React.Fragment>
        ))}
      </View>
    </View>
  );
}

export default function SettingsScreen() {
  const handleItemPress = (item: SettingItem) => {
    if (item.route) {
      router.push(item.route as never);
      return;
    }

    // Profile, security, language, appearance and
    // notification preferences require dedicated screens.
    // Do not navigate to routes that are not implemented.
  };

  return (
    <SafeAreaView
      style={styles.container}
      edges={['top', 'left', 'right']}
    >
      <StatusBar
        barStyle="light-content"
        backgroundColor={COLORS.forest}
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Header */}

        <View style={styles.header}>
          <View style={styles.headerTop}>
            <View>
              <Text style={styles.headerEyebrow}>
                PERSONALIZE YOUR EXPERIENCE
              </Text>

              <Text style={styles.headerTitle}>
                Settings
              </Text>
            </View>

            <View style={styles.headerIcon}>
              <Text style={styles.headerIconText}>⚙</Text>
            </View>
          </View>

          <Text style={styles.headerDescription}>
            Manage your account, preferences and MedOrbits
            application experience.
          </Text>
        </View>

        {/* Account summary */}

        <View style={styles.accountCard}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>M</Text>
          </View>

          <View style={styles.accountContent}>
            <Text style={styles.accountTitle}>
              Welcome to MedOrbits
            </Text>

            <Text style={styles.accountDescription}>
              Sign in to manage your account and preferences.
            </Text>
          </View>

          <TouchableOpacity
            style={styles.accountButton}
            onPress={() => router.push('/(auth)/login')}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel="Sign in to your account"
          >
            <Text style={styles.accountButtonText}>
              Sign in
            </Text>
          </TouchableOpacity>
        </View>

        {/* Settings groups */}

        <View style={styles.settingsContent}>
          {SECTIONS.map((section) => (
            <SettingGroup
              key={section.title}
              section={section}
              onItemPress={handleItemPress}
            />
          ))}
        </View>

        {/* Sign in action */}

        <View style={styles.signInCard}>
          <Text style={styles.signInTitle}>
            Get more from MedOrbits
          </Text>

          <Text style={styles.signInDescription}>
            Access applications, admission updates,
            student services and career support from
            your personal account.
          </Text>

          <TouchableOpacity
            style={styles.signInButton}
            onPress={() => router.push('/(auth)/login')}
            activeOpacity={0.85}
            accessibilityRole="button"
          >
            <Text style={styles.signInButtonText}>
              Sign in to continue
            </Text>

            <Text style={styles.signInButtonArrow}>
              →
            </Text>
          </TouchableOpacity>
        </View>

        {/* Footer */}

        <View style={styles.footer}>
          <View style={styles.footerBrand}>
            <View style={styles.footerMark}>
              <Text style={styles.footerMarkText}>M</Text>
            </View>

            <View>
              <Text style={styles.footerBrandName}>
                MedOrbits
              </Text>

              <Text style={styles.footerBrandGlobal}>
                GLOBAL
              </Text>
            </View>
          </View>

          <Text style={styles.footerDescription}>
            Medical Education · Admissions · Student Services · Careers
          </Text>

          <Text style={styles.version}>
            Version 3.2.2
          </Text>

          <Text style={styles.copyright}>
            © {new Date().getFullYear()} MedOrbits Global.
            {' '}All rights reserved.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.cream,
  },

  scrollContent: {
    flexGrow: 1,
    paddingBottom: 25,
  },

  header: {
    backgroundColor: COLORS.forest,
    paddingHorizontal: 22,
    paddingTop: 23,
    paddingBottom: 32,
    borderBottomLeftRadius: 25,
    borderBottomRightRadius: 25,
  },

  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  headerEyebrow: {
    color: COLORS.gold,
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1.4,
  },

  headerTitle: {
    color: COLORS.cream,
    fontSize: 29,
    fontWeight: '900',
    marginTop: 8,
  },

  headerIcon: {
    width: 45,
    height: 45,
    borderRadius: 14,
    backgroundColor: COLORS.forestLight,
    borderWidth: 1,
    borderColor: `${COLORS.gold}65`,
    alignItems: 'center',
    justifyContent: 'center',
  },

  headerIconText: {
    color: COLORS.gold,
    fontSize: 23,
  },

  headerDescription: {
    color: COLORS.sand,
    fontSize: 11,
    lineHeight: 19,
    marginTop: 14,
    maxWidth: 310,
  },

  accountCard: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 18,
    marginTop: 19,
    backgroundColor: COLORS.card,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },

  avatar: {
    width: 43,
    height: 43,
    borderRadius: 14,
    backgroundColor: COLORS.forest,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 11,
  },

  avatarText: {
    color: COLORS.gold,
    fontSize: 21,
    fontWeight: '900',
  },

  accountContent: {
    flex: 1,
  },

  accountTitle: {
    color: COLORS.forest,
    fontSize: 11,
    fontWeight: '900',
  },

  accountDescription: {
    color: COLORS.muted,
    fontSize: 9,
    lineHeight: 14,
    marginTop: 4,
  },

  accountButton: {
    backgroundColor: COLORS.forest,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 9,
    marginLeft: 7,
  },

  accountButtonText: {
    color: COLORS.gold,
    fontSize: 9,
    fontWeight: '900',
  },

  settingsContent: {
    paddingHorizontal: 18,
    paddingTop: 25,
  },

  section: {
    marginBottom: 22,
  },

  sectionLabel: {
    color: COLORS.warning,
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1.4,
    marginBottom: 10,
    marginLeft: 3,
  },

  sectionCard: {
    backgroundColor: COLORS.card,
    borderRadius: 15,
    paddingHorizontal: 13,
    borderWidth: 1,
    borderColor: COLORS.border,
  },

  settingRow: {
    minHeight: 67,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
  },

  settingIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: COLORS.sage,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 11,
  },

  settingIconText: {
    color: COLORS.forest,
    fontSize: 17,
    fontWeight: '900',
  },

  settingContent: {
    flex: 1,
  },

  settingTitle: {
    color: COLORS.forest,
    fontSize: 11,
    fontWeight: '900',
  },

  settingDescription: {
    color: COLORS.muted,
    fontSize: 9,
    lineHeight: 14,
    marginTop: 4,
  },

  settingValue: {
    color: COLORS.forestLight,
    fontSize: 9,
    fontWeight: '800',
    marginRight: 7,
  },

  settingArrow: {
    color: COLORS.muted,
    fontSize: 22,
    marginLeft: 4,
  },

  rowDivider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginLeft: 47,
  },

  signInCard: {
    marginHorizontal: 18,
    backgroundColor: COLORS.forest,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: COLORS.gold,
    padding: 19,
    marginTop: 2,
  },

  signInTitle: {
    color: COLORS.cream,
    fontSize: 16,
    fontWeight: '900',
  },

  signInDescription: {
    color: COLORS.sand,
    fontSize: 10,
    lineHeight: 18,
    marginTop: 8,
  },

  signInButton: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.gold,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginTop: 15,
  },

  signInButtonText: {
    color: COLORS.forest,
    fontSize: 10,
    fontWeight: '900',
  },

  signInButtonArrow: {
    color: COLORS.forest,
    fontSize: 15,
    fontWeight: '900',
    marginLeft: 10,
  },

  footer: {
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 27,
    paddingBottom: 10,
  },

  footerBrand: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  footerMark: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: COLORS.forest,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 9,
  },

  footerMarkText: {
    color: COLORS.gold,
    fontSize: 18,
    fontWeight: '900',
  },

  footerBrandName: {
    color: COLORS.forest,
    fontSize: 13,
    fontWeight: '900',
  },

  footerBrandGlobal: {
    color: COLORS.warning,
    fontSize: 7,
    fontWeight: '900',
    letterSpacing: 2,
    marginTop: 2,
  },

  footerDescription: {
    color: COLORS.muted,
    fontSize: 9,
    textAlign: 'center',
    lineHeight: 16,
    marginTop: 13,
  },

  version: {
    color: COLORS.forestLight,
    fontSize: 9,
    fontWeight: '800',
    marginTop: 11,
  },

  copyright: {
    color: COLORS.muted,
    fontSize: 8,
    textAlign: 'center',
    marginTop: 7,
  },
});
