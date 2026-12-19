import React, { useMemo, useState } from 'react';
import {
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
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
  danger: '#A63D40',
};

type AdmissionCategory = {
  id: string;
  title: string;
  description: string;
  icon: string;
  background: string;
  route: string;
};

type AdmissionResource = {
  id: string;
  title: string;
  description: string;
  icon: string;
  route: string;
};

const CATEGORIES: AdmissionCategory[] = [
  {
    id: 'mbbs',
    title: 'MBBS',
    description: 'Bachelor of Medicine and Bachelor of Surgery',
    icon: '✚',
    background: COLORS.sage,
    route: '/courses/mbbs',
  },
  {
    id: 'bds',
    title: 'BDS',
    description: 'Bachelor of Dental Surgery',
    icon: '◇',
    background: COLORS.peach,
    route: '/courses/bds',
  },
  {
    id: 'ayush',
    title: 'AYUSH',
    description: 'BAMS, BHMS, BUMS and other programmes',
    icon: '❀',
    background: COLORS.lavender,
    route: '/courses/ayush',
  },
  {
    id: 'paramedical',
    title: 'Paramedical',
    description: 'Allied health and paramedical programmes',
    icon: '⚕',
    background: COLORS.blue,
    route: '/courses/paramedical',
  },
  {
    id: 'nursing',
    title: 'Nursing',
    description: 'Nursing education and programmes',
    icon: '♡',
    background: COLORS.sage,
    route: '/courses/nursing',
  },
  {
    id: 'other',
    title: 'Other courses',
    description: 'Explore additional healthcare programmes',
    icon: '▤',
    background: COLORS.sand,
    route: '/courses',
  },
];

const RESOURCES: AdmissionResource[] = [
  {
    id: 'eligibility',
    title: 'Eligibility requirements',
    description: 'Understand academic and entrance requirements.',
    icon: '✓',
    route: '/admissions/eligibility',
  },
  {
    id: 'exams',
    title: 'Entrance examinations',
    description: 'Explore examination information and preparation.',
    icon: '▤',
    route: '/admissions/exams',
  },
  {
    id: 'counselling',
    title: 'Counselling guidance',
    description: 'Understand counselling processes and choices.',
    icon: '◎',
    route: '/admissions/counselling',
  },
  {
    id: 'documents',
    title: 'Required documents',
    description: 'Prepare your admission document checklist.',
    icon: '▧',
    route: '/admissions/documents',
  },
];

