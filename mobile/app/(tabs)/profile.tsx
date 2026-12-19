import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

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
  danger: '#A63D40',
  success: '#397653',
};

const API_BASE =
  process.env.EXPO_PUBLIC_API_BASE_URL ??
  'https://medorbits.in/api';

type UserProfile = {
  id: string;
  fullName: string;
  email: string;
  phone?: string;
  role?: string;
  avatarInitials: string;
  membership?: string;
  joinedAt?: string;
};

type ProfileStatistics = {
  applications: number;
  approved: number;
  pending: number;
};

type MenuItem = {
  id: string;
  title: string;
  subtitle: string;
  icon: string;
  route: string;
};

const ACCOUNT_MENU: MenuItem[] = [
  {
    id: 'personal',
    title: 'Personal information',
    subtitle: 'Manage your profile details',
    icon: '◉',
    route: '/profile/edit',
  },
  {
    id: 'applications',
    title: 'My applications',
    subtitle: 'Track admission applications',
    icon: '▤',
    route: '/applications',
  },
  {
    id: 'documents',
    title: 'My documents',
    subtitle: 'View your uploaded documents',
    icon: '▧',
    route: '/documents',
  },
];

const SERVICE_MENU: MenuItem[] = [
  {
    id: 'courses',
    title: 'Explore courses',
    subtitle: 'Discover education programmes',
    icon: '✦',
    route: '/courses',
  },
  {
    id: 'careers',
    title: 'Career services',
    subtitle: 'Jobs, internships and guidance',
    icon: '◇',
    route: '/careers',
  },
  {
    id: 'support',
    title: 'Help and support',
    subtitle: 'Get assistance from MedOrbits',
    icon: '?',
    route: '/support',
  },
];

const SETTINGS_MENU: MenuItem[] = [
  {
    id: 'settings',
    title: 'App settings',
    subtitle: 'Preferences and notifications',
    icon: '⚙',
    route: '/settings',
  },
  {
    id: 'security',
    title: 'Security',
    subtitle: 'Password and account protection',
    icon: '◆',
    route: '/settings/security',
  },
  {
    id: 'privacy',
    title: 'Privacy policy',
    subtitle: 'Understand how your data is handled',
    icon: '◈',
    route: '/legal/privacy',
  },
];

function getInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');
}

function ProfileMenuItem({
  item,
}: {
  item: MenuItem;
}) {
  return (
    <TouchableOpacity
      style={styles.menuItem}
      activeOpacity={0.75}
      onPress={() => router.push(item.route as never)}
      accessibilityRole="button"
      accessibilityLabel={`${item.title}. ${item.subtitle}`}
    >
      <View style={styles.menuIcon}>
        <Text style={styles.menuIconText}>{item.icon}</Text>
      </View>

      <View style={styles.menuContent}>
        <Text style={styles.menuTitle}>{item.title}</Text>
        <Text style={styles.menuSubtitle}>{item.subtitle}</Text>
      </View>

      <Text style={styles.menuArrow}>›</Text>
    </TouchableOpacity>
  );
}

function MenuSection({
  title,
  items,
}: {
  title: string;
  items: MenuItem[];
}) {
  return (
    <View style={styles.menuSection}>
      <Text style={styles.sectionHeading}>{title}</Text>

      <View style={styles.menuCard}>
        {items.map((item, index) => (
          <View key={item.id}>
            <ProfileMenuItem item={item} />

            {index !== items.length - 1 ? (
              <View style={styles.menuDivider} />
            ) : null}
          </View>
        ))}
      </View>
    </View>
  );
}

