import { useMemo, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

type CollegeType = "All" | "Government" | "Private" | "Deemed";

type College = {
  id: string;
  name: string;
  city: string;
  state: string;
  type: Exclude<CollegeType, "All">;
  courses: string[];
  description?: string;
};

const COLLEGE_TYPES: CollegeType[] = [
  "All",
  "Government",
  "Private",
  "Deemed",
];

// Populate this collection from the verified MedOrbits college API.
// Do not add unverified rankings, accreditation claims, fees, or seat data.
const COLLEGES: College[] = [];

const DISCOVERY_CATEGORIES = [
  {
    id: "government",
    title: "Government Colleges",
    description: "Explore government medical institutions.",
    icon: "▤",
    type: "Government" as CollegeType,
  },
  {
    id: "private",
    title: "Private Colleges",
    description: "Explore private medical institutions.",
    icon: "▣",
    type: "Private" as CollegeType,
  },
  {
    id: "deemed",
    title: "Deemed Universities",
    description: "Explore deemed university options.",
    icon: "▥",
    type: "Deemed" as CollegeType,
  },
];

export default function CollegesScreen() {
  const [search, setSearch] = useState("");
  const [activeType, setActiveType] = useState<CollegeType>("All");
  const [selectedState, setSelectedState] = useState("All");

  const availableStates = useMemo(() => {
    const states = Array.from(
      new Set(COLLEGES.map((college) => college.state).filter(Boolean)),
    ).sort((a, b) => a.localeCompare(b));

    return ["All", ...states];
  }, []);

  const filteredColleges = useMemo(() => {
    const query = search.trim().toLowerCase();

    return COLLEGES.filter((college) => {
      const matchesSearch =
        !query ||
        college.name.toLowerCase().includes(query) ||
        college.city.toLowerCase().includes(query) ||
        college.state.toLowerCase().includes(query) ||
        college.courses.some((course) =>
          course.toLowerCase().includes(query),
        );

      const matchesType =
        activeType === "All" || college.type === activeType;

      const matchesState =
        selectedState === "All" || college.state === selectedState;

      return matchesSearch && matchesType && matchesState;
    });
  }, [search, activeType, selectedState]);

  const resetFilters = () => {
    setSearch("");
    setActiveType("All");
    setSelectedState("All");
  };

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text style={styles.eyebrow}>MEDORBITS • INSTITUTION DIRECTORY</Text>
            <Text accessibilityRole="header" style={styles.title}>
              Colleges
            </Text>
            <Text style={styles.subtitle}>
              Discover institutions and explore your education options.
            </Text>
          </View>

          <View style={styles.headerIcon}>
            <Text style={styles.headerIconText}>▤</Text>
          </View>
        </View>

        <View style={styles.heroCard}>
          <Text style={styles.heroEyebrow}>FIND YOUR INSTITUTION</Text>
          <Text style={styles.heroTitle}>
            Explore colleges with greater clarity.
          </Text>
          <Text style={styles.heroDescription}>
            Search by institution, location, course, and college category.
            Compare verified information before making decisions.
          </Text>

          <View style={styles.heroFooter}>
            <View style={styles.heroCheck}>
              <Text style={styles.heroCheckText}>✓</Text>
            </View>
            <Text style={styles.heroFooterText}>
              Institution discovery and admission information
            </Text>
          </View>
        </View>

        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionTitle}>Discover by institution type</Text>
            <Text style={styles.sectionSubtitle}>
              Start with the category you want to explore.
            </Text>
          </View>
        </View>

        <View style={styles.discoveryGrid}>
          {DISCOVERY_CATEGORIES.map((category) => {
            const selected = activeType === category.type;

            return (
              <Pressable
                key={category.id}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => setActiveType(selected ? "All" : category.type)}
                style={[
                  styles.discoveryCard,
                  selected && styles.discoveryCardSelected,
                ]}
              >
                <View style={styles.discoveryIcon}>
                  <Text style={styles.discoveryIconText}>
                    {category.icon}
                  </Text>
                </View>

                <Text style={styles.discoveryTitle}>{category.title}</Text>
                <Text style={styles.discoveryDescription}>
                  {category.description}
                </Text>

                <Text style={styles.discoveryAction}>
                  {selected ? "Selected ✓" : "Explore →"}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionTitle}>Search colleges</Text>
            <Text style={styles.sectionSubtitle}>
              Find institutions using available details.
            </Text>
          </View>

          <Text style={styles.resultCount}>
            {filteredColleges.length} results
          </Text>
        </View>

        <View style={styles.searchBox}>
          <Text style={styles.searchIcon}>⌕</Text>
          <TextInput
            accessibilityLabel="Search colleges by name, city, state or course"
            style={styles.searchInput}
            value={search}
            onChangeText={setSearch}
            placeholder="College, city, state or course"
            placeholderTextColor="#A29496"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
          />

          {search.length > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear search"
              onPress={() => setSearch("")}
              style={styles.clearButton}
            >
              <Text style={styles.clearButtonText}>×</Text>
            </Pressable>
          ) : null}
        </View>

        <Text style={styles.filterLabel}>INSTITUTION TYPE</Text>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {COLLEGE_TYPES.map((type) => {
            const selected = activeType === type;

            return (
              <Pressable
                key={type}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => setActiveType(type)}
                style={[
                  styles.filterChip,
                  selected && styles.filterChipActive,
                ]}
              >
                <Text
                  style={[
                    styles.filterText,
                    selected && styles.filterTextActive,
                  ]}
                >
                  {type}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <Text style={styles.filterLabel}>STATE / REGION</Text>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {availableStates.map((state) => {
            const selected = selectedState === state;

            return (
              <Pressable
                key={state}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => setSelectedState(state)}
                style={[
                  styles.locationChip,
                  selected && styles.locationChipActive,
                ]}
              >
                <Text
                  style={[
                    styles.locationText,
                    selected && styles.locationTextActive,
                  ]}
                >
                  {state}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={styles.resultsHeader}>
          <View>
            <Text style={styles.sectionTitle}>College directory</Text>
            <Text style={styles.sectionSubtitle}>
              Institution information from verified records.
            </Text>
          </View>

          <Pressable
            accessibilityRole="button"
            onPress={resetFilters}
            style={styles.resetButton}
          >
            <Text style={styles.resetButtonText}>Reset</Text>
          </Pressable>
        </View>

        {filteredColleges.length === 0 ? (
          <View style={styles.emptyState}>
            <View style={styles.emptyIconContainer}>
              <Text style={styles.emptyIcon}>▤</Text>
            </View>

            <Text style={styles.emptyTitle}>
              {COLLEGES.length === 0
                ? "College directory is being prepared"
                : "No matching colleges found"}
            </Text>

            <Text style={styles.emptyDescription}>
              {COLLEGES.length === 0
                ? "Verified institution records will appear here when the MedOrbits college database is connected."
                : "Try another college name, course, location, or institution type."}
            </Text>

            {(search.length > 0 ||
              activeType !== "All" ||
              selectedState !== "All") && (
              <Pressable
                accessibilityRole="button"
                onPress={resetFilters}
                style={styles.emptyAction}
              >
                <Text style={styles.emptyActionText}>Clear all filters</Text>
              </Pressable>
            )}
          </View>
        ) : (
          <View style={styles.collegeList}>
            {filteredColleges.map((college) => (
              <View key={college.id} style={styles.collegeCard}>
                <View style={styles.collegeTopRow}>
                  <View style={styles.collegeIcon}>
                    <Text style={styles.collegeIconText}>▤</Text>
                  </View>

                  <View style={styles.collegeInfo}>
                    <Text style={styles.collegeName}>{college.name}</Text>
                    <Text style={styles.collegeLocation}>
                      {college.city}, {college.state}
                    </Text>
                  </View>
                </View>

                <View style={styles.collegeMetadata}>
                  <View style={styles.metadataPill}>
                    <Text style={styles.metadataText}>{college.type}</Text>
                  </View>

                  {college.courses.map((course) => (
                    <View key={course} style={styles.metadataPill}>
                      <Text style={styles.metadataText}>{course}</Text>
                    </View>
                  ))}
                </View>

                {college.description ? (
                  <Text style={styles.collegeDescription}>
                    {college.description}
                  </Text>
                ) : null}

                <Text style={styles.collegeDetailNote}>
                  Verified institution details should be reviewed before
                  applying.
                </Text>
              </View>
            ))}
          </View>
        )}

        <View style={styles.guidanceCard}>
          <View style={styles.guidanceIcon}>
            <Text style={styles.guidanceIconText}>✦</Text>
          </View>

          <View style={styles.guidanceContent}>
            <Text style={styles.guidanceTitle}>
              Need help choosing a college?
            </Text>
            <Text style={styles.guidanceDescription}>
              Review your course preferences, admission route, location, and
              eligibility requirements before shortlisting institutions.
            </Text>

            <Pressable
              accessibilityRole="button"
              onPress={() => {
                // Connect to the verified MedOrbits college-guidance workflow.
              }}
              style={styles.guidanceButton}
            >
              <Text style={styles.guidanceButtonText}>
                Request college guidance →
              </Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.noticeCard}>
          <Text style={styles.noticeTitle}>Important verification notice</Text>
          <Text style={styles.noticeText}>
            College recognition, course approval, seat intake, fees, rankings,
            and admission eligibility may change. Verify details through the
            relevant regulator, counselling authority, and institution before
            making an admission decision.
          </Text>
        </View>

        <Text style={styles.footer}>
          MEDORBITS · College Discovery & Admission Guidance
        </Text>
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
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 23,
  },
  headerText: {
    flex: 1,
    paddingRight: 12,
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
    fontWeight: "800",
  },
  subtitle: {
    color: "#807174",
    fontSize: 12,
    lineHeight: 18,
    marginTop: 6,
  },
  headerIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: "#EFE1E2",
    alignItems: "center",
    justifyContent: "center",
  },
  headerIconText: {
    color: "#762E42",
    fontSize: 25,
    fontWeight: "800",
  },
  heroCard: {
    backgroundColor: "#762E42",
    borderRadius: 23,
    padding: 21,
    marginBottom: 27,
  },
  heroEyebrow: {
    color: "#E8C7CF",
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 1.5,
    marginBottom: 12,
  },
  heroTitle: {
    color: "#FFFFFF",
    fontSize: 23,
    fontWeight: "800",
    lineHeight: 30,
    maxWidth: 300,
  },
  heroDescription: {
    color: "#F0DDE1",
    fontSize: 12,
    lineHeight: 19,
    marginTop: 10,
  },
  heroFooter: {
    flexDirection: "row",
    alignItems: "center",
    borderTopWidth: 1,
    borderTopColor: "#925566",
    paddingTop: 14,
    marginTop: 19,
    gap: 9,
  },
  heroCheck: {
    width: 21,
    height: 21,
    borderRadius: 11,
    backgroundColor: "#F0DDE1",
    alignItems: "center",
    justifyContent: "center",
  },
  heroCheckText: {
    color: "#762E42",
    fontSize: 12,
    fontWeight: "900",
  },
  heroFooterText: {
    color: "#F5E7E9",
    fontSize: 10,
    fontWeight: "600",
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  sectionTitle: {
    color: "#35252A",
    fontSize: 17,
    fontWeight: "800",
  },
  sectionSubtitle: {
    color: "#8A7A7D",
    fontSize: 11,
    lineHeight: 16,
    marginTop: 5,
  },
  discoveryGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginBottom: 28,
  },
  discoveryCard: {
    width: "48%",
    flexGrow: 1,
    minHeight: 151,
    backgroundColor: "#FFF9F6",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#EADBD9",
    padding: 13,
  },
  discoveryCardSelected: {
    borderColor: "#762E42",
    backgroundColor: "#F5E9E9",
  },
  discoveryIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: "#F1E5E4",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  discoveryIconText: {
    color: "#762E42",
    fontSize: 19,
    fontWeight: "700",
  },
  discoveryTitle: {
    color: "#49363B",
    fontSize: 12,
    fontWeight: "800",
  },
  discoveryDescription: {
    color: "#88797C",
    fontSize: 9,
    lineHeight: 14,
    marginTop: 5,
  },
  discoveryAction: {
    color: "#762E42",
    fontSize: 9,
    fontWeight: "800",
    marginTop: 10,
  },
  resultCount: {
    color: "#946D76",
    fontSize: 10,
    fontWeight: "700",
  },
  searchBox: {
    minHeight: 49,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFF9F6",
    borderWidth: 1,
    borderColor: "#E9DAD7",
    borderRadius: 14,
    paddingHorizontal: 13,
  },
  searchIcon: {
    color: "#946D76",
    fontSize: 25,
    marginRight: 9,
  },
  searchInput: {
    flex: 1,
    minHeight: 47,
    color: "#35252A",
    fontSize: 13,
  },
  clearButton: {
    width: 28,
    height: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  clearButtonText: {
    color: "#762E42",
    fontSize: 23,
  },
  filterLabel: {
    color: "#967A80",
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 1,
    marginTop: 16,
    marginBottom: 9,
  },
  filterRow: {
    gap: 8,
    paddingBottom: 3,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 20,
    backgroundColor: "#EFE5E2",
    borderWidth: 1,
    borderColor: "#E7D8D5",
  },
  filterChipActive: {
    backgroundColor: "#762E42",
    borderColor: "#762E42",
  },
  filterText: {
    color: "#78676B",
    fontSize: 10,
    fontWeight: "700",
  },
  filterTextActive: {
    color: "#FFFFFF",
  },
  locationChip: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: "#FFF9F6",
    borderWidth: 1,
    borderColor: "#E9DAD7",
  },
  locationChipActive: {
    backgroundColor: "#F0E1E3",
    borderColor: "#C9A9B0",
  },
  locationText: {
    color: "#806F73",
    fontSize: 10,
    fontWeight: "600",
  },
  locationTextActive: {
    color: "#762E42",
    fontWeight: "800",
  },
  resultsHeader: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    marginTop: 25,
    marginBottom: 13,
  },
  resetButton: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: "#EFE1E2",
    borderRadius: 9,
  },
  resetButtonText: {
    color: "#762E42",
    fontSize: 10,
    fontWeight: "800",
  },
  emptyState: {
    alignItems: "center",
    backgroundColor: "#FFF9F6",
    borderRadius: 19,
    borderWidth: 1,
    borderColor: "#EADBD9",
    paddingHorizontal: 22,
    paddingVertical: 27,
  },
  emptyIconContainer: {
    width: 53,
    height: 53,
    borderRadius: 17,
    backgroundColor: "#F1E5E4",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 13,
  },
  emptyIcon: {
    color: "#762E42",
    fontSize: 27,
  },
  emptyTitle: {
    color: "#49363B",
    fontSize: 14,
    fontWeight: "800",
    textAlign: "center",
  },
  emptyDescription: {
    color: "#88797C",
    fontSize: 11,
    lineHeight: 17,
    textAlign: "center",
    marginTop: 8,
  },
  emptyAction: {
    backgroundColor: "#762E42",
    borderRadius: 10,
    paddingHorizontal: 15,
    paddingVertical: 9,
    marginTop: 15,
  },
  emptyActionText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "800",
  },
  collegeList: {
    gap: 11,
  },
  collegeCard: {
    backgroundColor: "#FFF9F6",
    borderRadius: 17,
    borderWidth: 1,
    borderColor: "#EADBD9",
    padding: 15,
  },
  collegeTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
  },
  collegeIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: "#F1E5E4",
    alignItems: "center",
    justifyContent: "center",
  },
  collegeIconText: {
    color: "#762E42",
    fontSize: 21,
  },
  collegeInfo: {
    flex: 1,
  },
  collegeName: {
    color: "#49363B",
    fontSize: 13,
    fontWeight: "800",
  },
  collegeLocation: {
    color: "#88797C",
    fontSize: 10,
    marginTop: 5,
  },
  collegeMetadata: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 13,
  },
  metadataPill: {
    backgroundColor: "#F1E7E4",
    borderRadius: 7,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  metadataText: {
    color: "#88636D",
    fontSize: 9,
    fontWeight: "700",
  },
  collegeDescription: {
    color: "#786B6E",
    fontSize: 11,
    lineHeight: 17,
    marginTop: 11,
  },
  collegeDetailNote: {
    color: "#A08C90",
    fontSize: 9,
    marginTop: 11,
  },
  guidanceCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: "#F0E5E1",
    borderRadius: 18,
    padding: 16,
    marginTop: 24,
    gap: 12,
  },
  guidanceIcon: {
    width: 39,
    height: 39,
    borderRadius: 13,
    backgroundColor: "#E5D3D2",
    alignItems: "center",
    justifyContent: "center",
  },
  guidanceIconText: {
    color: "#762E42",
    fontSize: 21,
  },
  guidanceContent: {
    flex: 1,
  },
  guidanceTitle: {
    color: "#49363B",
    fontSize: 13,
    fontWeight: "800",
  },
  guidanceDescription: {
    color: "#806E72",
    fontSize: 10,
    lineHeight: 16,
    marginTop: 6,
  },
  guidanceButton: {
    alignSelf: "flex-start",
    marginTop: 10,
    paddingVertical: 5,
  },
  guidanceButtonText: {
    color: "#762E42",
    fontSize: 10,
    fontWeight: "800",
  },
  noticeCard: {
    backgroundColor: "#F8EEDC",
    borderRadius: 15,
    padding: 15,
    marginTop: 16,
    borderWidth: 1,
    borderColor: "#EDE0C8",
  },
  noticeTitle: {
    color: "#705A36",
    fontSize: 12,
    fontWeight: "800",
    marginBottom: 6,
  },
  noticeText: {
    color: "#806F56",
    fontSize: 10,
    lineHeight: 16,
  },
  footer: {
    color: "#A18F93",
    fontSize: 9,
    textAlign: "center",
    marginTop: 25,
  },
});
