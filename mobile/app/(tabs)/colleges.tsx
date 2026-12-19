import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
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
  whiteTint: '#FBF7EF',
  error: '#A94D42',
};

type College = {
  id: string;
  name: string;
  shortName: string;
  city: string;
  state: string;
  type: 'Government' | 'Private' | 'Deemed';
  courses: string[];
  category: string;
  description: string;
  featured?: boolean;
};

const COLLEGES: College[] = [
  {
    id: 'college-001',
    name: 'All India Institute of Medical Sciences, New Delhi',
    shortName: 'AIIMS Delhi',
    city: 'New Delhi',
    state: 'Delhi',
    type: 'Government',
    courses: ['MBBS', 'MD', 'MS'],
    category: 'Medical',
    description: 'A leading medical education and research institution.',
    featured: true,
  },
  {
    id: 'college-002',
    name: 'Maulana Azad Medical College',
    shortName: 'MAMC',
    city: 'New Delhi',
    state: 'Delhi',
    type: 'Government',
    courses: ['MBBS', 'MD', 'MS'],
    category: 'Medical',
    description: 'Government medical college affiliated with the University of Delhi.',
  },
  {
    id: 'college-003',
    name: 'Christian Medical College',
    shortName: 'CMC Vellore',
    city: 'Vellore',
    state: 'Tamil Nadu',
    type: 'Private',
    courses: ['MBBS', 'Nursing', 'Allied Health'],
    category: 'Medical',
    description: 'Medical education, healthcare and research institution.',
    featured: true,
  },
  {
    id: 'college-004',
    name: 'Kolkata Medical College',
    shortName: 'MCH Kolkata',
    city: 'Kolkata',
    state: 'West Bengal',
    type: 'Government',
    courses: ['MBBS', 'MD', 'MS'],
    category: 'Medical',
    description: 'A government medical college in West Bengal.',
  },
  {
    id: 'college-005',
    name: 'Regional Institute of Medical Sciences',
    shortName: 'RIMS Imphal',
    city: 'Imphal',
    state: 'Manipur',
    type: 'Government',
    courses: ['MBBS', 'MD', 'MS'],
    category: 'Medical',
    description: 'A medical institute serving the North Eastern region.',
  },
  {
    id: 'college-006',
    name: 'Gauhati Medical College and Hospital',
    shortName: 'GMCH',
    city: 'Guwahati',
    state: 'Assam',
    type: 'Government',
    courses: ['MBBS', 'MD', 'MS'],
    category: 'Medical',
    description: 'A major government medical institution in Assam.',
  },
  {
    id: 'college-007',
    name: 'National Institute of Technology, Silchar',
    shortName: 'NIT Silchar',
    city: 'Silchar',
    state: 'Assam',
    type: 'Government',
    courses: ['BTech', 'MTech', 'PhD'],
    category: 'Engineering',
    description: 'An institute of national importance for technical education.',
  },
  {
    id: 'college-008',
    name: 'University of Delhi',
    shortName: 'Delhi University',
    city: 'New Delhi',
    state: 'Delhi',
    type: 'Government',
    courses: ['BA', 'BSc', 'BCom', 'MA'],
    category: 'General',
    description: 'A central university offering undergraduate and postgraduate programmes.',
  },
];

const FILTERS = [
  'All',
  'Medical',
  'Engineering',
  'General',
];

const TYPES = [
  'All',
  'Government',
  'Private',
  'Deemed',
];