function SectionHeading({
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

function CategoryCard({
  item,
}: {
  item: AdmissionCategory;
}) {
  return (
    <TouchableOpacity
      style={[
        styles.categoryCard,
        { backgroundColor: item.background },
      ]}
      activeOpacity={0.8}
      onPress={() => router.push(item.route as never)}
      accessibilityRole="button"
      accessibilityLabel={`${item.title}: ${item.description}`}
    >
      <View style={styles.categoryTop}>
        <View style={styles.categoryIcon}>
          <Text style={styles.categoryIconText}>{item.icon}</Text>
        </View>

        <Text style={styles.categoryArrow}>↗</Text>
      </View>

      <Text style={styles.categoryTitle}>{item.title}</Text>

      <Text style={styles.categoryDescription}>
        {item.description}
      </Text>
    </TouchableOpacity>
  );
}

export default function AdmissionsScreen() {
  const [search, setSearch] = useState('');

  const filteredCategories = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) return CATEGORIES;

    return CATEGORIES.filter((item) =>
      `${item.title} ${item.description}`
        .toLowerCase()
        .includes(query)
    );
  }, [search]);

  return (
    <View style={styles.container}>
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
                MEDORBITS GLOBAL
              </Text>

              <Text style={styles.headerTitle}>
                Admissions
              </Text>
            </View>

            <TouchableOpacity
              style={styles.headerIcon}
              onPress={() => router.push('/settings')}
              accessibilityRole="button"
              accessibilityLabel="Open settings"
            >
              <Text style={styles.headerIconText}>⚙</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.headerDescription}>
            Explore academic opportunities and make informed
            admission decisions.
          </Text>

          <View style={styles.searchContainer}>
            <Text style={styles.searchIcon}>⌕</Text>

            <TextInput
              style={styles.searchInput}
              placeholder="Search courses or programmes"
              placeholderTextColor={COLORS.muted}
              value={search}
              onChangeText={setSearch}
              returnKeyType="search"
              accessibilityLabel="Search admission courses"
            />

            {search.length > 0 ? (
              <TouchableOpacity onPress={() => setSearch('')}>
                <Text style={styles.clearSearch}>×</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        {/* Quick actions */}

        <View style={styles.quickActions}>
          <TouchableOpacity
            style={styles.quickActionCard}
            onPress={() => router.push('/applications' as never)}
          >
            <View style={styles.quickIcon}>
              <Text style={styles.quickIconText}>▤</Text>
            </View>

            <Text style={styles.quickTitle}>My applications</Text>
            <Text style={styles.quickSubtitle}>
              Track your applications
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.quickActionCard}
            onPress={() => router.push('/support' as never)}
          >
            <View style={styles.quickIcon}>
              <Text style={styles.quickIconText}>◎</Text>
            </View>

            <Text style={styles.quickTitle}>Get guidance</Text>
            <Text style={styles.quickSubtitle}>
              Talk to our team
            </Text>
          </TouchableOpacity>
        </View>

        {/* Categories */}

        <View style={styles.section}>
          <SectionHeading
            title="Explore admission categories"
            action="All courses"
            onAction={() => router.push('/courses' as never)}
          />

          <Text style={styles.sectionDescription}>
            Browse programmes by qualification and healthcare
            discipline.
          </Text>

          {filteredCategories.length === 0 ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyTitle}>
                No matching courses
              </Text>

              <Text style={styles.emptyDescription}>
                Try another course name or clear your search.
              </Text>

              <TouchableOpacity onPress={() => setSearch('')}>
                <Text style={styles.clearLink}>Clear search</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.categoryGrid}>
              {filteredCategories.map((item) => (
                <CategoryCard key={item.id} item={item} />
              ))}
            </View>
          )}
        </View>

        {/* Admission guidance */}

        <View style={styles.guidanceCard}>
          <Text style={styles.guidanceEyebrow}>
            ADMISSION SUPPORT
          </Text>

          <Text style={styles.guidanceTitle}>
            Make your next academic move with clarity.
          </Text>

          <Text style={styles.guidanceDescription}>
            Get structured information about course eligibility,
            admission requirements, counselling and documentation.
          </Text>

          <TouchableOpacity
            style={styles.guidanceButton}
            onPress={() => router.push('/support' as never)}
          >
            <Text style={styles.guidanceButtonText}>
              Request admission guidance
            </Text>

            <Text style={styles.guidanceButtonArrow}>→</Text>
          </TouchableOpacity>
        </View>

        {/* Resources */}

        <View style={styles.section}>
          <SectionHeading title="Admission resources" />

          <Text style={styles.sectionDescription}>
            Important information to help you prepare for admission.
          </Text>

          <View style={styles.resourceList}>
            {RESOURCES.map((resource) => (
              <TouchableOpacity
                key={resource.id}
                style={styles.resourceRow}
                activeOpacity={0.75}
                onPress={() => router.push(resource.route as never)}
              >
                <View style={styles.resourceIcon}>
                  <Text style={styles.resourceIconText}>
                    {resource.icon}
                  </Text>
                </View>

                <View style={styles.resourceContent}>
                  <Text style={styles.resourceTitle}>
                    {resource.title}
                  </Text>

                  <Text style={styles.resourceDescription}>
                    {resource.description}
                  </Text>
                </View>

                <Text style={styles.resourceArrow}>›</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Application reminder */}

        <View style={styles.reminderCard}>
          <Text style={styles.reminderTitle}>
            Keep your admission documents ready.
          </Text>

          <Text style={styles.reminderDescription}>
            Review official eligibility rules and institutional
            requirements before submitting an application.
          </Text>

          <TouchableOpacity
            onPress={() =>
              router.push('/admissions/documents' as never)
            }
          >
            <Text style={styles.reminderLink}>
              View document checklist →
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

          <Text style={styles.footerDisclaimer}>
            Admission information is subject to official
            notifications, applicable regulations and institutional
            requirements. Verify details with the relevant authority.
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
    paddingBottom: 28,
  },

  header: {
    backgroundColor: COLORS.forest,
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 25,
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
    letterSpacing: 1.7,
  },

  headerTitle: {
    color: COLORS.cream,
    fontSize: 27,
    fontWeight: '900',
    marginTop: 7,
  },

  headerIcon: {
    width: 41,
    height: 41,
    borderRadius: 13,
    backgroundColor: COLORS.forestLight,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: `${COLORS.gold}55`,
  },

  headerIconText: {
    color: COLORS.gold,
    fontSize: 20,
  },

  headerDescription: {
    color: COLORS.sand,
    fontSize: 11,
    lineHeight: 19,
    marginTop: 13,
    maxWidth: 310,
  },

  searchContainer: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.cream,
    borderRadius: 12,
    paddingHorizontal: 13,
    marginTop: 20,
  },

  searchIcon: {
    color: COLORS.forest,
    fontSize: 25,
    marginRight: 9,
  },

  searchInput: {
    flex: 1,
    color: COLORS.forest,
    fontSize: 12,
    paddingVertical: 11,
  },

  clearSearch: {
    color: COLORS.forest,
    fontSize: 23,
    paddingHorizontal: 5,
  },

  quickActions: {
    flexDirection: 'row',
    paddingHorizontal: 18,
    gap: 12,
    marginTop: 19,
  },

  quickActionCard: {
    flex: 1,
    backgroundColor: COLORS.card,
    borderRadius: 15,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.sand,
  },

  quickIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: COLORS.sand,
    alignItems: 'center',
    justifyContent: 'center',
  },

  quickIconText: {
    color: COLORS.forest,
    fontSize: 17,
    fontWeight: '900',
  },

  quickTitle: {
    color: COLORS.forest,
    fontSize: 12,
    fontWeight: '900',
    marginTop: 12,
  },

  quickSubtitle: {
    color: COLORS.muted,
    fontSize: 9,
    lineHeight: 15,
    marginTop: 5,
  },

  section: {
    paddingHorizontal: 18,
    marginTop: 28,
  },

  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },

  sectionTitle: {
    flex: 1,
    color: COLORS.forest,
    fontSize: 17,
    fontWeight: '900',
  },

  sectionAction: {
    color: COLORS.forestLight,
    fontSize: 10,
    fontWeight: '900',
  },

  sectionDescription: {
    color: COLORS.muted,
    fontSize: 11,
    lineHeight: 18,
    marginTop: 7,
    marginBottom: 15,
  },

  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 12,
  },

  categoryCard: {
    width: '48%',
    minHeight: 145,
    borderRadius: 15,
    padding: 13,
    justifyContent: 'space-between',
  },

  categoryTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  categoryIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: `${COLORS.forest}12`,
    alignItems: 'center',
    justifyContent: 'center',
  },

  categoryIconText: {
    color: COLORS.forest,
    fontSize: 17,
    fontWeight: '900',
  },

  categoryArrow: {
    color: COLORS.forest,
    fontSize: 17,
    fontWeight: '900',
  },

  categoryTitle: {
    color: COLORS.forest,
    fontSize: 13,
    fontWeight: '900',
    marginTop: 13,
  },

  categoryDescription: {
    color: COLORS.forestLight,
    fontSize: 9,
    lineHeight: 15,
    marginTop: 5,
  },

  emptyState: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.sand,
    borderRadius: 15,
    padding: 20,
    alignItems: 'center',
  },

  emptyTitle: {
    color: COLORS.forest,
    fontSize: 13,
    fontWeight: '900',
  },

  emptyDescription: {
    color: COLORS.muted,
    fontSize: 11,
    textAlign: 'center',
    marginTop: 7,
  },

  clearLink: {
    color: COLORS.forestLight,
    fontSize: 11,
    fontWeight: '900',
    marginTop: 13,
  },

  guidanceCard: {
    marginHorizontal: 18,
    marginTop: 25,
    backgroundColor: COLORS.forest,
    borderWidth: 1,
    borderColor: COLORS.gold,
    borderRadius: 17,
    padding: 19,
  },

  guidanceEyebrow: {
    color: COLORS.gold,
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1.4,
  },

  guidanceTitle: {
    color: COLORS.cream,
    fontSize: 19,
    lineHeight: 26,
    fontWeight: '900',
    marginTop: 11,
  },

  guidanceDescription: {
    color: COLORS.sand,
    fontSize: 11,
    lineHeight: 18,
    marginTop: 9,
  },

  guidanceButton: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.gold,
    borderRadius: 10,
    paddingHorizontal: 13,
    paddingVertical: 11,
    marginTop: 16,
  },

  guidanceButtonText: {
    color: COLORS.forest,
    fontSize: 10,
    fontWeight: '900',
  },

  guidanceButtonArrow: {
    color: COLORS.forest,
    fontSize: 15,
    fontWeight: '900',
    marginLeft: 9,
  },

  resourceList: {
    backgroundColor: COLORS.card,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: COLORS.sand,
    paddingHorizontal: 14,
  },

  resourceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 75,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.sand,
    paddingVertical: 10,
  },

  resourceIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: COLORS.sand,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 11,
  },

  resourceIconText: {
    color: COLORS.forest,
    fontSize: 16,
    fontWeight: '900',
  },

  resourceContent: {
    flex: 1,
  },

  resourceTitle: {
    color: COLORS.forest,
    fontSize: 11,
    fontWeight: '900',
  },

  resourceDescription: {
    color: COLORS.muted,
    fontSize: 9,
    lineHeight: 15,
    marginTop: 5,
  },

  resourceArrow: {
    color: COLORS.forest,
    fontSize: 24,
    paddingLeft: 8,
  },

  reminderCard: {
    marginHorizontal: 18,
    marginTop: 23,
    backgroundColor: COLORS.peach,
    borderRadius: 15,
    padding: 17,
  },

  reminderTitle: {
    color: COLORS.forest,
    fontSize: 14,
    fontWeight: '900',
  },

  reminderDescription: {
    color: COLORS.forestLight,
    fontSize: 10,
    lineHeight: 17,
    marginTop: 7,
  },

  reminderLink: {
    color: COLORS.forest,
    fontSize: 10,
    fontWeight: '900',
    marginTop: 12,
  },

  footer: {
    alignItems: 'center',
    paddingHorizontal: 22,
    paddingTop: 27,
  },

  footerBrand: {
    color: COLORS.forest,
    fontSize: 14,
    fontWeight: '900',
  },

  footerDescription: {
    color: COLORS.muted,
    fontSize: 9,
    textAlign: 'center',
    marginTop: 7,
  },

  footerDisclaimer: {
    color: COLORS.muted,
    fontSize: 9,
    lineHeight: 15,
    textAlign: 'center',
    marginTop: 12,
  },
});
