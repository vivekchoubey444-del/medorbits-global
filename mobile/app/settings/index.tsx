import { useState } from "react";
import { useRouter } from "expo-router";
import {
  Alert,
  Pressable,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";

const COLORS = {
  background: "#F7F1EF",
  surface: "#FFF9F6",
  surfaceAlt: "#F0E5E1",
  primary: "#762E42",
  primaryDark: "#5E2335",
  text: "#35252A",
  muted: "#88777B",
  border: "#E9DAD7",
  success: "#477A60",
  danger: "#A34D4D",
};

type SettingRowProps = {
  title: string;
  description?: string;
  icon: string;
  onPress?: () => void;
  right?: React.ReactNode;
  destructive?: boolean;
};

function SettingRow({
  title,
  description,
  icon,
  onPress,
  right,
  destructive = false,
}: SettingRowProps) {
  return (
    <Pressable
      accessibilityRole={onPress ? "button" : undefined}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [
        styles.settingRow,
        pressed && onPress && styles.pressed,
      ]}
    >
      <View style={styles.rowIcon}>
        <Text style={styles.rowIconText}>{icon}</Text>
      </View>

      <View style={styles.rowContent}>
        <Text
          style={[
            styles.rowTitle,
            destructive && styles.destructiveText,
          ]}
        >
          {title}
        </Text>

        {description ? (
          <Text style={styles.rowDescription}>{description}</Text>
        ) : null}
      </View>

      {right ?? (
        <Text style={styles.chevron}>›</Text>
      )}
    </Pressable>
  );
}

type SectionProps = {
  title: string;
  children: React.ReactNode;
};

function SettingSection({ title, children }: SectionProps) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <View style={styles.sectionCard}>{children}</View>
    </View>
  );
}

