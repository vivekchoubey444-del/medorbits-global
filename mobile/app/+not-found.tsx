import { useRouter } from "expo-router";
import {
  Pressable,
  SafeAreaView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from "react-native";

export default function NotFoundScreen() {
  const router = useRouter();

  const goHome = () => {
    router.replace("/(tabs)");
  };

  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      goHome();
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar
        barStyle="dark-content"
        backgroundColor="#F7F1EF"
      />

      <View style={styles.container}>
        {/* Brand */}
        <View style={styles.brand}>
          <View style={styles.brandMark}>
            <Text style={styles.brandMarkText}>M</Text>
          </View>

          <Text style={styles.brandName}>MedOrbits</Text>
        </View>

        {/* Error illustration */}
        <View style={styles.illustration}>
          <View style={styles.outerCircle} />
          <View style={styles.innerCircle}>
            <Text style={styles.errorCode}>404</Text>
          </View>

          <View style={styles.decorativeDotOne} />
          <View style={styles.decorativeDotTwo} />
          <View style={styles.decorativeDotThree} />

          <View style={styles.decorativeLine} />
        </View>

        {/* Message */}
        <View style={styles.message}>
          <View style={styles.statusBadge}>
            <View style={styles.statusDot} />
            <Text style={styles.statusText}>PAGE NOT AVAILABLE</Text>
          </View>

          <Text accessibilityRole="header" style={styles.title}>
            We couldn't find this page.
          </Text>

          <Text style={styles.description}>
            The page you're looking for may have moved, been removed, or
            may not be available at this address.
          </Text>
        </View>

        {/* Actions */}
        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            onPress={goHome}
            style={({ pressed }) => [
              styles.primaryButton,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.primaryButtonText}>
              Return to Home
            </Text>
            <Text style={styles.primaryButtonArrow}>→</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            onPress={goBack}
            style={({ pressed }) => [
              styles.secondaryButton,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.secondaryButtonText}>
              Go Back
            </Text>
          </Pressable>
        </View>

        {/* Support */}
        <View style={styles.supportCard}>
          <Text style={styles.supportTitle}>
            Still need assistance?
          </Text>

          <Text style={styles.supportDescription}>
            Return to the main application and explore admissions, colleges,
            and career resources.
          </Text>

          <Pressable
            accessibilityRole="button"
            onPress={goHome}
            style={styles.supportLink}
          >
            <Text style={styles.supportLinkText}>
              Explore MedOrbits →
            </Text>
          </Pressable>
        </View>

        {/* Footer */}
        <View style={styles.footer}>
          <Text style={styles.footerCaption}>
            MEDORBITS · EDUCATION · ADMISSIONS · CAREERS
          </Text>

          <Text style={styles.copyright}>
            © {new Date().getFullYear()} MedOrbits. All rights reserved.
          </Text>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#F7F1EF",
  },
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 25,
    paddingTop: 25,
    paddingBottom: 24,
  },

  // Brand
  brand: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
  },
  brandMark: {
    width: 35,
    height: 35,
    borderRadius: 12,
    backgroundColor: "#762E42",
    alignItems: "center",
    justifyContent: "center",
  },
  brandMarkText: {
    color: "#FFFFFF",
    fontSize: 20,
    fontWeight: "900",
  },
  brandName: {
    color: "#49363B",
    fontSize: 16,
    fontWeight: "900",
    letterSpacing: 0.2,
  },

  // Illustration
  illustration: {
    width: 220,
    height: 190,
    alignItems: "center",
    justifyContent: "center",
  },
  outerCircle: {
    position: "absolute",
    width: 178,
    height: 178,
    borderRadius: 89,
    borderWidth: 1,
    borderColor: "#E4CECE",
  },
  innerCircle: {
    width: 137,
    height: 137,
    borderRadius: 43,
    backgroundColor: "#762E42",
    alignItems: "center",
    justifyContent: "center",
    transform: [{ rotate: "-8deg" }],
    shadowColor: "#762E42",
    shadowOffset: {
      width: 0,
      height: 12,
    },
    shadowOpacity: 0.15,
    shadowRadius: 18,
    elevation: 5,
  },
  errorCode: {
    color: "#FFFFFF",
    fontSize: 38,
    fontWeight: "900",
    letterSpacing: 1,
    transform: [{ rotate: "8deg" }],
  },
  decorativeDotOne: {
    position: "absolute",
    width: 13,
    height: 13,
    borderRadius: 7,
    backgroundColor: "#C99FA8",
    top: 17,
    right: 29,
  },
  decorativeDotTwo: {
    position: "absolute",
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: "#D9BDAF",
    bottom: 23,
    left: 28,
  },
  decorativeDotThree: {
    position: "absolute",
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: "#946D76",
    top: 51,
    left: 15,
  },
  decorativeLine: {
    position: "absolute",
    width: 31,
    height: 3,
    borderRadius: 2,
    backgroundColor: "#D9BDAF",
    bottom: 39,
    right: 15,
    transform: [{ rotate: "-35deg" }],
  },

  // Message
  message: {
    alignItems: "center",
    width: "100%",
    maxWidth: 340,
  },
  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    backgroundColor: "#F0E5E1",
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 12,
    marginBottom: 16,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#A77B54",
  },
  statusText: {
    color: "#886C5B",
    fontSize: 8,
    fontWeight: "900",
    letterSpacing: 1.1,
  },
  title: {
    color: "#35252A",
    fontSize: 24,
    fontWeight: "900",
    textAlign: "center",
    lineHeight: 32,
  },
  description: {
    color: "#807174",
    fontSize: 12,
    lineHeight: 20,
    textAlign: "center",
    marginTop: 10,
    maxWidth: 310,
  },

  // Buttons
  actions: {
    width: "100%",
    maxWidth: 330,
    gap: 10,
  },
  primaryButton: {
    minHeight: 52,
    borderRadius: 14,
    backgroundColor: "#762E42",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  primaryButtonText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "800",
  },
  primaryButtonArrow: {
    color: "#FFFFFF",
    fontSize: 17,
    fontWeight: "800",
  },
  secondaryButton: {
    minHeight: 49,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#DCC8C8",
    backgroundColor: "#FFF9F6",
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryButtonText: {
    color: "#762E42",
    fontSize: 12,
    fontWeight: "800",
  },
  pressed: {
    opacity: 0.82,
  },

  // Support
  supportCard: {
    width: "100%",
    maxWidth: 330,
    backgroundColor: "#F0E5E1",
    borderRadius: 17,
    padding: 16,
  },
  supportTitle: {
    color: "#49363B",
    fontSize: 12,
    fontWeight: "900",
  },
  supportDescription: {
    color: "#806E72",
    fontSize: 10,
    lineHeight: 16,
    marginTop: 6,
  },
  supportLink: {
    alignSelf: "flex-start",
    marginTop: 9,
    paddingVertical: 4,
  },
  supportLinkText: {
    color: "#762E42",
    fontSize: 10,
    fontWeight: "900",
  },

  // Footer
  footer: {
    alignItems: "center",
    gap: 7,
  },
  footerCaption: {
    color: "#987B82",
    fontSize: 8,
    fontWeight: "800",
    letterSpacing: 1,
    textAlign: "center",
  },
  copyright: {
    color: "#A18F93",
    fontSize: 9,
    textAlign: "center",
  },
});
