import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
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
  blue: '#DCE6EA',
  success: '#397653',
  warning: '#A87528',
  danger: '#A63D40',
};

const API_BASE =
  process.env.EXPO_PUBLIC_API_BASE_URL ??
  'https://medorbits.in/api';

type DashboardUser = {
  fullName: string;
  email?: string;
};

type DashboardStats = {
  applications: number;
  approved: number;
  pending: number;
};

type RecentActivity = {
  id: string;
  title: string;
  description: string;
  date?: string;
  status?: string;
};

type QuickAction = {
  id: string;
  title: string;
  description: string;
  icon: string;
  background: string;
  route: string;
};

const QUICK_ACTIONS: QuickAction[] = [
  {
    id: 'admissions',
    title: 'Admissions',
    description: 'Explore programmes',
    icon: '✚',
    background: COLORS.sage,
    route: '/admissions',
  },
  {
    id: 'courses',
    title: 'Courses',
    description: 'Find your course',
    icon: '▤',
    background: COLORS.peach,
    route: '/courses',
  },
  {
    id: 'applications',
    title: 'Applications',
    description: 'Track applications',
    icon: '▣',
    background: COLORS.lavender,
    route: '/applications',
  },
  {
    id: 'careers',
    title: 'Careers',
    description: 'Explore opportunities',
    icon: '◇',
    background: COLORS.blue,
    route: '/careers',
  },
];

