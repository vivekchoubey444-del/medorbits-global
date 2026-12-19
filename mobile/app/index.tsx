import React from 'react';
import {
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { router } from 'expo-router';

const COLORS = {
  forest: '#162D25',
  forestLight: '#203B30',
  gold: '#D6B779',
  cream: '#F5EBD8',
  sand: '#E8DDC9',
  muted: '#857E70',
  card: '#F9F2E6',
  sage: '#DDE6D9',
  peach: '#F0DFCF',
  lavender: '#E7E0ED',
  warning: '#A87528',
};

type Service = {
  id: string;
  icon: string;
  title: string;
  description: string;
  background: string;
  route: string;
};

const SERVICES: Service[] = [
  {
    id: 'admissions',
    icon: '✦',
    title: 'Admissions',
    description: 'Explore courses, colleges and admission guidance.',
    background: COLORS.sage,
    route: '/courses',
  },
  {
    id: 'applications',
    icon: '▤',
    title: 'Applications',
    description: 'Track your admission applications and documents.',
    background: COLORS.peach,
    route: '/applications',
  },
  {
    id: 'careers',
    icon: '◇',
    title: 'Career support',
    description: 'Discover jobs, internships and career opportunities.',
    background: COLORS.lavender,
    route: '/careers',
  },
  {
    id: 'student',
    icon: '◎',
    title: 'Student services',
    description: 'Access student resources and support services.',
    background: COLORS.sand,
    route: '/services',
  },
];

function navigateTo(path: string) {
  router.push(path as never);
}

function BrandMark() {
  return (
    <View style={styles.brandRow}>
      <View style={styles.brandIcon}>
        <Text style={styles.brandIconText}>M</Text>
      </View>

      <View>
        <Text style={styles.brandName}>MedOrbits</Text>
        <Text style={styles.brandSubtitle}>GLOBAL</Text>
      </View>
    </View>
  );
}

function ServiceCard({
  service,
  width,
}: {
  service: Service;
  width: number;
}) {
  return (
    <TouchableOpacity
      style={[
        styles.serviceCard,
        {
          width,
          backgroundColor: service.background,
        },
      ]}
      activeOpacity={0.82}
      onPress={() => navigateTo(service.route)}
      accessibilityRole="button"
      accessibilityLabel={`${service.title}. ${service.description}`}
      accessibilityHint={`Opens ${service.title}`}
    >
      <View style={styles.serviceTop}>
        <View style={styles.serviceIcon}>
          <Text style={styles.serviceIconText}>
            {service.icon}
          </Text>
        </View>

        <Text style={styles.serviceArrow}>↗</Text>
      </View>

      <Text style={styles.serviceTitle}>
        {service.title}
      </Text>

      <Text style={styles.serviceDescription}>
        {service.description}
      </Text>
    </TouchableOpacity>
  );
}

export default function HomeScreen() {
  const { width: screenWidth } = useWindowDimensions();

  const horizontalPadding = 18;
  const gridGap = 12;
  const availableWidth = screenWidth - horizontalPadding * 2;
  const cardWidth = (availableWidth - gridGap) / 2;

  return (
    <SafeAreaView style={styles.container}>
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
            <BrandMark />

            <TouchableOpacity
              style={styles.loginHeaderButton}
              onPress={() => navigateTo('/(auth)/login')}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel="Sign in"
            >
              <Text style={styles.loginHeaderText}>
                Sign in
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.hero}>
            <View style={styles.heroBadge}>
              <View style={styles.heroBadgeDot} />
              <Text style={styles.heroBadgeText}>
                YOUR EDUCATION & CAREER PARTNER
              </Text>
            </View>

            <Text style={styles.heroTitle}>
              Build your future.
              {'\n'}
              <Text style={styles.heroHighlight}>
                Begin with MedOrbits.
              </Text>
            </Text>

            <Text style={styles.heroDescription}>
              Navigate medical education, admissions, student
              services and career opportunities with structured
              guidance.
            </Text>

            <View style={styles.heroActions}>
              <TouchableOpacity
                style={styles.primaryButton}
                activeOpacity={0.85}
                onPress={() => navigateTo('/(auth)/register')}
                accessibilityRole="button"
              >
                <Text style={styles.primaryButtonText}>
                  Get started
                </Text>
                <Text style={styles.primaryButtonArrow}>→</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.secondaryButton}
                activeOpacity={0.85}
                onPress={() => navigateTo('/courses')}
                accessibilityRole="button"
              >
                <Text style={styles.secondaryButtonText}>
                  Explore courses
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          <View
            style={styles.heroDecoration}
            pointerEvents="none"
          >
            <View style={styles.decorationCircleLarge} />
            <View style={styles.decorationCircleSmall} />
          </View>
        </View>

        {/* Introduction */}

        <View style={styles.introSection}>
          <Text style={styles.eyebrow}>
            ONE PLATFORM, MANY POSSIBILITIES
          </Text>

          <Text style={styles.sectionTitle}>
            Your journey, supported at every step.
          </Text>

          <Text style={styles.sectionDescription}>
            Find information, manage applications and access
            education and career services through one connected
            platform.
          </Text>
        </View>

        {/* Services */}

        <View style={styles.servicesSection}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionHeaderContent}>
              <Text style={styles.eyebrow}>
                WHAT WE OFFER
              </Text>

              <Text style={styles.sectionTitle}>
                Explore our services
              </Text>
            </View>

            <TouchableOpacity
              onPress={() => navigateTo('/services')}
              accessibilityRole="button"
              accessibilityLabel="View all services"
            >
              <Text style={styles.viewAll}>
                View all →
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.serviceGrid}>
            {SERVICES.map((service) => (
              <ServiceCard
                key={service.id}
                service={service}
                width={cardWidth}
              />
            ))}
          </View>
        </View>

        {/* Admissions */}

        <View style={styles.admissionCard}>
          <Text style={styles.admissionEyebrow}>
            ADMISSION GUIDANCE
          </Text>

          <Text style={styles.admissionTitle}>
            Make informed admission decisions.
          </Text>

          <Text style={styles.admissionDescription}>
            Explore courses, understand eligibility requirements
            and prepare for your next academic step.
          </Text>

          <TouchableOpacity
            style={styles.admissionButton}
            onPress={() => navigateTo('/courses')}
            activeOpacity={0.85}
            accessibilityRole="button"
          >
            <Text style={styles.admissionButtonText}>
              Explore admissions
            </Text>
            <Text style={styles.admissionButtonArrow}>
              →
            </Text>
          </TouchableOpacity>
        </View>

        {/* Careers */}

        <View style={styles.careerCard}>
          <View style={styles.careerIcon}>
            <Text style={styles.careerIconText}>◇</Text>
          </View>

          <View style={styles.careerContent}>
            <Text style={styles.careerTitle}>
              Plan your career journey
            </Text>

            <Text style={styles.careerDescription}>
              Explore career guidance, recruitment services,
              internships and job assistance.
            </Text>

            <TouchableOpacity
              onPress={() => navigateTo('/careers')}
              accessibilityRole="button"
              accessibilityLabel="Discover career opportunities"
            >
              <Text style={styles.careerLink}>
                Discover opportunities →
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Help */}

        <View style={styles.helpSection}>
          <Text style={styles.helpTitle}>
            Need help getting started?
          </Text>

          <Text style={styles.helpDescription}>
            Our support team can help you understand the platform
            and find the right services.
          </Text>

          <TouchableOpacity
            style={styles.helpButton}
            onPress={() => navigateTo('/support')}
            activeOpacity={0.85}
            accessibilityRole="button"
          >
            <Text style={styles.helpButtonText}>
              Contact support
            </Text>
          </TouchableOpacity>
        </View>

        {/* Footer */}

        <View style={styles.footer}>
          <BrandMark />

          <Text style={styles.footerDescription}>
            Medical Education · Admissions · Student Services · Careers
          </Text>

          <View style={styles.footerLinks}>
            <TouchableOpacity
              onPress={() => navigateTo('/legal/privacy')}
              accessibilityRole="link"
            >
              <Text style={styles.footerLink}>Privacy</Text>
            </TouchableOpacity>

            <Text style={styles.footerSeparator}>·</Text>

            <TouchableOpacity
              onPress={() => navigateTo('/legal/terms')}
              accessibilityRole="link"
            >
              <Text style={styles.footerLink}>Terms</Text>
            </TouchableOpacity>

            <Text style={styles.footerSeparator}>·</Text>

            <TouchableOpacity
              onPress={() => navigateTo('/help')}
              accessibilityRole="link"
            >
              <Text style={styles.footerLink}>Help</Text>
            </TouchableOpacity>
          </View>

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
    paddingHorizontal: 21,
    paddingTop: 18,
    paddingBottom: 38,
    borderBottomLeftRadius: 27,
    borderBottomRightRadius: 27,
    overflow: 'hidden',
  },

  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  brandIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: COLORS.gold,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },

  brandIconText: {
    color: COLORS.forest,
    fontSize: 22,
    fontWeight: '900',
  },

  brandName: {
    color: COLORS.cream,
    fontSize: 16,
    fontWeight: '900',
  },

  brandSubtitle: {
    color: COLORS.gold,
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 2.5,
    marginTop: 3,
  },

  loginHeaderButton: {
    borderWidth: 1,
    borderColor: COLORS.gold,
    borderRadius: 10,
    paddingHorizontal: 15,
    paddingVertical: 9,
  },

  loginHeaderText: {
    color: COLORS.gold,
    fontSize: 11,
    fontWeight: '900',
  },

  hero: {
    marginTop: 43,
    zIndex: 2,
  },

  heroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: COLORS.forestLight,
    borderRadius: 20,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },

  heroBadgeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.gold,
    marginRight: 7,
  },

  heroBadgeText: {
    color: COLORS.gold,
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 1,
  },

  heroTitle: {
    color: COLORS.cream,
    fontSize: 34,
    lineHeight: 43,
    fontWeight: '900',
    marginTop: 23,
  },

  heroHighlight: {
    color: COLORS.gold,
  },

  heroDescription: {
    color: COLORS.sand,
    fontSize: 12,
    lineHeight: 21,
    marginTop: 15,
    maxWidth: 330,
  },

  heroActions: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 11,
    marginTop: 24,
  },

  primaryButton: {
    backgroundColor: COLORS.gold,
    borderRadius: 11,
    paddingHorizontal: 17,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
  },

  primaryButtonText: {
    color: COLORS.forest,
    fontSize: 12,
    fontWeight: '900',
  },

  primaryButtonArrow: {
    color: COLORS.forest,
    fontSize: 17,
    fontWeight: '900',
    marginLeft: 12,
  },

  secondaryButton: {
    borderWidth: 1,
    borderColor: COLORS.gold,
    borderRadius: 11,
    paddingHorizontal: 16,
    paddingVertical: 13,
  },

  secondaryButtonText: {
    color: COLORS.cream,
    fontSize: 11,
    fontWeight: '800',
  },

  heroDecoration: {
    position: 'absolute',
    right: -85,
    bottom: -90,
    width: 220,
    height: 220,
    zIndex: 1,
  },

  decorationCircleLarge: {
    width: 210,
    height: 210,
    borderRadius: 105,
    borderWidth: 1,
    borderColor: `${COLORS.gold}35`,
  },

  decorationCircleSmall: {
    position: 'absolute',
    width: 135,
    height: 135,
    borderRadius: 68,
    borderWidth: 1,
    borderColor: `${COLORS.gold}35`,
    top: 37,
    left: 37,
  },

  introSection: {
    paddingHorizontal: 21,
    paddingTop: 34,
    paddingBottom: 24,
  },

  eyebrow: {
    color: COLORS.warning,
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1.3,
  },

  sectionTitle: {
    color: COLORS.forest,
    fontSize: 21,
    lineHeight: 28,
    fontWeight: '900',
    marginTop: 8,
  },

  sectionDescription: {
    color: COLORS.muted,
    fontSize: 12,
    lineHeight: 20,
    marginTop: 9,
  },

  servicesSection: {
    paddingHorizontal: 18,
    paddingBottom: 28,
  },

  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginBottom: 15,
  },

  sectionHeaderContent: {
    flex: 1,
  },

  viewAll: {
    color: COLORS.forestLight,
    fontSize: 10,
    fontWeight: '900',
    marginBottom: 4,
    marginLeft: 8,
  },

  serviceGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 12,
  },

  serviceCard: {
    minHeight: 160,
    borderRadius: 16,
    padding: 14,
    justifyContent: 'space-between',
  },

  serviceTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  serviceIcon: {
    width: 35,
    height: 35,
    borderRadius: 11,
    backgroundColor: `${COLORS.forest}12`,
    alignItems: 'center',
    justifyContent: 'center',
  },

  serviceIconText: {
    color: COLORS.forest,
    fontSize: 19,
    fontWeight: '900',
  },

  serviceArrow: {
    color: COLORS.forest,
    fontSize: 18,
    fontWeight: '900',
  },

  serviceTitle: {
    color: COLORS.forest,
    fontSize: 13,
    fontWeight: '900',
    marginTop: 15,
  },

  serviceDescription: {
    color: COLORS.forestLight,
    fontSize: 10,
    lineHeight: 16,
    marginTop: 6,
  },

  admissionCard: {
    marginHorizontal: 18,
    backgroundColor: COLORS.forest,
    borderRadius: 18,
    padding: 20,
    marginBottom: 15,
    borderWidth: 1,
    borderColor: COLORS.gold,
  },

  admissionEyebrow: {
    color: COLORS.gold,
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1.3,
  },

  admissionTitle: {
    color: COLORS.cream,
    fontSize: 20,
    fontWeight: '900',
    lineHeight: 27,
    marginTop: 12,
  },

  admissionDescription: {
    color: COLORS.sand,
    fontSize: 11,
    lineHeight: 18,
    marginTop: 9,
  },

  admissionButton: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.gold,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 10,
    marginTop: 17,
  },

  admissionButtonText: {
    color: COLORS.forest,
    fontSize: 10,
    fontWeight: '900',
  },

  admissionButtonArrow: {
    color: COLORS.forest,
    fontSize: 15,
    marginLeft: 9,
    fontWeight: '900',
  },

  careerCard: {
    marginHorizontal: 18,
    flexDirection: 'row',
    backgroundColor: COLORS.lavender,
    borderRadius: 17,
    padding: 17,
    marginBottom: 24,
  },

  careerIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: `${COLORS.forest}12`,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 13,
  },

  careerIconText: {
    color: COLORS.forest,
    fontSize: 22,
    fontWeight: '900',
  },

  careerContent: {
    flex: 1,
  },

  careerTitle: {
    color: COLORS.forest,
    fontSize: 14,
    fontWeight: '900',
  },

  careerDescription: {
    color: COLORS.forestLight,
    fontSize: 10,
    lineHeight: 17,
    marginTop: 6,
  },

  careerLink: {
    color: COLORS.forest,
    fontSize: 10,
    fontWeight: '900',
    marginTop: 10,
  },

  helpSection: {
    backgroundColor: COLORS.peach,
    marginHorizontal: 18,
    borderRadius: 17,
    padding: 19,
    alignItems: 'center',
    marginBottom: 27,
  },

  helpTitle: {
    color: COLORS.forest,
    fontSize: 16,
    fontWeight: '900',
    textAlign: 'center',
  },

  helpDescription: {
    color: COLORS.forestLight,
    fontSize: 11,
    lineHeight: 18,
    textAlign: 'center',
    marginTop: 8,
  },

  helpButton: {
    backgroundColor: COLORS.forest,
    borderRadius: 10,
    paddingHorizontal: 18,
    paddingVertical: 12,
    marginTop: 15,
  },

  helpButtonText: {
    color: COLORS.gold,
    fontSize: 11,
    fontWeight: '900',
  },

  footer: {
    backgroundColor: COLORS.forest,
    paddingHorizontal: 20,
    paddingVertical: 25,
    alignItems: 'center',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
  },

  footerDescription: {
    color: COLORS.sand,
    fontSize: 9,
    textAlign: 'center',
    lineHeight: 16,
    marginTop: 14,
  },

  footerLinks: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 16,
    gap: 12,
  },

  footerLink: {
    color: COLORS.gold,
    fontSize: 10,
    fontWeight: '800',
  },

  footerSeparator: {
    color: COLORS.muted,
    fontSize: 10,
  },

  copyright: {
    color: COLORS.muted,
    fontSize: 9,
    textAlign: 'center',
    marginTop: 17,
  },
});
