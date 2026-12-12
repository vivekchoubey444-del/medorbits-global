import { useRouter } from "expo-router";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

type QuickLink = {
  id: string;
  title: string;
  description: string;
  icon: string;
  route: "/(tabs)/admissions" | "/(tabs)/colleges" | "/(tabs)/careers";
};

const QUICK_LINKS: QuickLink[] = [
  {
    id: "admissions",
    title: "Admissions",
    description: "Explore courses and admission pathways.",
    icon: "▤",
    route: "/(tabs)/admissions",
  },
  {
    id: "colleges",
    title: "Find Colleges",
    description: "Discover institutions and locations.",
    icon: "▥",
    route: "/(tabs)/colleges",
  },
  {
    id: "careers",
    title: "Career Guidance",
    description: "Explore professional opportunities.",
    icon: "✦",
    route: "/(tabs)/careers",
  },
];

type Feature = {
  id: string;
  title: string;
  description: string;
  icon: string;
  route: QuickLink["route"];
};

const FEATURES: Feature[] = [
  {
    id: "medical",
    title: "Medical Admissions",
    description: "Explore MBBS, BDS and other medical education pathways.",
    icon: "⚕",
    route: "/(tabs)/admissions",
  },
  {
    id: "institution",
    title: "College Discovery",
    description: "Search institutions and review available information.",
    icon: "▤",
    route: "/(tabs)/colleges",
  },
  {
    id: "professional",
    title: "Career Development",
    description: "Explore healthcare and other professional pathways.",
    icon: "✦",
    route: "/(tabs)/careers",
  },
];