function getGreeting() {
  const hour = new Date().getHours();

  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function getFirstName(name: string) {
  return name.trim().split(/\s+/)[0] || 'Student';
}

function formatDate(value?: string) {
  if (!value) return '';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return '';

  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function SectionHeader({
  title,
  action,
  onAction,
}: {
  title: string;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{title}</Text>

      {action && onAction ? (
        <TouchableOpacity onPress={onAction}>
          <Text style={styles.sectionAction}>{action} →</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

function QuickActionCard({
  item,
}: {
  item: QuickAction;
}) {
  return (
    <TouchableOpacity
      style={[
        styles.quickActionCard,
        { backgroundColor: item.background },
      ]}
      activeOpacity={0.8}
      onPress={() => router.push(item.route as never)}
      accessibilityRole="button"
      accessibilityLabel={`${item.title}: ${item.description}`}
    >
      <View style={styles.quickActionTop}>
        <View style={styles.quickActionIcon}>
          <Text style={styles.quickActionIconText}>
            {item.icon}
          </Text>
        </View>

        <Text style={styles.quickActionArrow}>↗</Text>
      </View>

      <Text style={styles.quickActionTitle}>{item.title}</Text>

      <Text style={styles.quickActionDescription}>
        {item.description}
      </Text>
    </TouchableOpacity>
  );
}

function StatCard({
  title,
  value,
  background,
}: {
  title: string;
  value: number;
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
      <Text style={styles.statTitle}>{title}</Text>
    </View>
  );
}

export default function DashboardScreen() {
  const [user, setUser] = useState<DashboardUser>({
    fullName: 'Student',
  });

  const [stats, setStats] = useState<DashboardStats>({
    applications: 0,
    approved: 0,
    pending: 0,
  });

  const [activities, setActivities] = useState<RecentActivity[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [dashboardError, setDashboardError] = useState('');

  const loadDashboard = useCallback(async () => {
    try {
      setDashboardError('');

      /*
       * Replace these requests with the centralized authenticated
       * MedOrbits API client before production.
       *
       * These endpoint contracts are assumptions and must match
       * the backend controllers and response schemas.
       */

      const [profileResponse, statsResponse, activityResponse] =
        await Promise.all([
          fetch(`${API_BASE}/users/me`, {
            headers: { Accept: 'application/json' },
          }),
          fetch(`${API_BASE}/applications/summary`, {
            headers: { Accept: 'application/json' },
          }),
          fetch(`${API_BASE}/users/me/activity`, {
            headers: { Accept: 'application/json' },
          }),
        ]);

      if (!profileResponse.ok) {
        throw new Error('Unable to load your account information.');
      }

      const profileResult = await profileResponse.json();

      const statsResult = statsResponse.ok
        ? await statsResponse.json()
        : null;

      const activityResult = activityResponse.ok
        ? await activityResponse.json()
        : null;

      const profileData =
        profileResult?.data?.user ??
        profileResult?.data ??
        profileResult?.user ??
        profileResult;

      const statsData =
        statsResult?.data ??
        statsResult?.summary ??
        statsResult;

      const activityData =
        activityResult?.data?.activities ??
        activityResult?.data ??
        activityResult?.activities ??
        [];

      setUser({
        fullName: String(
          profileData?.fullName ??
          profileData?.name ??
          'Student'
        ),
        email: profileData?.email
          ? String(profileData.email)
          : undefined,
      });

      if (statsData && typeof statsData === 'object') {
        setStats({
          applications: Number(
            statsData.total ?? statsData.applications ?? 0
          ),
          approved: Number(statsData.approved ?? 0),
          pending: Number(statsData.pending ?? 0),
        });
      }

      if (Array.isArray(activityData)) {
        setActivities(
          activityData.slice(0, 4).map((item, index) => ({
            id: String(item.id ?? index),
            title: String(item.title ?? 'Account activity'),
            description: String(item.description ?? ''),
            date: item.createdAt
              ? String(item.createdAt)
              : item.date
                ? String(item.date)
                : undefined,
            status: item.status
              ? String(item.status)
              : undefined,
          }))
        );
      }
    } catch (error) {
      setDashboardError(
        error instanceof Error
          ? error.message
          : 'Unable to load dashboard information.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    void loadDashboard();
  }, [loadDashboard]);

  const firstName = getFirstName(user.fullName);

  return (
    <View style={styles.container}>
      <StatusBar
        barStyle="light-content"
        backgroundColor={COLORS.forest}
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={COLORS.forest}
          />
        }
      >
        {/* Header */}

        <View style={styles.header}>
          <View style={styles.headerTop}>
            <View style={styles.brandRow}>
              <View style={styles.brandIcon}>
                <Text style={styles.brandIconText}>M</Text>
              </View>

              <View>
                <Text style={styles.brandName}>MedOrbits</Text>
                <Text style={styles.brandSubtitle}>GLOBAL</Text>
              </View>
            </View>

            <TouchableOpacity
              style={styles.profileButton}
              onPress={() => router.push('/profile' as never)}
              accessibilityRole="button"
              accessibilityLabel="Open profile"
            >
              <Text style={styles.profileButtonText}>
                {firstName.charAt(0).toUpperCase()}
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.welcomeSection}>
            <Text style={styles.greeting}>
              {getGreeting()},
            </Text>

            <Text style={styles.userName}>
              {firstName} 👋
            </Text>

            <Text style={styles.welcomeDescription}>
              Your education and career journey starts here.
              Let's make progress today.
            </Text>
          </View>

          <View style={styles.headerDecoration}>
            <View style={styles.decorationCircle} />
            <View style={styles.decorationCircleInner} />
          </View>
        </View>

        {/* Error notice */}

        {dashboardError ? (
          <View style={styles.errorNotice}>
            <Text style={styles.errorText}>
              {dashboardError}
            </Text>

            <TouchableOpacity onPress={onRefresh}>
              <Text style={styles.retryText}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {/* Application overview */}

        <View style={styles.statisticsSection}>
          <SectionHeader
            title="Application overview"
            action="View all"
            onAction={() => router.push('/applications' as never)}
          />

          {loading ? (
            <View style={styles.inlineLoading}>
              <ActivityIndicator color={COLORS.forest} />
              <Text style={styles.inlineLoadingText}>
                Loading your application summary...
              </Text>
            </View>
          ) : (
            <View style={styles.statisticsRow}>
              <StatCard
                title="Total"
                value={stats.applications}
                background={COLORS.sage}
              />

              <StatCard
                title="Approved"
                value={stats.approved}
                background={COLORS.peach}
              />

              <StatCard
                title="Pending"
                value={stats.pending}
                background={COLORS.lavender}
              />
            </View>
          )}
        </View>

        {/* Quick actions */}

        <View style={styles.section}>
          <SectionHeader title="Quick access" />

          <Text style={styles.sectionDescription}>
            Everything you need, in one place.
          </Text>

          <View style={styles.quickActionGrid}>
            {QUICK_ACTIONS.map((item) => (
              <QuickActionCard
                key={item.id}
                item={item}
              />
            ))}
          </View>
        </View>

        {/* Admission feature */}

        <View style={styles.admissionBanner}>
          <Text style={styles.bannerEyebrow}>
            ADMISSION GUIDANCE
          </Text>

          <Text style={styles.bannerTitle}>
            Find the right course for your future.
          </Text>

          <Text style={styles.bannerDescription}>
            Explore MBBS, BDS, AYUSH, nursing and allied
            healthcare programmes.
          </Text>

          <TouchableOpacity
            style={styles.bannerButton}
            onPress={() => router.push('/admissions' as never)}
          >
            <Text style={styles.bannerButtonText}>
              Explore admissions
            </Text>

            <Text style={styles.bannerButtonArrow}>→</Text>
          </TouchableOpacity>
        </View>

        {/* Career feature */}

        <View style={styles.careerCard}>
          <View style={styles.careerIcon}>
            <Text style={styles.careerIconText}>◇</Text>
          </View>

          <View style={styles.careerContent}>
            <Text style={styles.careerTitle}>
              Build your career
            </Text>

            <Text style={styles.careerDescription}>
              Discover job assistance, internships, recruitment
              and career guidance services.
            </Text>

            <TouchableOpacity
              onPress={() => router.push('/careers' as never)}
            >
              <Text style={styles.careerLink}>
                Explore careers →
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Recent activity */}

        <View style={styles.section}>
          <SectionHeader
            title="Recent activity"
            action="Applications"
            onAction={() => router.push('/applications' as never)}
          />

          <View style={styles.activityCard}>
            {loading ? (
              <View style={styles.activityEmpty}>
                <ActivityIndicator color={COLORS.forest} />
              </View>
            ) : activities.length === 0 ? (
              <View style={styles.activityEmpty}>
                <Text style={styles.activityEmptyIcon}>▤</Text>

                <Text style={styles.activityEmptyTitle}>
                  No recent activity
                </Text>

                <Text style={styles.activityEmptyDescription}>
                  Your application and account updates will
                  appear here.
                </Text>
              </View>
            ) : (
              activities.map((activity, index) => (
                <View
                  key={activity.id}
                  style={[
                    styles.activityRow,
                    index === activities.length - 1 &&
                      styles.lastActivityRow,
                  ]}
                >
                  <View style={styles.activityDot} />

                  <View style={styles.activityContent}>
                    <Text style={styles.activityTitle}>
                      {activity.title}
                    </Text>

                    {activity.description ? (
                      <Text style={styles.activityDescription}>
                        {activity.description}
                      </Text>
                    ) : null}

                    {activity.date ? (
                      <Text style={styles.activityDate}>
                        {formatDate(activity.date)}
                      </Text>
                    ) : null}
                  </View>
                </View>
              ))
            )}
          </View>
        </View>

        {/* Support */}

        <View style={styles.supportCard}>
          <View style={styles.supportIcon}>
            <Text style={styles.supportIconText}>?</Text>
          </View>

          <Text style={styles.supportTitle}>
            Need help with your journey?
          </Text>

          <Text style={styles.supportDescription}>
            Get assistance with admissions, applications and
            student services.
          </Text>

          <TouchableOpacity
            style={styles.supportButton}
            onPress={() => router.push('/support' as never)}
          >
            <Text style={styles.supportButtonText}>
              Contact support
            </Text>
          </TouchableOpacity>
        </View>

        {/* Footer */}

        <View style={styles.footer}>
          <Text style={styles.footerBrand}>
            MedOrbits Global
          </Text>

          <Text style={styles.footerDescription}>
            Education · Admissions · Student Services · Careers
          </Text>

          <Text style={styles.footerVersion}>
            Version 3.2.2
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

  scrollContent: {
    paddingBottom: 30,
  },

  header: {
    backgroundColor: COLORS.forest,
    paddingTop: 22,
    paddingHorizontal: 20,
    paddingBottom: 30,
    borderBottomLeftRadius: 25,
    borderBottomRightRadius: 25,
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
    width: 39,
    height: 39,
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
    fontSize: 15,
    fontWeight: '900',
  },

  brandSubtitle: {
    color: COLORS.gold,
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 2.4,
    marginTop: 3,
  },

  profileButton: {
    width: 39,
    height: 39,
    borderRadius: 13,
    backgroundColor: COLORS.forestLight,
    borderWidth: 1,
    borderColor: COLORS.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },

  profileButtonText: {
    color: COLORS.gold,
    fontSize: 17,
    fontWeight: '900',
  },

  welcomeSection: {
    marginTop: 30,
    zIndex: 2,
  },

  greeting: {
    color: COLORS.gold,
    fontSize: 13,
    fontWeight: '700',
  },

  userName: {
    color: COLORS.cream,
    fontSize: 29,
    fontWeight: '900',
    marginTop: 4,
  },

  welcomeDescription: {
    color: COLORS.sand,
    fontSize: 11,
    lineHeight: 18,
    marginTop: 10,
    maxWidth: 290,
  },

  headerDecoration: {
    position: 'absolute',
    right: -65,
    bottom: -95,
    width: 200,
    height: 200,
  },

  decorationCircle: {
    width: 190,
    height: 190,
    borderRadius: 95,
    borderWidth: 1,
    borderColor: `${COLORS.gold}35`,
  },

  decorationCircleInner: {
    position: 'absolute',
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 1,
    borderColor: `${COLORS.gold}35`,
    top: 35,
    left: 35,
  },

  errorNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.peach,
    marginHorizontal: 18,
    marginTop: 15,
    padding: 12,
    borderRadius: 11,
    gap: 10,
  },

  errorText: {
    flex: 1,
    color: COLORS.danger,
    fontSize: 10,
    lineHeight: 16,
  },

  retryText: {
    color: COLORS.forest,
    fontSize: 10,
    fontWeight: '900',
  },

  statisticsSection: {
    paddingHorizontal: 18,
    marginTop: 24,
  },

  section: {
    paddingHorizontal: 18,
    marginTop: 26,
  },

  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },

  sectionTitle: {
    color: COLORS.forest,
    fontSize: 16,
    fontWeight: '900',
  },

  sectionAction: {
    color: COLORS.forestLight,
    fontSize: 10,
    fontWeight: '900',
  },

  sectionDescription: {
    color: COLORS.muted,
    fontSize: 10,
    marginTop: -5,
    marginBottom: 13,
  },

  inlineLoading: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.card,
    borderRadius: 13,
    padding: 18,
    gap: 11,
  },

  inlineLoadingText: {
    color: COLORS.muted,
    fontSize: 10,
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
    fontSize: 24,
    fontWeight: '900',
  },

  statTitle: {
    color: COLORS.forestLight,
    fontSize: 9,
    fontWeight: '800',
    marginTop: 5,
  },

  quickActionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 12,
  },

  quickActionCard: {
    width: '48%',
    minHeight: 128,
    borderRadius: 15,
    padding: 13,
    justifyContent: 'space-between',
  },

  quickActionTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  quickActionIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: `${COLORS.forest}12`,
    alignItems: 'center',
    justifyContent: 'center',
  },

  quickActionIconText: {
    color: COLORS.forest,
    fontSize: 17,
    fontWeight: '900',
  },

  quickActionArrow: {
    color: COLORS.forest,
    fontSize: 17,
    fontWeight: '900',
  },

  quickActionTitle: {
    color: COLORS.forest,
    fontSize: 12,
    fontWeight: '900',
    marginTop: 12,
  },

  quickActionDescription: {
    color: COLORS.forestLight,
    fontSize: 9,
    marginTop: 5,
  },

  admissionBanner: {
    marginHorizontal: 18,
    marginTop: 26,
    padding: 19,
    borderRadius: 17,
    backgroundColor: COLORS.forest,
    borderWidth: 1,
    borderColor: COLORS.gold,
  },

  bannerEyebrow: {
    color: COLORS.gold,
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1.3,
  },

  bannerTitle: {
    color: COLORS.cream,
    fontSize: 19,
    fontWeight: '900',
    lineHeight: 26,
    marginTop: 11,
  },

  bannerDescription: {
    color: COLORS.sand,
    fontSize: 10,
    lineHeight: 17,
    marginTop: 8,
  },

  bannerButton: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.gold,
    borderRadius: 10,
    paddingHorizontal: 13,
    paddingVertical: 11,
    marginTop: 16,
  },

  bannerButtonText: {
    color: COLORS.forest,
    fontSize: 10,
    fontWeight: '900',
  },

  bannerButtonArrow: {
    color: COLORS.forest,
    fontSize: 15,
    fontWeight: '900',
    marginLeft: 9,
  },

  careerCard: {
    flexDirection: 'row',
    backgroundColor: COLORS.lavender,
    marginHorizontal: 18,
    marginTop: 15,
    borderRadius: 16,
    padding: 16,
  },

  careerIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: `${COLORS.forest}12`,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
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
    fontSize: 13,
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

  activityCard: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.sand,
    borderRadius: 15,
    paddingHorizontal: 15,
  },

  activityEmpty: {
    alignItems: 'center',
    paddingVertical: 24,
  },

  activityEmptyIcon: {
    color: COLORS.forest,
    fontSize: 25,
  },

  activityEmptyTitle: {
    color: COLORS.forest,
    fontSize: 12,
    fontWeight: '900',
    marginTop: 9,
  },

  activityEmptyDescription: {
    color: COLORS.muted,
    fontSize: 10,
    lineHeight: 16,
    textAlign: 'center',
    marginTop: 6,
  },

  activityRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.sand,
  },

  lastActivityRow: {
    borderBottomWidth: 0,
  },

  activityDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: COLORS.gold,
    marginTop: 4,
    marginRight: 11,
  },

  activityContent: {
    flex: 1,
  },

  activityTitle: {
    color: COLORS.forest,
    fontSize: 11,
    fontWeight: '900',
  },

  activityDescription: {
    color: COLORS.muted,
    fontSize: 9,
    lineHeight: 15,
    marginTop: 5,
  },

  activityDate: {
    color: COLORS.warning,
    fontSize: 9,
    fontWeight: '800',
    marginTop: 5,
  },

  supportCard: {
    alignItems: 'center',
    backgroundColor: COLORS.peach,
    marginHorizontal: 18,
    marginTop: 25,
    borderRadius: 16,
    padding: 19,
  },

  supportIcon: {
    width: 37,
    height: 37,
    borderRadius: 12,
    backgroundColor: COLORS.forest,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 11,
  },

  supportIconText: {
    color: COLORS.gold,
    fontSize: 18,
    fontWeight: '900',
  },

  supportTitle: {
    color: COLORS.forest,
    fontSize: 14,
    fontWeight: '900',
    textAlign: 'center',
  },

  supportDescription: {
    color: COLORS.forestLight,
    fontSize: 10,
    lineHeight: 17,
    textAlign: 'center',
    marginTop: 7,
  },

  supportButton: {
    backgroundColor: COLORS.forest,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 10,
    marginTop: 14,
  },

  supportButtonText: {
    color: COLORS.gold,
    fontSize: 10,
    fontWeight: '900',
  },

  footer: {
    alignItems: 'center',
    paddingHorizontal: 20,
    marginTop: 27,
  },

  footerBrand: {
    color: COLORS.forest,
    fontSize: 13,
    fontWeight: '900',
  },

  footerDescription: {
    color: COLORS.muted,
    fontSize: 9,
    textAlign: 'center',
    marginTop: 6,
  },

  footerVersion: {
    color: COLORS.muted,
    fontSize: 9,
    marginTop: 8,
  },
});