function StatCard({
  value,
  label,
  background,
}: {
  value: number;
  label: string;
  background: string;
}) {
  return (
    <View
      style={[
        styles.statCard,
        { backgroundColor: background },
      ]}
    >
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

export default function ProfileScreen() {
  const [profile, setProfile] = useState<UserProfile | null>(null);

  const [statistics, setStatistics] = useState<ProfileStatistics>({
    applications: 0,
    approved: 0,
    pending: 0,
  });

  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    async function loadProfile() {
      try {
        /*
         * Connect your centralized authenticated API client here.
         * These endpoints are proposed and must match your backend.
         */

        const [profileResponse, statsResponse] = await Promise.all([
          fetch(`${API_BASE}/users/me`, {
            headers: { Accept: 'application/json' },
          }),
          fetch(`${API_BASE}/applications/summary`, {
            headers: { Accept: 'application/json' },
          }),
        ]);

        if (!profileResponse.ok) {
          throw new Error('Unable to load your profile.');
        }

        const profileResult = await profileResponse.json();
        const statsResult = statsResponse.ok
          ? await statsResponse.json()
          : null;

        if (!active) return;

        const user =
          profileResult?.data?.user ??
          profileResult?.data ??
          profileResult?.user ??
          profileResult;

        const fullName = String(
          user?.fullName ?? user?.name ?? 'MedOrbits Member'
        );

        setProfile({
          id: String(user?.id ?? ''),
          fullName,
          email: String(user?.email ?? ''),
          phone: user?.phone ? String(user.phone) : undefined,
          role: user?.role ? String(user.role) : 'Student',
          avatarInitials: getInitials(fullName) || 'M',
          membership: user?.membership
            ? String(user.membership)
            : 'Member',
          joinedAt: user?.createdAt
            ? String(user.createdAt)
            : undefined,
        });

        const summary =
          statsResult?.data ?? statsResult?.summary ?? statsResult;

        if (summary && typeof summary === 'object') {
          setStatistics({
            applications: Number(summary.total ?? summary.applications ?? 0),
            approved: Number(summary.approved ?? 0),
            pending: Number(summary.pending ?? 0),
          });
        }
      } catch (error) {
        if (active) {
          Alert.alert(
            'Profile unavailable',
            error instanceof Error
              ? error.message
              : 'Unable to load profile information.'
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadProfile();

    return () => {
      active = false;
    };
  }, []);

  const confirmLogout = () => {
    Alert.alert(
      'Sign out',
      'Are you sure you want to sign out of MedOrbits Global?',
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Sign out',
          style: 'destructive',
          onPress: async () => {
            /*
             * Before production:
             * - Call the backend logout endpoint.
             * - Revoke the refresh token.
             * - Delete tokens from native secure storage.
             * - Clear user-specific state and cached data.
             *
             * Do not treat navigation as session invalidation.
             */
            router.replace('/(auth)/login');
          },
        },
      ]
    );
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <StatusBar style="light" />
        <ActivityIndicator size="large" color={COLORS.gold} />
        <Text style={styles.loadingText}>
          Loading your profile...
        </Text>
      </View>
    );
  }

  const displayName = profile?.fullName ?? 'MedOrbits Member';

  return (
    <View style={styles.container}>
      <StatusBar style="light" />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Header */}

        <View style={styles.header}>
          <View style={styles.headerTop}>
            <View>
              <Text style={styles.headerEyebrow}>
                MEDORBITS GLOBAL
              </Text>

              <Text style={styles.headerTitle}>
                My Profile
              </Text>
            </View>

            <TouchableOpacity
              style={styles.settingsButton}
              onPress={() => router.push('/settings' as never)}
              accessibilityRole="button"
              accessibilityLabel="Open settings"
            >
              <Text style={styles.settingsIcon}>⚙</Text>
            </TouchableOpacity>
          </View>

          {/* Profile card */}

          <View style={styles.profileCard}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {profile?.avatarInitials ?? 'M'}
              </Text>
            </View>

            <View style={styles.profileInfo}>
              <Text style={styles.profileName}>
                {displayName}
              </Text>

              <Text style={styles.profileRole}>
                {profile?.role ?? 'Student'}
              </Text>

              <Text style={styles.profileEmail}>
                {profile?.email ?? 'Email not available'}
              </Text>

              {profile?.phone ? (
                <Text style={styles.profilePhone}>
                  {profile.phone}
                </Text>
              ) : null}
            </View>

            <TouchableOpacity
              style={styles.editButton}
              onPress={() => router.push('/profile/edit' as never)}
              accessibilityRole="button"
              accessibilityLabel="Edit profile"
            >
              <Text style={styles.editButtonText}>Edit</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Statistics */}

        <View style={styles.statisticsSection}>
          <Text style={styles.sectionHeading}>
            APPLICATION OVERVIEW
          </Text>

          <View style={styles.statisticsRow}>
            <StatCard
              value={statistics.applications}
              label="Total"
              background={COLORS.sage}
            />

            <StatCard
              value={statistics.approved}
              label="Approved"
              background={COLORS.peach}
            />

            <StatCard
              value={statistics.pending}
              label="Pending"
              background={COLORS.lavender}
            />
          </View>

          <TouchableOpacity
            style={styles.viewApplicationsButton}
            onPress={() => router.push('/applications' as never)}
          >
            <Text style={styles.viewApplicationsText}>
              View all applications →
            </Text>
          </TouchableOpacity>
        </View>

        {/* Account */}

        <MenuSection
          title="MY ACCOUNT"
          items={ACCOUNT_MENU}
        />

        {/* Services */}

        <MenuSection
          title="STUDENT SERVICES"
          items={SERVICE_MENU}
        />

        {/* Settings */}

        <MenuSection
          title="PREFERENCES & SECURITY"
          items={SETTINGS_MENU}
        />

        {/* Help card */}

        <View style={styles.helpCard}>
          <View style={styles.helpIcon}>
            <Text style={styles.helpIconText}>?</Text>
          </View>

          <View style={styles.helpContent}>
            <Text style={styles.helpTitle}>
              Need assistance?
            </Text>

            <Text style={styles.helpDescription}>
              Our support team is here to help you.
            </Text>

            <TouchableOpacity
              onPress={() => router.push('/support' as never)}
            >
              <Text style={styles.helpLink}>
                Contact MedOrbits →
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Sign out */}

        <TouchableOpacity
          style={styles.logoutButton}
          onPress={confirmLogout}
          activeOpacity={0.8}
        >
          <Text style={styles.logoutIcon}>↪</Text>
          <Text style={styles.logoutText}>Sign out</Text>
        </TouchableOpacity>

        {/* Footer */}

        <View style={styles.footer}>
          <Text style={styles.footerBrand}>
            MedOrbits Global
          </Text>

          <Text style={styles.footerVersion}>
            Version 3.2.2
          </Text>

          <Text style={styles.footerDescription}>
            Education · Admissions · Careers
          </Text>

          <Text style={styles.footerCopyright}>
            © {new Date().getFullYear()} MedOrbits Global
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

  loadingContainer: {
    flex: 1,
    backgroundColor: COLORS.forest,
    justifyContent: 'center',
    alignItems: 'center',
  },

  loadingText: {
    color: COLORS.cream,
    fontSize: 12,
    marginTop: 13,
  },

  scrollContent: {
    paddingBottom: 30,
  },

  header: {
    backgroundColor: COLORS.forest,
    paddingTop: 24,
    paddingHorizontal: 19,
    paddingBottom: 26,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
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
    letterSpacing: 1.5,
  },

  headerTitle: {
    color: COLORS.cream,
    fontSize: 25,
    fontWeight: '900',
    marginTop: 7,
  },

  settingsButton: {
    width: 41,
    height: 41,
    borderRadius: 13,
    backgroundColor: COLORS.forestLight,
    borderWidth: 1,
    borderColor: `${COLORS.gold}55`,
    justifyContent: 'center',
    alignItems: 'center',
  },

  settingsIcon: {
    color: COLORS.gold,
    fontSize: 20,
  },

  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.forestLight,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: `${COLORS.gold}65`,
    padding: 15,
    marginTop: 22,
  },

  avatar: {
    width: 55,
    height: 55,
    borderRadius: 18,
    backgroundColor: COLORS.gold,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },

  avatarText: {
    color: COLORS.forest,
    fontSize: 21,
    fontWeight: '900',
  },

  profileInfo: {
    flex: 1,
    minWidth: 0,
  },

  profileName: {
    color: COLORS.cream,
    fontSize: 14,
    fontWeight: '900',
  },

  profileRole: {
    color: COLORS.gold,
    fontSize: 10,
    fontWeight: '800',
    marginTop: 4,
  },

  profileEmail: {
    color: COLORS.sand,
    fontSize: 9,
    marginTop: 5,
  },

  profilePhone: {
    color: COLORS.sand,
    fontSize: 9,
    marginTop: 4,
  },

  editButton: {
    borderWidth: 1,
    borderColor: COLORS.gold,
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginLeft: 6,
  },

  editButtonText: {
    color: COLORS.gold,
    fontSize: 10,
    fontWeight: '900',
  },

  statisticsSection: {
    paddingHorizontal: 18,
    marginTop: 24,
  },

  sectionHeading: {
    color: COLORS.forestLight,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.3,
    marginBottom: 11,
  },

  statisticsRow: {
    flexDirection: 'row',
    gap: 10,
  },

  statCard: {
    flex: 1,
    minHeight: 83,
    borderRadius: 14,
    padding: 12,
    justifyContent: 'center',
  },

  statValue: {
    color: COLORS.forest,
    fontSize: 23,
    fontWeight: '900',
  },

  statLabel: {
    color: COLORS.forestLight,
    fontSize: 9,
    fontWeight: '700',
    marginTop: 5,
  },

  viewApplicationsButton: {
    alignItems: 'flex-end',
    paddingTop: 12,
    paddingBottom: 3,
  },

  viewApplicationsText: {
    color: COLORS.success,
    fontSize: 10,
    fontWeight: '900',
  },

  menuSection: {
    paddingHorizontal: 18,
    marginTop: 24,
  },

  menuCard: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.sand,
    borderRadius: 15,
    paddingHorizontal: 13,
  },

  menuItem: {
    minHeight: 69,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
  },

  menuIcon: {
    width: 37,
    height: 37,
    borderRadius: 11,
    backgroundColor: COLORS.sand,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 11,
  },

  menuIconText: {
    color: COLORS.forest,
    fontSize: 17,
    fontWeight: '900',
  },

  menuContent: {
    flex: 1,
  },

  menuTitle: {
    color: COLORS.forest,
    fontSize: 11,
    fontWeight: '900',
  },

  menuSubtitle: {
    color: COLORS.muted,
    fontSize: 9,
    marginTop: 5,
  },

  menuArrow: {
    color: COLORS.forest,
    fontSize: 23,
    paddingLeft: 9,
  },

  menuDivider: {
    height: 1,
    backgroundColor: COLORS.sand,
  },

  helpCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.peach,
    borderRadius: 15,
    marginHorizontal: 18,
    marginTop: 25,
    padding: 16,
  },

  helpIcon: {
    width: 41,
    height: 41,
    borderRadius: 13,
    backgroundColor: COLORS.forest,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 13,
  },

  helpIconText: {
    color: COLORS.gold,
    fontSize: 19,
    fontWeight: '900',
  },

  helpContent: {
    flex: 1,
  },

  helpTitle: {
    color: COLORS.forest,
    fontSize: 13,
    fontWeight: '900',
  },

  helpDescription: {
    color: COLORS.forestLight,
    fontSize: 10,
    marginTop: 5,
  },

  helpLink: {
    color: COLORS.forest,
    fontSize: 10,
    fontWeight: '900',
    marginTop: 9,
  },

  logoutButton: {
    minHeight: 49,
    borderWidth: 1,
    borderColor: COLORS.danger,
    borderRadius: 12,
    marginHorizontal: 18,
    marginTop: 23,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
  },

  logoutIcon: {
    color: COLORS.danger,
    fontSize: 18,
  },

  logoutText: {
    color: COLORS.danger,
    fontSize: 12,
    fontWeight: '900',
  },

  footer: {
    alignItems: 'center',
    marginTop: 26,
  },

  footerBrand: {
    color: COLORS.forest,
    fontSize: 13,
    fontWeight: '900',
  },

  footerVersion: {
    color: COLORS.muted,
    fontSize: 9,
    marginTop: 5,
  },

  footerDescription: {
    color: COLORS.muted,
    fontSize: 9,
    marginTop: 6,
  },

  footerCopyright: {
    color: COLORS.muted,
    fontSize: 9,
    marginTop: 8,
  },
});