export default function HomeScreen() {
  const router = useRouter();

  const navigate = (route: QuickLink["route"]) => {
    router.navigate(route);
  };

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.brandRow}>
            <View style={styles.brandMark}>
              <Text style={styles.brandMarkText}>M</Text>
            </View>

            <View>
              <Text style={styles.brandName}>MedOrbits</Text>
              <Text style={styles.brandCaption}>
                EDUCATION • ADMISSIONS • CAREERS
              </Text>
            </View>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open profile"
            onPress={() => router.navigate("/(tabs)/profile")}
            style={styles.profileButton}
          >
            <Text style={styles.profileIcon}>◉</Text>
          </Pressable>
        </View>

        {/* Welcome */}
        <View style={styles.welcomeSection}>
          <Text style={styles.welcomeEyebrow}>WELCOME TO MEDORBITS</Text>
          <Text accessibilityRole="header" style={styles.welcomeTitle}>
            Your future starts with the right guidance.
          </Text>
          <Text style={styles.welcomeDescription}>
            Discover education opportunities, explore institutions, and plan
            your professional journey with confidence.
          </Text>
        </View>

        {/* Hero */}
        <View style={styles.heroCard}>
          <View style={styles.heroTop}>
            <View style={styles.heroBadge}>
              <Text style={styles.heroBadgeText}>STUDENT RESOURCE CENTRE</Text>
            </View>
            <Text style={styles.heroSymbol}>✦</Text>
          </View>

          <Text style={styles.heroTitle}>
            Explore. Prepare. Progress.
          </Text>

          <Text style={styles.heroDescription}>
            Find useful information for admissions, college discovery, and
            career planning in one place.
          </Text>

          <Pressable
            accessibilityRole="button"
            onPress={() => navigate("/(tabs)/admissions")}
            style={styles.heroButton}
          >
            <Text style={styles.heroButtonText}>Explore admissions</Text>
            <Text style={styles.heroButtonArrow}>→</Text>
          </Pressable>

          <View style={styles.heroDecorationOne} />
          <View style={styles.heroDecorationTwo} />
        </View>

        {/* Quick links */}
        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionTitle}>Quick access</Text>
            <Text style={styles.sectionSubtitle}>
              Go directly to the services you need.
            </Text>
          </View>
        </View>

        <View style={styles.quickLinks}>
          {QUICK_LINKS.map((item) => (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              onPress={() => navigate(item.route)}
              style={({ pressed }) => [
                styles.quickLinkCard,
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.quickLinkIcon}>
                <Text style={styles.quickLinkIconText}>{item.icon}</Text>
              </View>

              <View style={styles.quickLinkContent}>
                <Text style={styles.quickLinkTitle}>{item.title}</Text>
                <Text style={styles.quickLinkDescription}>
                  {item.description}
                </Text>
              </View>

              <Text style={styles.quickLinkArrow}>›</Text>
            </Pressable>
          ))}
        </View>

        {/* Featured services */}
        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionTitle}>Explore MedOrbits</Text>
            <Text style={styles.sectionSubtitle}>
              Resources for your next step.
            </Text>
          </View>
        </View>

        <View style={styles.featureList}>
          {FEATURES.map((feature) => (
            <Pressable
              key={feature.id}
              accessibilityRole="button"
              onPress={() => navigate(feature.route)}
              style={({ pressed }) => [
                styles.featureCard,
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.featureIcon}>
                <Text style={styles.featureIconText}>{feature.icon}</Text>
              </View>

              <View style={styles.featureContent}>
                <Text style={styles.featureTitle}>{feature.title}</Text>
                <Text style={styles.featureDescription}>
                  {feature.description}
                </Text>
              </View>

              <Text style={styles.featureArrow}>→</Text>
            </Pressable>
          ))}
        </View>

        {/* How it works */}
        <View style={styles.processCard}>
          <Text style={styles.processEyebrow}>A CLEARER WAY FORWARD</Text>
          <Text style={styles.processTitle}>Plan your next step</Text>

          <View style={styles.processStep}>
            <View style={styles.stepNumber}>
              <Text style={styles.stepNumberText}>01</Text>
            </View>
            <View style={styles.stepContent}>
              <Text style={styles.stepTitle}>Explore your options</Text>
              <Text style={styles.stepDescription}>
                Review courses, institutions, and career pathways.
              </Text>
            </View>
          </View>

          <View style={styles.stepConnector} />

          <View style={styles.processStep}>
            <View style={styles.stepNumber}>
              <Text style={styles.stepNumberText}>02</Text>
            </View>
            <View style={styles.stepContent}>
              <Text style={styles.stepTitle}>Understand requirements</Text>
              <Text style={styles.stepDescription}>
                Check eligibility, official notifications, and procedures.
              </Text>
            </View>
          </View>

          <View style={styles.stepConnector} />

          <View style={styles.processStep}>
            <View style={styles.stepNumber}>
              <Text style={styles.stepNumberText}>03</Text>
            </View>
            <View style={styles.stepContent}>
              <Text style={styles.stepTitle}>Move forward confidently</Text>
              <Text style={styles.stepDescription}>
                Prepare your next steps using verified information.
              </Text>
            </View>
          </View>
        </View>

        {/* Guidance CTA */}
        <View style={styles.guidanceCard}>
          <View style={styles.guidanceIcon}>
            <Text style={styles.guidanceIconText}>✧</Text>
          </View>

          <Text style={styles.guidanceTitle}>
            Need help planning your future?
          </Text>

          <Text style={styles.guidanceDescription}>
            Explore admission and career guidance resources to understand
            your available options.
          </Text>

          <Pressable
            accessibilityRole="button"
            onPress={() => navigate("/(tabs)/careers")}
            style={styles.guidanceButton}
          >
            <Text style={styles.guidanceButtonText}>
              Explore guidance resources →
            </Text>
          </Pressable>
        </View>

        {/* Notice */}
        <View style={styles.noticeCard}>
          <Text style={styles.noticeTitle}>Stay informed</Text>
          <Text style={styles.noticeDescription}>
            Admission dates, eligibility criteria, fees, seat availability,
            and institutional recognition can change. Always refer to the
            relevant official authority or institution before making
            decisions.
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
            Education, Admissions & Career Guidance
          </Text>

          <Text style={styles.footerCopyright}>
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
    paddingTop: 16,
    paddingBottom: 116,
  },

  // Header
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 29,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  brandMark: {
    width: 43,
    height: 43,
    borderRadius: 14,
    backgroundColor: "#762E42",
    alignItems: "center",
    justifyContent: "center",
  },
  brandMarkText: {
    color: "#FFFFFF",
    fontSize: 24,
    fontWeight: "900",
  },
  brandName: {
    color: "#49363B",
    fontSize: 17,
    fontWeight: "900",
    letterSpacing: 0.2,
  },
  brandCaption: {
    color: "#987B82",
    fontSize: 7,
    fontWeight: "800",
    letterSpacing: 1,
    marginTop: 3,
  },
  profileButton: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: "#EFE1E2",
    alignItems: "center",
    justifyContent: "center",
  },
  profileIcon: {
    color: "#762E42",
    fontSize: 22,
  },

  // Welcome
  welcomeSection: {
    marginBottom: 22,
  },
  welcomeEyebrow: {
    color: "#956E77",
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 1.5,
    marginBottom: 9,
  },
  welcomeTitle: {
    color: "#35252A",
    fontSize: 27,
    fontWeight: "900",
    lineHeight: 35,
    maxWidth: 330,
  },
  welcomeDescription: {
    color: "#807174",
    fontSize: 12,
    lineHeight: 19,
    marginTop: 10,
    maxWidth: 330,
  },

  // Hero
  heroCard: {
    backgroundColor: "#762E42",
    borderRadius: 23,
    padding: 21,
    marginBottom: 29,
    overflow: "hidden",
  },
  heroTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  heroBadge: {
    backgroundColor: "#925566",
    borderRadius: 7,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  heroBadgeText: {
    color: "#F8E8EB",
    fontSize: 8,
    fontWeight: "800",
    letterSpacing: 1,
  },
  heroSymbol: {
    color: "#E8C7CF",
    fontSize: 23,
  },
  heroTitle: {
    color: "#FFFFFF",
    fontSize: 23,
    fontWeight: "900",
    lineHeight: 30,
    marginTop: 20,
  },
  heroDescription: {
    color: "#F0DDE1",
    fontSize: 12,
    lineHeight: 19,
    marginTop: 9,
    maxWidth: 290,
  },
  heroButton: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 13,
    backgroundColor: "#FFF5F1",
    borderRadius: 11,
    paddingHorizontal: 15,
    paddingVertical: 11,
    marginTop: 19,
  },
  heroButtonText: {
    color: "#762E42",
    fontSize: 11,
    fontWeight: "800",
  },
  heroButtonArrow: {
    color: "#762E42",
    fontSize: 16,
    fontWeight: "800",
  },
  heroDecorationOne: {
    position: "absolute",
    width: 115,
    height: 115,
    borderRadius: 58,
    borderWidth: 1,
    borderColor: "#925566",
    right: -38,
    bottom: -48,
  },
  heroDecorationTwo: {
    position: "absolute",
    width: 75,
    height: 75,
    borderRadius: 38,
    borderWidth: 1,
    borderColor: "#925566",
    right: 9,
    bottom: -19,
  },

  // Sections
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    marginBottom: 14,
  },
  sectionTitle: {
    color: "#35252A",
    fontSize: 18,
    fontWeight: "900",
  },
  sectionSubtitle: {
    color: "#8A7A7D",
    fontSize: 11,
    marginTop: 5,
  },

  // Quick links
  quickLinks: {
    gap: 10,
    marginBottom: 29,
  },
  quickLinkCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#FFF9F6",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#EADBD9",
    padding: 13,
  },
  quickLinkIcon: {
    width: 43,
    height: 43,
    borderRadius: 13,
    backgroundColor: "#F1E5E4",
    alignItems: "center",
    justifyContent: "center",
  },
  quickLinkIconText: {
    color: "#762E42",
    fontSize: 21,
    fontWeight: "700",
  },
  quickLinkContent: {
    flex: 1,
  },
  quickLinkTitle: {
    color: "#49363B",
    fontSize: 13,
    fontWeight: "800",
  },
  quickLinkDescription: {
    color: "#88797C",
    fontSize: 10,
    lineHeight: 15,
    marginTop: 4,
  },
  quickLinkArrow: {
    color: "#946D76",
    fontSize: 25,
    paddingHorizontal: 3,
  },

  // Features
  featureList: {
    gap: 10,
    marginBottom: 29,
  },
  featureCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#FFF9F6",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#EADBD9",
    padding: 14,
  },
  featureIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: "#F1E5E4",
    alignItems: "center",
    justifyContent: "center",
  },
  featureIconText: {
    color: "#762E42",
    fontSize: 21,
    fontWeight: "700",
  },
  featureContent: {
    flex: 1,
  },
  featureTitle: {
    color: "#49363B",
    fontSize: 13,
    fontWeight: "800",
  },
  featureDescription: {
    color: "#88797C",
    fontSize: 10,
    lineHeight: 15,
    marginTop: 4,
  },
  featureArrow: {
    color: "#946D76",
    fontSize: 17,
    fontWeight: "700",
  },
  pressed: {
    opacity: 0.82,
  },

  // Process
  processCard: {
    backgroundColor: "#F0E5E1",
    borderRadius: 19,
    padding: 18,
    marginBottom: 20,
  },
  processEyebrow: {
    color: "#946D76",
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 1.4,
  },
  processTitle: {
    color: "#49363B",
    fontSize: 19,
    fontWeight: "900",
    marginTop: 8,
    marginBottom: 19,
  },
  processStep: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  stepNumber: {
    width: 37,
    height: 37,
    borderRadius: 12,
    backgroundColor: "#762E42",
    alignItems: "center",
    justifyContent: "center",
  },
  stepNumberText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "900",
  },
  stepContent: {
    flex: 1,
  },
  stepTitle: {
    color: "#49363B",
    fontSize: 12,
    fontWeight: "800",
  },
  stepDescription: {
    color: "#806E72",
    fontSize: 10,
    lineHeight: 15,
    marginTop: 4,
  },
  stepConnector: {
    height: 17,
    width: 1,
    backgroundColor: "#C9AEB0",
    marginLeft: 18,
    marginVertical: 3,
  },

  // Guidance
  guidanceCard: {
    backgroundColor: "#FFF9F6",
    borderRadius: 19,
    borderWidth: 1,
    borderColor: "#EADBD9",
    padding: 18,
    marginBottom: 16,
  },
  guidanceIcon: {
    width: 39,
    height: 39,
    borderRadius: 13,
    backgroundColor: "#F1E5E4",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  guidanceIconText: {
    color: "#762E42",
    fontSize: 23,
  },
  guidanceTitle: {
    color: "#49363B",
    fontSize: 16,
    fontWeight: "900",
  },
  guidanceDescription: {
    color: "#88797C",
    fontSize: 11,
    lineHeight: 17,
    marginTop: 7,
  },
  guidanceButton: {
    alignSelf: "flex-start",
    backgroundColor: "#762E42",
    borderRadius: 11,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginTop: 14,
  },
  guidanceButtonText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "800",
  },

  // Notice
  noticeCard: {
    backgroundColor: "#F8EEDC",
    borderRadius: 15,
    borderWidth: 1,
    borderColor: "#EDE0C8",
    padding: 15,
  },
  noticeTitle: {
    color: "#705A36",
    fontSize: 12,
    fontWeight: "900",
    marginBottom: 7,
  },
  noticeDescription: {
    color: "#806F56",
    fontSize: 10,
    lineHeight: 16,
  },

  // Footer
  footer: {
    alignItems: "center",
    marginTop: 27,
    paddingBottom: 5,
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
  footerCopyright: {
    color: "#A18F93",
    fontSize: 9,
    marginTop: 9,
  },
});