export default function SettingsScreen() {
  const router = useRouter();

  const [pushNotifications, setPushNotifications] = useState(true);
  const [emailNotifications, setEmailNotifications] = useState(true);
  const [admissionUpdates, setAdmissionUpdates] = useState(true);
  const [careerUpdates, setCareerUpdates] = useState(false);
  const [biometricLogin, setBiometricLogin] = useState(false);

  const [appearance, setAppearance] = useState<"system" | "light" | "dark">(
    "system",
  );

  const showPending = (feature: string) => {
    Alert.alert(
      "Coming soon",
      `${feature} will be available when this feature is connected.`,
    );
  };

  const changeAppearance = () => {
    Alert.alert("Appearance", "Choose your preferred appearance.", [
      {
        text: "System default",
        onPress: () => setAppearance("system"),
      },
      {
        text: "Light",
        onPress: () => setAppearance("light"),
      },
      {
        text: "Dark",
        onPress: () => setAppearance("dark"),
      },
      {
        text: "Cancel",
        style: "cancel",
      },
    ]);
  };

  const appearanceLabel = {
    system: "System default",
    light: "Light",
    dark: "Dark",
  }[appearance];

  const confirmClearData = () => {
    Alert.alert(
      "Clear local data",
      "This starter screen does not yet manage stored account data. No data will be deleted.",
      [{ text: "OK" }],
    );
  };

  const confirmSignOut = () => {
    Alert.alert(
      "Sign out",
      "Authentication and session management are not connected yet.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Continue",
          onPress: () => router.replace("/(auth)/login"),
        },
      ],
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar
        barStyle="dark-content"
        backgroundColor={COLORS.background}
      />

      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go back"
          onPress={() => router.canGoBack() ? router.back() : router.replace("/(tabs)")}
          style={styles.backButton}
        >
          <Text style={styles.backArrow}>‹</Text>
        </Pressable>

        <View style={styles.headerText}>
          <Text style={styles.headerTitle}>Settings</Text>
          <Text style={styles.headerSubtitle}>
            Manage your app preferences
          </Text>
        </View>

        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Profile shortcut */}
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push("/(tabs)/profile")}
          style={({ pressed }) => [
            styles.profileCard,
            pressed && styles.pressed,
          ]}
        >
          <View style={styles.profileAvatar}>
            <Text style={styles.profileAvatarText}>M</Text>
          </View>

          <View style={styles.profileInfo}>
            <Text style={styles.profileTitle}>Your MedOrbits account</Text>
            <Text style={styles.profileDescription}>
              Manage your profile and account details
            </Text>
          </View>

          <Text style={styles.chevron}>›</Text>
        </Pressable>

        {/* Notifications */}
        <SettingSection title="NOTIFICATIONS">
          <SettingRow
            title="Push notifications"
            description="Receive updates on your device"
            icon="◉"
            right={
              <Switch
                value={pushNotifications}
                onValueChange={setPushNotifications}
                trackColor={{
                  false: "#D9CACA",
                  true: "#C28A9A",
                }}
                thumbColor={pushNotifications ? COLORS.primary : "#F7F1EF"}
              />
            }
          />

          <View style={styles.rowDivider} />

          <SettingRow
            title="Email notifications"
            description="Receive important updates by email"
            icon="✉"
            right={
              <Switch
                value={emailNotifications}
                onValueChange={setEmailNotifications}
                trackColor={{
                  false: "#D9CACA",
                  true: "#C28A9A",
                }}
                thumbColor={emailNotifications ? COLORS.primary : "#F7F1EF"}
              />
            }
          />

          <View style={styles.rowDivider} />

          <SettingRow
            title="Admission updates"
            description="Counselling, deadlines and admission news"
            icon="▤"
            right={
              <Switch
                value={admissionUpdates}
                onValueChange={setAdmissionUpdates}
                trackColor={{
                  false: "#D9CACA",
                  true: "#C28A9A",
                }}
                thumbColor={admissionUpdates ? COLORS.primary : "#F7F1EF"}
              />
            }
          />

          <View style={styles.rowDivider} />

          <SettingRow
            title="Career updates"
            description="Career opportunities and job updates"
            icon="▣"
            right={
              <Switch
                value={careerUpdates}
                onValueChange={setCareerUpdates}
                trackColor={{
                  false: "#D9CACA",
                  true: "#C28A9A",
                }}
                thumbColor={careerUpdates ? COLORS.primary : "#F7F1EF"}
              />
            }
          />
        </SettingSection>

        {/* Appearance */}
        <SettingSection title="APPEARANCE">
          <SettingRow
            title="App appearance"
            description="Choose how MedOrbits looks"
            icon="◐"
            onPress={changeAppearance}
            right={
              <View style={styles.valueContainer}>
                <Text style={styles.valueText}>{appearanceLabel}</Text>
                <Text style={styles.chevron}>›</Text>
              </View>
            }
          />

          <View style={styles.rowDivider} />

          <SettingRow
            title="Language"
            description="Choose your preferred app language"
            icon="文"
            onPress={() => showPending("Language selection")}
          />
        </SettingSection>

        {/* Security */}
        <SettingSection title="SECURITY & PRIVACY">
          <SettingRow
            title="Biometric login"
            description="Use fingerprint or face authentication"
            icon="⌑"
            right={
              <Switch
                value={biometricLogin}
                onValueChange={(value) => {
                  if (value) {
                    showPending("Biometric authentication");
                    return;
                  }
                  setBiometricLogin(false);
                }}
                trackColor={{
                  false: "#D9CACA",
                  true: "#C28A9A",
                }}
                thumbColor={biometricLogin ? COLORS.primary : "#F7F1EF"}
              />
            }
          />

          <View style={styles.rowDivider} />

          <SettingRow
            title="Privacy policy"
            description="How your information is handled"
            icon="▧"
            onPress={() => showPending("Privacy policy")}
          />

          <View style={styles.rowDivider} />

          <SettingRow
            title="Terms and conditions"
            description="Read the terms governing app usage"
            icon="▤"
            onPress={() => showPending("Terms and conditions")}
          />

          <View style={styles.rowDivider} />

          <SettingRow
            title="Clear local data"
            description="Manage locally stored application data"
            icon="⌫"
            onPress={confirmClearData}
          />
        </SettingSection>

        {/* Support */}
        <SettingSection title="HELP & SUPPORT">
          <SettingRow
            title="Help centre"
            description="Find answers to common questions"
            icon="?"
            onPress={() => showPending("Help centre")}
          />

          <View style={styles.rowDivider} />

          <SettingRow
            title="Contact support"
            description="Get assistance from the MedOrbits team"
            icon="✆"
            onPress={() => showPending("Contact support")}
          />

          <View style={styles.rowDivider} />

          <SettingRow
            title="Report a problem"
            description="Tell us about an issue with the app"
            icon="⚑"
            onPress={() => showPending("Problem reporting")}
          />
        </SettingSection>

        {/* About */}
        <SettingSection title="ABOUT">
          <SettingRow
            title="App version"
            description="MedOrbits mobile application"
            icon="ⓘ"
            right={
              <Text style={styles.versionText}>0.1.0</Text>
            }
          />

          <View style={styles.rowDivider} />

          <SettingRow
            title="About MedOrbits"
            description="Education, admissions and career guidance"
            icon="M"
            onPress={() => showPending("About MedOrbits")}
          />
        </SettingSection>

        {/* Sign out */}
        <Pressable
          accessibilityRole="button"
          onPress={confirmSignOut}
          style={({ pressed }) => [
            styles.signOutButton,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.signOutText}>Sign out</Text>
        </Pressable>

        <View style={styles.footer}>
          <Text style={styles.footerBrand}>MEDORBITS</Text>
          <Text style={styles.footerText}>
            Learn. Explore. Advance.
          </Text>
          <Text style={styles.copyright}>
            © {new Date().getFullYear()} MedOrbits. All rights reserved.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingTop: 13,
    paddingBottom: 15,
  },
  backButton: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: "center",
    justifyContent: "center",
  },
  backArrow: {
    color: COLORS.primary,
    fontSize: 29,
    lineHeight: 32,
    marginTop: -3,
  },
  headerText: {
    flex: 1,
    marginLeft: 13,
  },
  headerTitle: {
    color: COLORS.text,
    fontSize: 21,
    fontWeight: "900",
  },
  headerSubtitle: {
    color: COLORS.muted,
    fontSize: 10,
    marginTop: 3,
  },
  headerSpacer: {
    width: 42,
  },
  scrollView: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 18,
    paddingTop: 5,
    paddingBottom: 35,
  },
  profileCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.primary,
    padding: 17,
    borderRadius: 19,
    marginBottom: 24,
  },
  profileAvatar: {
    width: 46,
    height: 46,
    borderRadius: 15,
    backgroundColor: "#94596A",
    borderWidth: 1,
    borderColor: "#B98795",
    alignItems: "center",
    justifyContent: "center",
  },
  profileAvatarText: {
    color: "#FFFFFF",
    fontSize: 21,
    fontWeight: "900",
  },
  profileInfo: {
    flex: 1,
    marginLeft: 12,
  },
  profileTitle: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "900",
  },
  profileDescription: {
    color: "#E9D6DA",
    fontSize: 9,
    marginTop: 5,
    lineHeight: 14,
  },
  section: {
    marginBottom: 22,
  },
  sectionTitle: {
    color: "#987B82",
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 1.3,
    marginBottom: 10,
    marginLeft: 4,
  },
  sectionCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 13,
    overflow: "hidden",
  },
  settingRow: {
    minHeight: 68,
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 11,
  },
  rowIcon: {
    width: 35,
    height: 35,
    borderRadius: 11,
    backgroundColor: COLORS.surfaceAlt,
    alignItems: "center",
    justifyContent: "center",
  },
  rowIconText: {
    color: COLORS.primary,
    fontSize: 16,
    fontWeight: "800",
  },
  rowContent: {
    flex: 1,
    marginLeft: 11,
    marginRight: 8,
  },
  rowTitle: {
    color: COLORS.text,
    fontSize: 11,
    fontWeight: "800",
  },
  rowDescription: {
    color: COLORS.muted,
    fontSize: 9,
    lineHeight: 14,
    marginTop: 4,
  },
  chevron: {
    color: "#A78D93",
    fontSize: 22,
    fontWeight: "400",
    marginHorizontal: 3,
  },
  rowDivider: {
    height: 1,
    backgroundColor: "#F0E6E3",
    marginLeft: 46,
  },
  valueContainer: {
    flexDirection: "row",
    alignItems: "center",
  },
  valueText: {
    color: COLORS.muted,
    fontSize: 9,
    fontWeight: "700",
  },
  versionText: {
    color: COLORS.muted,
    fontSize: 10,
    fontWeight: "800",
  },
  destructiveText: {
    color: COLORS.danger,
  },
  signOutButton: {
    minHeight: 49,
    borderWidth: 1,
    borderColor: "#E6C9C9",
    backgroundColor: "#F9ECEB",
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  signOutText: {
    color: COLORS.danger,
    fontSize: 12,
    fontWeight: "900",
  },
  footer: {
    alignItems: "center",
    marginTop: 27,
    gap: 5,
  },
  footerBrand: {
    color: COLORS.primary,
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 2,
  },
  footerText: {
    color: COLORS.muted,
    fontSize: 10,
  },
  copyright: {
    color: "#A9999C",
    fontSize: 9,
    marginTop: 5,
    textAlign: "center",
  },
  pressed: {
    opacity: 0.78,
  },
});