function CollegeCard({
  college,
  onPress,
}: {
  college: College;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.collegeCard,
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.cardTop}>
        <View style={styles.collegeIcon}>
          <Text style={styles.collegeIconText}>
            {college.category === 'Medical' ? '✚' :
              college.category === 'Engineering' ? '⌘' : '▤'}
          </Text>
        </View>

        <View style={styles.cardTitleArea}>
          <Text style={styles.collegeName}>{college.name}</Text>
          <Text style={styles.shortName}>{college.shortName}</Text>
        </View>

        <Text style={styles.arrow}>›</Text>
      </View>

      <View style={styles.locationRow}>
        <Text style={styles.locationText}>
          📍 {college.city}, {college.state}
        </Text>
        {college.featured ? (
          <View style={styles.featuredBadge}>
            <Text style={styles.featuredText}>FEATURED</Text>
          </View>
        ) : null}
      </View>

      <Text style={styles.description}>{college.description}</Text>

      <View style={styles.cardBottom}>
        <View style={styles.typeBadge}>
          <Text style={styles.typeText}>{college.type}</Text>
        </View>

        <View style={styles.courseTags}>
          {college.courses.slice(0, 3).map((course) => (
            <View key={course} style={styles.courseTag}>
              <Text style={styles.courseTagText}>{course}</Text>
            </View>
          ))}
        </View>
      </View>
    </Pressable>
  );
}

