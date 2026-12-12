import { useRouter } from "expo-router";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

type ProfileAction = {
  id: string;
  title: string;
  description: string;
  icon: string;
  route?: string;
};

const ACCOUNT_ACTIONS: ProfileAction[] = [
  {
    id: "applications",
    title: "My Applications",
    description: "Review your submitted admission applications.",
    icon: "▤",
  },
  {
    id: "saved",
    title: "Saved Colleges",
    description: "Access your shortlisted institutions.",
    icon: "♡",
  },
  {
    id: "documents",
    title: "My Documents",
    description: "Manage documents associated with your account.",
    icon: "▧",
  },
];

const PREFERENCE_ACTIONS: ProfileAction[] = [
  {
    id: "settings",
    title: "App Settings",
    description: "Manage application preferences.",
    icon: "⚙",
    route: "/settings",
  },
  {
    id: "notifications",
    title: "Notifications",
    description: "Manage admission and account notifications.",
    icon: "♧",
  },
  {
    id: "support",
    title: "Help & Support",
    description: "Find assistance with MedOrbits services.",
    icon: "?",
  },
];

export default function ProfileScreen() {
  const router = useRouter();

  const navigateTo = (route: string) => {
    router.push(route as never);
  };

  const handleUnavailableAction = (title: string) => {
    // Connect this action to its verified account or support workflow.
    // Do not show private account information before authentication.
    void title;
  };

  const renderAction = (item: ProfileAction) => (
    <Pressable
      key={item.id}
      accessibilityRole="button"
      onPress={() => {
        if (item.route) {
          navigateTo(item.route);
        } else {
          handleUnavailableAction(item.title);
        }
      }}
      style={({ pressed }) => [
        styles.actionCard,
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.actionIcon}>
        <Text style={styles.actionIconText}>{item.icon}</Text>
      </View>

      <View style={styles.actionContent}>
        <Text style={styles.actionTitle}>{item.title}</Text>
        <Text style={styles.actionDescription}>{item.description}</Text>
      </View>

      <Text style={styles.actionArrow}>›</Text>
    </Pressable>
  );

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.eyebrow}>YOUR MEDORBITS ACCOUNT</Text>
            <Text accessibilityRole="header" style={styles.title}>
              My Profile
            </Text>
            <Text style={styles.subtitle}>
              Manage your account and preferences.
            </Text>
          </View>

          <View style={styles.headerIcon}>
            <Text style={styles.headerIconText}>◉</Text>
          </View>
        </View>

        {/* Guest profile */}
        <View style={styles.profileCard}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>M</Text>
          </View>

          <View style={styles.guestBadge}>
            <View style={styles.guestDot} />
            <Text style={styles.guestBadgeText}>GUEST ACCESS</Text>
          </View>

          <Text style={styles.profileTitle}>Welcome to MedOrbits</Text>

          <Text style={styles.profileDescription}>
            Sign in or create an account to access personalised services,
            manage applications, and save your preferred colleges.
          </Text>

          <View style={styles.authButtons}>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push("/(auth)/login")}
              style={({ pressed }) => [
                styles.signInButton,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.signInButtonText}>Sign in</Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              onPress={() => router.push("/(auth)/register")}
              style={({ pressed }) => [
                styles.registerButton,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.registerButtonText}>Create account</Text>
            </Pressable>
          </View>
        </View>

        {/* Account */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View>
              <Text style={styles.sectionTitle}>Account services</Text>
              <Text style={styles.sectionSubtitle}>
                Personal account features.
              </Text>
            </View>

            <View style={styles.lockBadge}>
              <Text style={styles.lockBadgeText}>SIGN IN REQUIRED</Text>
            </View>
          </View>

          <View style={styles.actionList}>
            {ACCOUNT_ACTIONS.map(renderAction)}
          </View>
        </View>

        {/* Preferences */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View>
              <Text style={styles.sectionTitle}>Preferences & support</Text>
              <Text style={styles.sectionSubtitle}>
                Application settings and assistance.
              </Text>
            </View>
          </View>

          <View style={styles.actionList}>
            {PREFERENCE_ACTIONS.map(renderAction)}
          </View>
        </View>

        {/* Public information */}
        <View style={styles.publicCard}>
          <View style={styles.publicIcon}>
            <Text style={styles.publicIconText}>✦</Text>
          </View>

          <View style={styles.publicContent}>
            <Text style={styles.publicTitle}>Explore without signing in</Text>
            <Text style={styles.publicDescription}>
              Browse available public information about admissions, colleges,
              and career pathways.
            </Text>
          </View>

          <Pressable
            accessibilityRole="button"
            onPress={() => router.replace("/(tabs)")}
            style={styles.publicButton}
          >
            <Text style={styles.publicButtonText}>Explore MedOrbits →</Text>
          </Pressable>
        </View>

        {/* Security */}
        <View style={styles.securityCard}>
          <Text style={styles.securityTitle}>Account security</Text>
          <Text style={styles.securityDescription}>
            Keep your login credentials and verification codes private.
            MedOrbits account features should only be accessed through
            authenticated and secure sessions.
          </Text>
        </View>

        {/* Footer */}
        <View style={styles.footer}>
          <View style={styles.footerBrand}>
            <View style={styles.footerMark}>
              <Text style={styles.footerMarkText}>M</Text>
            </View>
            <Text style={styles.footerBrandName}>MedOrbits</Text>
          </View>

          <Text style={styles.footerCaption}>
            Education · Admissions · Careers
          </Text>

          <Text style={styles.versionText}>Mobile Application · Version 1.0.0</Text>

          <Text style={styles.copyright}>
            © {new Date().getFullYear()} MedOrbits. All rights reserved.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#F7F1EF",
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 116,
  },

  // Header
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 24,
  },
  eyebrow: {
    color: "#956E77",
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 1.4,
    marginBottom: 8,
  },
  title: {
    color: "#35252A",
    fontSize: 29,
    fontWeight: "900",
  },
  subtitle: {
    color: "#807174",
    fontSize: 12,
    marginTop: 6,
  },
  headerIcon: {
    width: 47,
    height: 47,
    borderRadius: 15,
    backgroundColor: "#EFE1E2",
    alignItems: "center",
    justifyContent: "center",
  },
  headerIconText: {
    color: "#762E42",
    fontSize: 24,
  },

  // Profile
  profileCard: {
    alignItems: "center",
    backgroundColor: "#FFF9F6",
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "#EADBD9",
    padding: 21,
    marginBottom: 28,
  },
  avatar: {
    width: 76,
    height: 76,
    borderRadius: 25,
    backgroundColor: "#762E42",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 13,
  },
  avatarText: {
    color: "#FFFFFF",
    fontSize: 36,
    fontWeight: "900",
  },
  guestBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#F3E9E5",
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginBottom: 12,
  },
  guestDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#A77B54",
  },
  guestBadgeText: {
    color: "#886C5B",
    fontSize: 8,
    fontWeight: "800",
    letterSpacing: 1,
  },
  profileTitle: {
    color: "#35252A",
    fontSize: 19,
    fontWeight: "900",
    textAlign: "center",
  },
  profileDescription: {
    color: "#88797C",
    fontSize: 11,
    lineHeight: 18,
    textAlign: "center",
    marginTop: 8,
    maxWidth: 300,
  },
  authButtons: {
    flexDirection: "row",
    width: "100%",
    gap: 10,
    marginTop: 19,
  },
  signInButton: {
    flex: 1,
    minHeight: 47,
    borderRadius: 12,
    backgroundColor: "#762E42",
    alignItems: "center",
    justifyContent: "center",
  },
  signInButtonText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "800",
  },
  registerButton: {
    flex: 1,
    minHeight: 47,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#762E42",
    backgroundColor: "#FFF9F6",
    alignItems: "center",
    justifyContent: "center",
  },
  registerButtonText: {
    color: "#762E42",
    fontSize: 12,
    fontWeight: "800",
  },

  // Sections
  section: {
    marginBottom: 27,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 13,
  },
  sectionTitle: {
    color: "#35252A",
    fontSize: 16,
    fontWeight: "900",
  },
  sectionSubtitle: {
    color: "#8A7A7D",
    fontSize: 10,
    marginTop: 5,
  },
  lockBadge: {
    backgroundColor: "#EFE5E2",
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 5,
  },
  lockBadgeText: {
    color: "#88636D",
    fontSize: 7,
    fontWeight: "800",
    letterSpacing: 0.4,
  },
  actionList: {
    gap: 9,
  },
  actionCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#FFF9F6",
    borderRadius: 15,
    borderWidth: 1,
    borderColor: "#EADBD9",
    padding: 13,
  },
  actionIcon: {
    width: 41,
    height: 41,
    borderRadius: 13,
    backgroundColor: "#F1E5E4",
    alignItems: "center",
    justifyContent: "center",
  },
  actionIconText: {
    color: "#762E42",
    fontSize: 20,
    fontWeight: "700",
  },
  actionContent: {
    flex: 1,
  },
  actionTitle: {
    color: "#49363B",
    fontSize: 12,
    fontWeight: "800",
  },
  actionDescription: {
    color: "#88797C",
    fontSize: 9,
    lineHeight: 14,
    marginTop: 4,
  },
  actionArrow: {
    color: "#946D76",
    fontSize: 23,
    paddingHorizontal: 3,
  },
  pressed: {
    opacity: 0.82,
  },

  // Public access
  publicCard: {
    backgroundColor: "#F0E5E1",
    borderRadius: 18,
    padding: 16,
    marginBottom: 16,
  },
  publicIcon: {
    width: 37,
    height: 37,
    borderRadius: 12,
    backgroundColor: "#E5D3D2",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 11,
  },
  publicIconText: {
    color: "#762E42",
    fontSize: 21,
  },
  publicContent: {
    marginBottom: 12,
  },
  publicTitle: {
    color: "#49363B",
    fontSize: 14,
    fontWeight: "900",
  },
  publicDescription: {
    color: "#806E72",
    fontSize: 10,
    lineHeight: 16,
    marginTop: 5,
  },
  publicButton: {
    alignSelf: "flex-start",
    paddingVertical: 5,
  },
  publicButtonText: {
    color: "#762E42",
    fontSize: 11,
    fontWeight: "800",
  },

  // Security
  securityCard: {
    backgroundColor: "#F8EEDC",
    borderRadius: 15,
    borderWidth: 1,
    borderColor: "#EDE0C8",
    padding: 15,
  },
  securityTitle: {
    color: "#705A36",
    fontSize: 12,
    fontWeight: "900",
    marginBottom: 6,
  },
  securityDescription: {
    color: "#806F56",
    fontSize: 10,
    lineHeight: 16,
  },

  // Footer
  footer: {
    alignItems: "center",
    marginTop: 27,
  },
  footerBrand: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  footerMark: {
    width: 25,
    height: 25,
    borderRadius: 8,
    backgroundColor: "#762E42",
    alignItems: "center",
    justifyContent: "center",
  },
  footerMarkText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "900",
  },
  footerBrandName: {
    color: "#49363B",
    fontSize: 13,
    fontWeight: "900",
  },
  footerCaption: {
    color: "#8D7B7F",
    fontSize: 9,
    marginTop: 7,
  },
  versionText: {
    color: "#A18F93",
    fontSize: 9,
    marginTop: 10,
  },
  copyright: {
    color: "#A18F93",
    fontSize: 9,
    marginTop: 6,
    textAlign: "center",
  },
});
