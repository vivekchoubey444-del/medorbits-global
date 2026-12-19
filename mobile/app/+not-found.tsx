import React from 'react';
import {
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { router, useNavigation } from 'expo-router';

const COLORS = {
  forest: '#162D25',
  forestLight: '#203B30',
  gold: '#D6B779',
  cream: '#F5EBD8',
  sand: '#E8DDC9',
  muted: '#B5AA96',
};

export default function NotFoundScreen() {
  const navigation = useNavigation();

  const handleGoBack = () => {
    if (navigation.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar
        barStyle="light-content"
        backgroundColor={COLORS.forest}
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        <View style={styles.content}>
          {/* Brand */}

          <View style={styles.brand}>
            <View style={styles.brandMark}>
              <Text style={styles.brandMarkText}>M</Text>
            </View>

            <Text style={styles.brandName}>
              MedOrbits
            </Text>

            <Text style={styles.brandGlobal}>
              GLOBAL
            </Text>
          </View>

          {/* Error illustration */}

          <View
            style={styles.illustration}
            accessible
            accessibilityRole="image"
            accessibilityLabel="404 page not found illustration"
          >
            <View style={styles.orbitOuter}>
              <View style={styles.orbitInner}>
                <Text style={styles.errorNumber}>
                  404
                </Text>
              </View>
            </View>

            <View style={styles.orbitDot} />
          </View>

          {/* Message */}

          <Text style={styles.heading}>
            Page not found
          </Text>

          <Text style={styles.description}>
            The page you are looking for may have been moved,
            removed or is temporarily unavailable.
          </Text>

          {/* Information */}

          <View style={styles.infoCard}>
            <Text style={styles.infoTitle}>
              Looking for something?
            </Text>

            <Text style={styles.infoDescription}>
              Explore medical education, admissions, student
              services and career guidance through MedOrbits Global.
            </Text>
          </View>

          {/* Navigation actions */}

          <TouchableOpacity
            style={styles.primaryButton}
            activeOpacity={0.85}
            onPress={() => router.replace('/')}
            accessibilityRole="button"
            accessibilityLabel="Go to homepage"
          >
            <Text style={styles.primaryButtonText}>
              Go to homepage
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.secondaryButton}
            activeOpacity={0.85}
            onPress={handleGoBack}
            accessibilityRole="button"
            accessibilityLabel="Go back to previous screen"
          >
            <Text style={styles.secondaryButtonText}>
              Go back
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.supportButton}
            activeOpacity={0.75}
            onPress={() => router.push('/support' as never)}
            accessibilityRole="button"
            accessibilityLabel="Contact support"
          >
            <Text style={styles.supportText}>
              Need assistance? Contact support
            </Text>
          </TouchableOpacity>

          {/* Footer */}

          <View style={styles.footer}>
            <View style={styles.footerDivider} />

            <Text style={styles.footerBrand}>
              MedOrbits Global
            </Text>

            <Text style={styles.footerDescription}>
              Education · Admissions · Careers
            </Text>

            <Text style={styles.footerCopyright}>
              © {new Date().getFullYear()} MedOrbits Global
            </Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.forest,
  },

  scrollContent: {
    flexGrow: 1,
  },

  content: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 25,
    paddingVertical: 30,
  },

  brand: {
    alignItems: 'center',
    marginBottom: 34,
  },

  brandMark: {
    width: 49,
    height: 49,
    borderRadius: 15,
    backgroundColor: COLORS.gold,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 9,
  },

  brandMarkText: {
    color: COLORS.forest,
    fontSize: 25,
    fontWeight: '900',
  },

  brandName: {
    color: COLORS.cream,
    fontSize: 21,
    fontWeight: '900',
    letterSpacing: 0.3,
  },

  brandGlobal: {
    color: COLORS.gold,
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 3,
    marginTop: 3,
  },

  illustration: {
    width: 185,
    height: 150,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 23,
  },

  orbitOuter: {
    width: 145,
    height: 145,
    borderRadius: 73,
    borderWidth: 1,
    borderColor: COLORS.gold,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.forestLight,
  },

  orbitInner: {
    width: 115,
    height: 115,
    borderRadius: 58,
    borderWidth: 1,
    borderColor: `${COLORS.gold}70`,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.forest,
  },

  errorNumber: {
    color: COLORS.gold,
    fontSize: 37,
    fontWeight: '900',
    letterSpacing: 2,
  },

  orbitDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: COLORS.gold,
    position: 'absolute',
    right: 16,
    top: 12,
  },

  heading: {
    color: COLORS.cream,
    fontSize: 25,
    fontWeight: '900',
    textAlign: 'center',
  },

  description: {
    color: COLORS.sand,
    fontSize: 12,
    lineHeight: 20,
    textAlign: 'center',
    maxWidth: 310,
    marginTop: 11,
  },

  infoCard: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: COLORS.forestLight,
    borderWidth: 1,
    borderColor: `${COLORS.gold}55`,
    borderRadius: 15,
    padding: 16,
    marginTop: 24,
    marginBottom: 22,
  },

  infoTitle: {
    color: COLORS.gold,
    fontSize: 13,
    fontWeight: '900',
  },

  infoDescription: {
    color: COLORS.sand,
    fontSize: 11,
    lineHeight: 18,
    marginTop: 7,
  },

  primaryButton: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: COLORS.gold,
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },

  primaryButtonText: {
    color: COLORS.forest,
    fontSize: 13,
    fontWeight: '900',
  },

  secondaryButton: {
    width: '100%',
    maxWidth: 380,
    borderWidth: 1,
    borderColor: COLORS.gold,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 11,
  },

  secondaryButtonText: {
    color: COLORS.cream,
    fontSize: 12,
    fontWeight: '800',
  },

  supportButton: {
    paddingVertical: 15,
    paddingHorizontal: 10,
  },

  supportText: {
    color: COLORS.gold,
    fontSize: 11,
    fontWeight: '800',
    textAlign: 'center',
  },

  footer: {
    width: '100%',
    alignItems: 'center',
    marginTop: 15,
  },

  footerDivider: {
    height: 1,
    width: '55%',
    backgroundColor: `${COLORS.gold}50`,
    marginBottom: 15,
  },

  footerBrand: {
    color: COLORS.cream,
    fontSize: 12,
    fontWeight: '900',
  },

  footerDescription: {
    color: COLORS.sand,
    fontSize: 9,
    marginTop: 5,
  },

  footerCopyright: {
    color: COLORS.muted,
    fontSize: 9,
    marginTop: 8,
  },
});