export default function CollegesScreen() {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [collegeType, setCollegeType] = useState('All');
  const [refreshing, setRefreshing] = useState(false);

  const filteredColleges = useMemo(() => {
    const query = search.trim().toLowerCase();

    return COLLEGES.filter((college) => {
      const matchesSearch =
        !query ||
        college.name.toLowerCase().includes(query) ||
        college.shortName.toLowerCase().includes(query) ||
        college.city.toLowerCase().includes(query) ||
        college.state.toLowerCase().includes(query) ||
        college.courses.some((course) =>
          course.toLowerCase().includes(query)
        );

      const matchesCategory =
        category === 'All' || college.category === category;

      const matchesType =
        collegeType === 'All' || college.type === collegeType;

      return matchesSearch && matchesCategory && matchesType;
    });
  }, [search, category, collegeType]);

  const onRefresh = async () => {
    setRefreshing(true);

    // Replace this local refresh with the colleges API request
    // when the backend endpoint is available.

    await new Promise((resolve) => setTimeout(resolve, 500));
    setRefreshing(false);
  };

  const openCollege = (college: College) => {
    router.push({
      pathname: '/colleges/[id]',
      params: {
        id: college.id,
        name: college.shortName,
      },
    });
  };

  const renderCollege = ({ item }: { item: College }) => (
    <CollegeCard
      college={item}
      onPress={() => openCollege(item)}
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
            <Text style={styles.headerEyebrow}>MEDORBITS GLOBAL</Text>
            <Text style={styles.headerTitle}>Explore Colleges</Text>
          </View>

          <Pressable
            style={styles.headerAction}
            onPress={() => router.push('/support')}
          >
            <Text style={styles.headerActionText}>Help</Text>
          </Pressable>
        </View>

        <Text style={styles.headerSubtitle}>
          Discover institutions and explore your admission opportunities.
        </Text>

        <View style={styles.searchBox}>
          <Text style={styles.searchIcon}>⌕</Text>
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search college, city or course..."
            placeholderTextColor="#89877D"
            style={styles.searchInput}
            returnKeyType="search"
            clearButtonMode="while-editing"
          />
        </View>
      </View>

      <FlatList
        data={filteredColleges}
        keyExtractor={(item) => item.id}
        renderItem={renderCollege}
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
            <View style={styles.statsRow}>
              <View style={styles.statCard}>
                <Text style={styles.statNumber}>
                  {COLLEGES.length}+
                </Text>
                <Text style={styles.statLabel}>Sample colleges</Text>
              </View>

              <View style={styles.statCard}>
                <Text style={styles.statNumber}>3</Text>
                <Text style={styles.statLabel}>Institution types</Text>
              </View>

              <View style={styles.statCard}>
                <Text style={styles.statNumber}>4</Text>
                <Text style={styles.statLabel}>Study categories</Text>
              </View>
            </View>

            <View style={styles.sectionHeading}>
              <View>
                <Text style={styles.sectionTitle}>Browse by category</Text>
                <Text style={styles.sectionSubtitle}>
                  Choose your preferred field of study.
                </Text>
              </View>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.filterRow}
            >
              {FILTERS.map((filter) => {
                const active = category === filter;

                return (
                  <Pressable
                    key={filter}
                    onPress={() => setCategory(filter)}
                    style={[
                      styles.filterChip,
                      active && styles.activeFilterChip,
                    ]}
                  >
                    <Text
                      style={[
                        styles.filterText,
                        active && styles.activeFilterText,
                      ]}
                    >
                      {filter}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <View style={styles.sectionHeading}>
              <View>
                <Text style={styles.sectionTitle}>Institution type</Text>
              </View>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.filterRow}
            >
              {TYPES.map((type) => {
                const active = collegeType === type;

                return (
                  <Pressable
                    key={type}
                    onPress={() => setCollegeType(type)}
                    style={[
                      styles.typeFilter,
                      active && styles.activeTypeFilter,
                    ]}
                  >
                    <Text
                      style={[
                        styles.typeFilterText,
                        active && styles.activeTypeFilterText,
                      ]}
                    >
                      {type}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <View style={styles.resultsHeading}>
              <View>
                <Text style={styles.sectionTitle}>Colleges directory</Text>
                <Text style={styles.sectionSubtitle}>
                  Institutions matching your selection.
                </Text>
              </View>

              <Text style={styles.resultCount}>
                {filteredColleges.length} results
              </Text>
            </View>
          </View>
        }
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Text style={styles.emptyIcon}>⌕</Text>
            <Text style={styles.emptyTitle}>No colleges found</Text>
            <Text style={styles.emptyText}>
              Try another search term or change your filters.
            </Text>

            <Pressable
              style={styles.resetButton}
              onPress={() => {
                setSearch('');
                setCategory('All');
                setCollegeType('All');
              }}
            >
              <Text style={styles.resetButtonText}>Reset filters</Text>
            </Pressable>
          </View>
        }
        ListFooterComponent={
          <View style={styles.footerCard}>
            <Text style={styles.footerEyebrow}>NEED ADMISSION GUIDANCE?</Text>
            <Text style={styles.footerTitle}>
              Find the right college for your future.
            </Text>
            <Text style={styles.footerDescription}>
              Get assistance with eligibility, entrance exams, counselling
              and admission documentation.
            </Text>

            <Pressable
              style={styles.footerButton}
              onPress={() => router.push('/support')}
            >
              <Text style={styles.footerButtonText}>
                Request counselling →
              </Text>
            </Pressable>

            <Text style={styles.disclaimer}>
              College information shown here is illustrative sample data.
              Verify courses, recognition, fees, seat availability and
              admission rules through official institutional sources.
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
    paddingBottom: 24,
    borderBottomLeftRadius: 25,
    borderBottomRightRadius: 25,
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerEyebrow: {
    color: COLORS.gold,
    fontSize: 10,
    fontWeight: '800',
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
    fontSize: 13,
    lineHeight: 20,
    marginTop: 9,
    maxWidth: 310,
  },
  headerAction: {
    backgroundColor: '#294438',
    borderColor: '#496253',
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 15,
    paddingVertical: 9,
  },
  headerActionText: {
    color: COLORS.cream,
    fontWeight: '700',
    fontSize: 12,
  },
  searchBox: {
    height: 50,
    backgroundColor: COLORS.whiteTint,
    borderRadius: 13,
    marginTop: 20,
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
    fontSize: 13,
    paddingVertical: 0,
  },
  listContent: {
    paddingHorizontal: 17,
    paddingTop: 18,
    paddingBottom: 35,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 9,
    marginBottom: 25,
  },
  statCard: {
    flex: 1,
    backgroundColor: COLORS.sand,
    borderRadius: 13,
    paddingVertical: 13,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  statNumber: {
    color: COLORS.forest,
    fontSize: 19,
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
    fontSize: 17,
    fontWeight: '800',
  },
  sectionSubtitle: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 4,
  },
  filterRow: {
    gap: 8,
    paddingBottom: 20,
  },
  filterChip: {
    backgroundColor: COLORS.sand,
    borderRadius: 20,
    paddingHorizontal: 17,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  activeFilterChip: {
    backgroundColor: COLORS.forest,
    borderColor: COLORS.forest,
  },
  filterText: {
    color: COLORS.text,
    fontSize: 12,
    fontWeight: '700',
  },
  activeFilterText: {
    color: COLORS.cream,
  },
  typeFilter: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 9,
    backgroundColor: COLORS.whiteTint,
  },
  activeTypeFilter: {
    backgroundColor: COLORS.deepGreen,
    borderColor: COLORS.deepGreen,
  },
  typeFilterText: {
    color: COLORS.text,
    fontSize: 11,
    fontWeight: '700',
  },
  activeTypeFilterText: {
    color: COLORS.cream,
  },
  resultsHeading: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 3,
    marginBottom: 13,
  },
  resultCount: {
    color: COLORS.deepGreen,
    fontSize: 11,
    fontWeight: '800',
    backgroundColor: COLORS.sage,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 12,
  },
  collegeCard: {
    backgroundColor: COLORS.whiteTint,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 15,
    marginBottom: 12,
  },
  pressed: {
    opacity: 0.82,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  collegeIcon: {
    height: 43,
    width: 43,
    borderRadius: 12,
    backgroundColor: COLORS.sage,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 11,
  },
  collegeIconText: {
    color: COLORS.forest,
    fontSize: 21,
    fontWeight: '800',
  },
  cardTitleArea: {
    flex: 1,
  },
  collegeName: {
    color: COLORS.forest,
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '800',
  },
  shortName: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 3,
    fontWeight: '600',
  },
  arrow: {
    color: COLORS.forest,
    fontSize: 25,
    marginLeft: 5,
  },
  locationRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    flexWrap: 'wrap',
    gap: 7,
  },
  locationText: {
    color: COLORS.muted,
    fontSize: 11,
    fontWeight: '600',
  },
  featuredBadge: {
    backgroundColor: COLORS.peach,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 4,
  },
  featuredText: {
    color: '#885A3D',
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  description: {
    color: '#696B61',
    fontSize: 11,
    lineHeight: 17,
    marginTop: 10,
  },
  cardBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    marginTop: 13,
    paddingTop: 11,
  },
  typeBadge: {
    backgroundColor: COLORS.lavender,
    borderRadius: 7,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  typeText: {
    color: '#5B4C6D',
    fontSize: 9,
    fontWeight: '800',
  },
  courseTags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
  },
  courseTag: {
    backgroundColor: COLORS.blueGrey,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 5,
  },
  courseTagText: {
    color: '#405861',
    fontSize: 9,
    fontWeight: '700',
  },
  emptyState: {
    backgroundColor: COLORS.sand,
    padding: 25,
    borderRadius: 16,
    alignItems: 'center',
    marginTop: 8,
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
  emptyText: {
    color: COLORS.muted,
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 19,
    marginTop: 6,
  },
  resetButton: {
    backgroundColor: COLORS.forest,
    borderRadius: 10,
    paddingHorizontal: 17,
    paddingVertical: 10,
    marginTop: 15,
  },
  resetButtonText: {
    color: COLORS.cream,
    fontSize: 11,
    fontWeight: '800',
  },
  footerCard: {
    backgroundColor: COLORS.deepGreen,
    borderRadius: 18,
    padding: 19,
    marginTop: 12,
  },
  footerEyebrow: {
    color: COLORS.gold,
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1.5,
  },
  footerTitle: {
    color: COLORS.cream,
    fontSize: 19,
    fontWeight: '800',
    lineHeight: 26,
    marginTop: 10,
  },
  footerDescription: {
    color: '#D5DCCF',
    fontSize: 12,
    lineHeight: 19,
    marginTop: 8,
  },
  footerButton: {
    backgroundColor: COLORS.gold,
    alignSelf: 'flex-start',
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginTop: 16,
  },
  footerButtonText: {
    color: COLORS.forest,
    fontSize: 11,
    fontWeight: '900',
  },
  disclaimer: {
    color: '#C3CFC3',
    fontSize: 9,
    lineHeight: 15,
    marginTop: 17,
  },
});
