import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router } from 'expo-router';

const COLORS = {
  forest: '#162D25',
  deepGreen: '#203B30',
  gold: '#D6B779',
  cream: '#F5EBD8',
  sand: '#E8DDC9',
  sage: '#DCE6D8',
  muted: '#77766C',
  text: '#26352E',
  border: '#E2D7C4',
  peach: '#F2DFD1',
  lavender: '#E8E1F0',
  blueGrey: '#DFE8EB',
  surface: '#FBF7EF',
  danger: '#A94D42',
};

type Opportunity = {
  id: string;
  title: string;
  organization: string;
  location: string;
  category: string;
  employmentType: string;
  experience: string;
  description: string;
  salary: string;
  featured?: boolean;
  remote?: boolean;
};

const OPPORTUNITIES: Opportunity[] = [
  {
    id: 'job-001',
    title: 'Medical Content Researcher',
    organization: 'MedOrbits Global',
    location: 'Noida, Uttar Pradesh',
    category: 'Healthcare',
    employmentType: 'Full-time',
    experience: '0–2 years',
    description: 'Research medical education, admission updates and healthcare information.',
    salary: 'As per company policy',
    featured: true,
  },
  {
    id: 'job-002',
    title: 'Student Counselling Executive',
    organization: 'MedOrbits Global',
    location: 'Noida, Uttar Pradesh',
    category: 'Counselling',
    employmentType: 'Full-time',
    experience: '0–3 years',
    description: 'Guide students through course selection and admission processes.',
    salary: 'As per company policy',
  },
  {
    id: 'job-003',
    title: 'Digital Marketing Associate',
    organization: 'MedOrbits Global',
    location: 'Remote',
    category: 'Marketing',
    employmentType: 'Full-time',
    experience: '1–3 years',
    description: 'Support digital campaigns, social media and content strategy.',
    salary: 'As per company policy',
    remote: true,
  },
  {
    id: 'job-004',
    title: 'Frontend Development Intern',
    organization: 'MedOrbits Global',
    location: 'Remote',
    category: 'Technology',
    employmentType: 'Internship',
    experience: 'Fresher',
    description: 'Work on responsive interfaces and web application features.',
    salary: 'Internship stipend',
    remote: true,
    featured: true,
  },
  {
    id: 'job-005',
    title: 'Healthcare Data Analyst',
    organization: 'Partner Opportunity',
    location: 'Gurugram, Haryana',
    category: 'Healthcare',
    employmentType: 'Full-time',
    experience: '1–3 years',
    description: 'Support healthcare data reporting and information analysis.',
    salary: 'See employer details',
  },
  {
    id: 'job-006',
    title: 'Admission Operations Intern',
    organization: 'MedOrbits Global',
    location: 'Noida, Uttar Pradesh',
    category: 'Administration',
    employmentType: 'Internship',
    experience: 'Fresher',
    description: 'Assist with student documentation and admission coordination.',
    salary: 'Internship stipend',
  },
];

const CATEGORIES = [
  'All',
  'Healthcare',
  'Counselling',
  'Technology',
  'Marketing',
  'Administration',
];

const EMPLOYMENT_TYPES = [
  'All',
  'Full-time',
  'Part-time',
  'Internship',
];

function OpportunityCard({
  item,
  saved,
  onSave,
  onPress,
}: {
  item: Opportunity;
  saved: boolean;
  onSave: () => void;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.jobCard,
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.jobTop}>
        <View style={styles.companyIcon}>
          <Text style={styles.companyIconText}>
            {item.category === 'Technology'
              ? '⌘'
              : item.category === 'Healthcare'
                ? '✚'
                : item.category === 'Marketing'
                  ? '◈'
                  : '▤'}
          </Text>
        </View>

        <View style={styles.jobHeading}>
          <Text style={styles.jobTitle}>{item.title}</Text>
          <Text style={styles.organization}>{item.organization}</Text>
        </View>

        <Pressable
          onPress={(event) => {
            event.stopPropagation();
            onSave();
          }}
          hitSlop={10}
          style={styles.saveButton}
        >
          <Text style={[styles.saveIcon, saved && styles.savedIcon]}>
            {saved ? '♥' : '♡'}
          </Text>
        </Pressable>
      </View>

      {item.featured && (
        <View style={styles.featuredBadge}>
          <Text style={styles.featuredText}>FEATURED OPPORTUNITY</Text>
        </View>
      )}

      <View style={styles.jobMeta}>
        <Text style={styles.metaText}>📍 {item.location}</Text>
        <Text style={styles.metaText}>◷ {item.employmentType}</Text>
        <Text style={styles.metaText}>▣ {item.experience}</Text>
      </View>

      <Text style={styles.jobDescription} numberOfLines={2}>
        {item.description}
      </Text>

      <View style={styles.jobFooter}>
        <View style={styles.salaryArea}>
          <Text style={styles.salaryLabel}>COMPENSATION</Text>
          <Text style={styles.salaryText}>{item.salary}</Text>
        </View>

        <View style={styles.viewDetails}>
          <Text style={styles.viewDetailsText}>Details →</Text>
        </View>
      </View>
    </Pressable>
  );
}

export default function CareersScreen() {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [employmentType, setEmploymentType] = useState('All');
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [showSavedOnly, setShowSavedOnly] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const filteredOpportunities = useMemo(() => {
    const query = search.trim().toLowerCase();

    return OPPORTUNITIES.filter((item) => {
      const matchesSearch =
        !query ||
        item.title.toLowerCase().includes(query) ||
        item.organization.toLowerCase().includes(query) ||
        item.location.toLowerCase().includes(query) ||
        item.category.toLowerCase().includes(query);

      const matchesCategory =
        category === 'All' || item.category === category;

      const matchesType =
        employmentType === 'All' ||
        item.employmentType === employmentType;

      const matchesSaved =
        !showSavedOnly || savedIds.includes(item.id);

      return (
        matchesSearch &&
        matchesCategory &&
        matchesType &&
        matchesSaved
      );
    });
  }, [search, category, employmentType, showSavedOnly, savedIds]);

  const toggleSaved = (id: string) => {
    setSavedIds((current) =>
      current.includes(id)
        ? current.filter((savedId) => savedId !== id)
        : [...current, id]
    );
  };

  const onRefresh = async () => {
    setRefreshing(true);

    // Replace with the careers API request when available.
    await new Promise((resolve) => setTimeout(resolve, 500));

    setRefreshing(false);
  };

  const openOpportunity = (item: Opportunity) => {
    router.push({
      pathname: '/careers/[id]',
      params: {
        id: item.id,
        title: item.title,
      },
    });
  };

  const renderOpportunity = ({ item }: { item: Opportunity }) => (
    <OpportunityCard
      item={item}
      saved={savedIds.includes(item.id)}
      onSave={() => toggleSaved(item.id)}
      onPress={() => openOpportunity(item)}
    />
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar
        barStyle="light-content"
        backgroundColor={COLORS.forest}
      />

      <View style={styles.header}>
        <View style={styles.headerTop}>
          <View>
            <Text style={styles.eyebrow}>MEDORBITS GLOBAL</Text>
            <Text style={styles.headerTitle}>Careers & Jobs</Text>
          </View>

          <Pressable
            style={styles.helpButton}
            onPress={() => router.push('/support')}
          >
            <Text style={styles.helpButtonText}>Support</Text>
          </Pressable>
        </View>

        <Text style={styles.headerSubtitle}>
          Explore career opportunities, internships and professional growth.
        </Text>

        <View style={styles.searchBox}>
          <Text style={styles.searchIcon}>⌕</Text>
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search jobs, skills or location..."
            placeholderTextColor="#89877D"
            style={styles.searchInput}
            returnKeyType="search"
            clearButtonMode="while-editing"
          />
        </View>
      </View>

      <FlatList
        data={filteredOpportunities}
        keyExtractor={(item) => item.id}
        renderItem={renderOpportunity}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={COLORS.forest}
          />
        }
        ListHeaderComponent={
          <View>
            <View style={styles.heroCard}>
              <View style={styles.heroContent}>
                <Text style={styles.heroEyebrow}>
                  BUILD YOUR FUTURE
                </Text>
                <Text style={styles.heroTitle}>
                  Your next opportunity starts here.
                </Text>
                <Text style={styles.heroDescription}>
                  Discover opportunities that match your education,
                  experience and ambitions.
                </Text>

                <Pressable
                  style={styles.heroButton}
                  onPress={() => router.push('/support')}
                >
                  <Text style={styles.heroButtonText}>
                    Get career guidance →
                  </Text>
                </Pressable>
              </View>

              <View style={styles.heroDecoration}>
                <Text style={styles.heroDecorationText}>↗</Text>
              </View>
            </View>

            <View style={styles.statsRow}>
              <View style={styles.statCard}>
                <Text style={styles.statNumber}>
                  {OPPORTUNITIES.length}
                </Text>
                <Text style={styles.statLabel}>Sample listings</Text>
              </View>

              <View style={styles.statCard}>
                <Text style={styles.statNumber}>4</Text>
                <Text style={styles.statLabel}>Career sectors</Text>
              </View>

              <View style={styles.statCard}>
                <Text style={styles.statNumber}>
                  {savedIds.length}
                </Text>
                <Text style={styles.statLabel}>Saved jobs</Text>
              </View>
            </View>

            <View style={styles.sectionHeading}>
              <View>
                <Text style={styles.sectionTitle}>Career categories</Text>
                <Text style={styles.sectionSubtitle}>
                  Explore opportunities by professional field.
                </Text>
              </View>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.categoryRow}
            >
              {CATEGORIES.map((item) => {
                const active = category === item;

                return (
                  <Pressable
                    key={item}
                    onPress={() => setCategory(item)}
                    style={[
                      styles.categoryChip,
                      active && styles.activeCategoryChip,
                    ]}
                  >
                    <Text
                      style={[
                        styles.categoryText,
                        active && styles.activeCategoryText,
                      ]}
                    >
                      {item}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <View style={styles.sectionHeading}>
              <Text style={styles.sectionTitle}>Employment type</Text>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.categoryRow}
            >
              {EMPLOYMENT_TYPES.map((item) => {
                const active = employmentType === item;

                return (
                  <Pressable
                    key={item}
                    onPress={() => setEmploymentType(item)}
                    style={[
                      styles.typeChip,
                      active && styles.activeTypeChip,
                    ]}
                  >
                    <Text
                      style={[
                        styles.typeText,
                        active && styles.activeTypeText,
                      ]}
                    >
                      {item}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <View style={styles.resultsHeader}>
              <View>
                <Text style={styles.sectionTitle}>
                  {showSavedOnly ? 'Saved opportunities' : 'Latest opportunities'}
                </Text>
                <Text style={styles.sectionSubtitle}>
                  {filteredOpportunities.length} matching opportunities
                </Text>
              </View>

              <Pressable
                onPress={() => setShowSavedOnly((current) => !current)}
                style={[
                  styles.savedFilter,
                  showSavedOnly && styles.activeSavedFilter,
                ]}
              >
                <Text
                  style={[
                    styles.savedFilterText,
                    showSavedOnly && styles.activeSavedFilterText,
                  ]}
                >
                  {showSavedOnly ? '♥ Saved' : '♡ Saved'}
                </Text>
              </Pressable>
            </View>
          </View>
        }
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Text style={styles.emptyIcon}>⌕</Text>
            <Text style={styles.emptyTitle}>
              No opportunities found
            </Text>
            <Text style={styles.emptyDescription}>
              Try changing your search or filters. You can also request
              career assistance from our team.
            </Text>

            <Pressable
              style={styles.resetButton}
              onPress={() => {
                setSearch('');
                setCategory('All');
                setEmploymentType('All');
                setShowSavedOnly(false);
              }}
            >
              <Text style={styles.resetButtonText}>Reset filters</Text>
            </Pressable>
          </View>
        }
        ListFooterComponent={
          <View>
            <View style={styles.servicesCard}>
              <Text style={styles.servicesEyebrow}>
                CAREER DEVELOPMENT SERVICES
              </Text>
              <Text style={styles.servicesTitle}>
                More than just job listings.
              </Text>

              {[
                ['01', 'Career counselling', 'Plan your academic and professional pathway.'],
                ['02', 'Resume assistance', 'Improve your CV and professional profile.'],
                ['03', 'Internship guidance', 'Explore internship and practical learning options.'],
                ['04', 'Recruitment support', 'Get guidance on relevant employment opportunities.'],
              ].map(([number, title, description]) => (
                <View key={number} style={styles.serviceRow}>
                  <Text style={styles.serviceNumber}>{number}</Text>
                  <View style={styles.serviceContent}>
                    <Text style={styles.serviceTitle}>{title}</Text>
                    <Text style={styles.serviceDescription}>
                      {description}
                    </Text>
                  </View>
                </View>
              ))}

              <Pressable
                style={styles.serviceButton}
                onPress={() => router.push('/support')}
              >
                <Text style={styles.serviceButtonText}>
                  Request career assistance →
                </Text>
              </Pressable>
            </View>

            <Text style={styles.disclaimer}>
              Listings on this screen are illustrative sample data, not
              verified live vacancies. Confirm employer identity, job
              requirements, compensation and application deadlines before
              applying. MedOrbits does not guarantee employment or placement.
            </Text>
          </View>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.cream,
  },
  header: {
    backgroundColor: COLORS.forest,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 23,
    borderBottomLeftRadius: 25,
    borderBottomRightRadius: 25,
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  eyebrow: {
    color: COLORS.gold,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 2,
    marginBottom: 7,
  },
  headerTitle: {
    color: COLORS.cream,
    fontSize: 25,
    fontWeight: '800',
  },
  headerSubtitle: {
    color: '#D9DDCE',
    fontSize: 12,
    lineHeight: 19,
    marginTop: 9,
  },
  helpButton: {
    backgroundColor: '#294438',
    borderColor: '#496253',
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  helpButtonText: {
    color: COLORS.cream,
    fontSize: 11,
    fontWeight: '800',
  },
  searchBox: {
    height: 49,
    backgroundColor: COLORS.surface,
    borderRadius: 13,
    marginTop: 19,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
  },
  searchIcon: {
    fontSize: 25,
    color: COLORS.forest,
    marginRight: 9,
  },
  searchInput: {
    flex: 1,
    color: COLORS.text,
    fontSize: 12,
    paddingVertical: 0,
  },
  listContent: {
    paddingHorizontal: 17,
    paddingTop: 17,
    paddingBottom: 35,
  },
  heroCard: {
    backgroundColor: COLORS.deepGreen,
    borderRadius: 18,
    padding: 18,
    overflow: 'hidden',
    marginBottom: 15,
    minHeight: 190,
  },
  heroContent: {
    maxWidth: '85%',
    zIndex: 1,
  },
  heroEyebrow: {
    color: COLORS.gold,
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1.4,
  },
  heroTitle: {
    color: COLORS.cream,
    fontSize: 21,
    fontWeight: '800',
    lineHeight: 27,
    marginTop: 10,
  },
  heroDescription: {
    color: '#D5DCCF',
    fontSize: 11,
    lineHeight: 17,
    marginTop: 7,
  },
  heroButton: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.gold,
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderRadius: 9,
    marginTop: 13,
  },
  heroButtonText: {
    color: COLORS.forest,
    fontSize: 10,
    fontWeight: '900',
  },
  heroDecoration: {
    position: 'absolute',
    right: -10,
    bottom: -35,
    height: 125,
    width: 125,
    borderRadius: 70,
    backgroundColor: '#355345',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroDecorationText: {
    color: COLORS.gold,
    fontSize: 75,
    fontWeight: '300',
  },
  statsRow: {
    flexDirection: 'row',
    gap: 9,
    marginBottom: 24,
  },
  statCard: {
    flex: 1,
    backgroundColor: COLORS.sand,
    borderRadius: 13,
    paddingVertical: 13,
    paddingHorizontal: 6,
    alignItems: 'center',
  },
  statNumber: {
    color: COLORS.forest,
    fontSize: 20,
    fontWeight: '800',
  },
  statLabel: {
    color: COLORS.muted,
    fontSize: 9,
    fontWeight: '600',
    marginTop: 5,
    textAlign: 'center',
  },
  sectionHeading: {
    marginBottom: 12,
  },
  sectionTitle: {
    color: COLORS.forest,
    fontSize: 16,
    fontWeight: '800',
  },
  sectionSubtitle: {
    color: COLORS.muted,
    fontSize: 10,
    marginTop: 4,
  },
  categoryRow: {
    gap: 8,
    paddingBottom: 19,
  },
  categoryChip: {
    backgroundColor: COLORS.sand,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  activeCategoryChip: {
    backgroundColor: COLORS.forest,
    borderColor: COLORS.forest,
  },
  categoryText: {
    color: COLORS.text,
    fontSize: 11,
    fontWeight: '700',
  },
  activeCategoryText: {
    color: COLORS.cream,
  },
  typeChip: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 13,
    paddingVertical: 9,
  },
  activeTypeChip: {
    backgroundColor: COLORS.deepGreen,
    borderColor: COLORS.deepGreen,
  },
  typeText: {
    color: COLORS.text,
    fontSize: 10,
    fontWeight: '700',
  },
  activeTypeText: {
    color: COLORS.cream,
  },
  resultsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 13,
  },
  savedFilter: {
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.sand,
    borderRadius: 9,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  activeSavedFilter: {
    backgroundColor: COLORS.peach,
    borderColor: COLORS.peach,
  },
  savedFilterText: {
    color: COLORS.text,
    fontSize: 10,
    fontWeight: '800',
  },
  activeSavedFilterText: {
    color: '#89503D',
  },
  jobCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    marginBottom: 12,
  },
  pressed: {
    opacity: 0.82,
  },
  jobTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  companyIcon: {
    height: 42,
    width: 42,
    borderRadius: 12,
    backgroundColor: COLORS.sage,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  companyIconText: {
    color: COLORS.forest,
    fontSize: 20,
    fontWeight: '800',
  },
  jobHeading: {
    flex: 1,
  },
  jobTitle: {
    color: COLORS.forest,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '800',
  },
  organization: {
    color: COLORS.muted,
    fontSize: 10,
    marginTop: 4,
    fontWeight: '600',
  },
  saveButton: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveIcon: {
    color: COLORS.muted,
    fontSize: 22,
  },
  savedIcon: {
    color: COLORS.danger,
  },
  featuredBadge: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.peach,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 5,
    marginTop: 11,
  },
  featuredText: {
    color: '#89503D',
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  jobMeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 9,
    marginTop: 13,
  },
  metaText: {
    color: COLORS.muted,
    fontSize: 9,
    fontWeight: '600',
  },
  jobDescription: {
    color: '#686B61',
    fontSize: 11,
    lineHeight: 17,
    marginTop: 11,
  },
  jobFooter: {
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    marginTop: 12,
    paddingTop: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  salaryArea: {
    flex: 1,
  },
  salaryLabel: {
    color: COLORS.muted,
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  salaryText: {
    color: COLORS.forest,
    fontSize: 10,
    fontWeight: '800',
    marginTop: 4,
  },
  viewDetails: {
    backgroundColor: COLORS.sage,
    borderRadius: 8,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  viewDetailsText: {
    color: COLORS.forest,
    fontSize: 10,
    fontWeight: '800',
  },
  emptyState: {
    backgroundColor: COLORS.sand,
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    marginBottom: 15,
  },
  emptyIcon: {
    color: COLORS.forest,
    fontSize: 35,
  },
  emptyTitle: {
    color: COLORS.forest,
    fontSize: 16,
    fontWeight: '800',
    marginTop: 8,
  },
  emptyDescription: {
    color: COLORS.muted,
    fontSize: 11,
    lineHeight: 18,
    textAlign: 'center',
    marginTop: 7,
  },
  resetButton: {
    backgroundColor: COLORS.forest,
    borderRadius: 9,
    paddingHorizontal: 16,
    paddingVertical: 10,
    marginTop: 14,
  },
  resetButtonText: {
    color: COLORS.cream,
    fontSize: 10,
    fontWeight: '800',
  },
  servicesCard: {
    backgroundColor: COLORS.deepGreen,
    borderRadius: 18,
    padding: 18,
    marginTop: 12,
  },
  servicesEyebrow: {
    color: COLORS.gold,
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1.3,
  },
  servicesTitle: {
    color: COLORS.cream,
    fontSize: 19,
    fontWeight: '800',
    marginTop: 9,
    marginBottom: 10,
  },
  serviceRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: '#496052',
  },
  serviceNumber: {
    color: COLORS.gold,
    fontSize: 12,
    fontWeight: '900',
    width: 31,
    paddingTop: 1,
  },
  serviceContent: {
    flex: 1,
  },
  serviceTitle: {
    color: COLORS.cream,
    fontSize: 12,
    fontWeight: '800',
  },
  serviceDescription: {
    color: '#D0D9CE',
    fontSize: 10,
    lineHeight: 16,
    marginTop: 4,
  },
  serviceButton: {
    backgroundColor: COLORS.gold,
    alignSelf: 'flex-start',
    borderRadius: 9,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginTop: 17,
  },
  serviceButtonText: {
    color: COLORS.forest,
    fontSize: 10,
    fontWeight: '900',
  },
  disclaimer: {
    color: COLORS.muted,
    fontSize: 9,
    lineHeight: 15,
    marginTop: 17,
    paddingHorizontal: 3,
  },
});
