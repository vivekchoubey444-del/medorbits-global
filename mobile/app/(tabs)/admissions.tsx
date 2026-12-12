import { useMemo, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

type AdmissionCategory = {
  id: string;
  title: string;
  description: string;
  icon: string;
  tags: string[];
  status: "Available" | "Explore";
};

const ADMISSION_CATEGORIES: AdmissionCategory[] = [
  {
    id: "mbbs",
    title: "MBBS",
    description: "Medical undergraduate admissions and counselling guidance.",
    icon: "⚕",
    tags: ["Medical", "NEET UG"],
    status: "Explore",
  },
  {
    id: "bds",
    title: "BDS",
    description: "Dental education admission information and counselling.",
    icon: "✚",
    tags: ["Dental", "NEET UG"],
    status: "Explore",
  },
  {
    id: "ayush",
    title: "AYUSH",
    description: "BAMS, BHMS, BUMS and other AYUSH course guidance.",
    icon: "✿",
    tags: ["AYUSH", "NEET UG"],
    status: "Explore",
  },
  {
    id: "nursing",
    title: "Nursing",
    description: "Explore nursing programmes and their admission routes.",
    icon: "✚",
    tags: ["Healthcare", "Nursing"],
    status: "Explore",
  },
  {
    id: "paramedical",
    title: "Paramedical",
    description: "Explore allied health and paramedical programmes.",
    icon: "⌕",
    tags: ["Allied Health", "Healthcare"],
    status: "Explore",
  },
  {
    id: "other",
    title: "Other Courses",
    description: "Discover additional education and career pathways.",
    icon: "▤",
    tags: ["Education", "Guidance"],
    status: "Explore",
  },
];

const FILTERS = ["All", "Medical", "Dental", "AYUSH", "Healthcare"];

export default function AdmissionsScreen() {
  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState("All");
  const [expandedCategory, setExpandedCategory] = useState<string | null>(
    null,
  );

  const filteredCategories = useMemo(() => {
    const query = search.trim().toLowerCase();

    return ADMISSION_CATEGORIES.filter((category) => {
      const matchesSearch =
        !query ||
        category.title.toLowerCase().includes(query) ||
        category.description.toLowerCase().includes(query) ||
        category.tags.some((tag) => tag.toLowerCase().includes(query));

      const matchesFilter =
        activeFilter === "All" ||
        category.tags.some(
          (tag) => tag.toLowerCase() === activeFilter.toLowerCase(),
        );

      return matchesSearch && matchesFilter;
    });
  }, [search, activeFilter]);

  const openCategory = (categoryId: string) => {
    setExpandedCategory((current) =>
      current === categoryId ? null : categoryId,
    );

    // Connect this action to the relevant course-detail or guidance route
    // when the corresponding screens and backend endpoints are implemented.
  };

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.header}>
          <View>
            <Text style={styles.eyebrow}>MEDORBITS • STUDENT SERVICES</Text>
            <Text accessibilityRole="header" style={styles.title}>
              Admissions
            </Text>
            <Text style={styles.subtitle}>
              Find your course. Understand your options. Plan your next step.
            </Text>
          </View>

          <View style={styles.headerIcon}>
            <Text style={styles.headerIconText}>▤</Text>
          </View>
        </View>

        <View style={styles.heroCard}>
          <View style={styles.heroContent}>
            <Text style={styles.heroEyebrow}>YOUR ADMISSION JOURNEY</Text>
            <Text style={styles.heroTitle}>
              Make informed decisions about your future.
            </Text>
            <Text style={styles.heroDescription}>
              Explore courses, understand admission requirements, and prepare
              for the counselling process.
            </Text>
          </View>

          <View style={styles.heroFooter}>
            <View style={styles.heroFooterIcon}>
              <Text style={styles.heroFooterIconText}>✓</Text>
            </View>
            <Text style={styles.heroFooterText}>
              Guidance for your education journey
            </Text>
          </View>
        </View>

        <View style={styles.sectionHeading}>
          <View>
            <Text style={styles.sectionTitle}>Explore programmes</Text>
            <Text style={styles.sectionSubtitle}>
              Select a category to learn more.
            </Text>
          </View>

          <Text style={styles.resultCount}>
            {filteredCategories.length} options
          </Text>
        </View>

        <View style={styles.searchContainer}>
          <Text style={styles.searchIcon}>⌕</Text>
          <TextInput
            accessibilityLabel="Search admission programmes"
            style={styles.searchInput}
            value={search}
            onChangeText={setSearch}
            placeholder="Search courses or categories"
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

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterContainer}
        >
          {FILTERS.map((filter) => {
            const selected = activeFilter === filter;

            return (
              <Pressable
                key={filter}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => setActiveFilter(filter)}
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
                  {filter}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={styles.categoryList}>
          {filteredCategories.length === 0 ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyIcon}>⌕</Text>
              <Text style={styles.emptyTitle}>No programmes found</Text>
              <Text style={styles.emptyDescription}>
                Try another search term or select a different category.
              </Text>
              <Pressable
                onPress={() => {
                  setSearch("");
                  setActiveFilter("All");
                }}
                style={styles.resetButton}
              >
                <Text style={styles.resetButtonText}>Clear filters</Text>
              </Pressable>
            </View>
          ) : (
            filteredCategories.map((category) => {
              const expanded = expandedCategory === category.id;

              return (
                <View key={category.id} style={styles.categoryCard}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded }}
                    onPress={() => openCategory(category.id)}
                    style={styles.categoryMain}
                  >
                    <View style={styles.categoryIcon}>
                      <Text style={styles.categoryIconText}>
                        {category.icon}
                      </Text>
                    </View>

                    <View style={styles.categoryContent}>
                      <View style={styles.categoryTitleRow}>
                        <Text style={styles.categoryTitle}>
                          {category.title}
                        </Text>
                        <View style={styles.statusPill}>
                          <Text style={styles.statusText}>
                            {category.status}
                          </Text>
                        </View>
                      </View>

                      <Text style={styles.categoryDescription}>
                        {category.description}
                      </Text>

                      <View style={styles.tagRow}>
                        {category.tags.map((tag) => (
                          <View key={tag} style={styles.tag}>
                            <Text style={styles.tagText}>{tag}</Text>
                          </View>
                        ))}
                      </View>
                    </View>

                    <Text style={styles.chevron}>
                      {expanded ? "⌃" : "›"}
                    </Text>
                  </Pressable>

                  {expanded ? (
                    <View style={styles.expandedContent}>
                      <Text style={styles.expandedDescription}>
                        Explore course information, eligibility criteria,
                        admission processes, and counselling guidance for{" "}
                        {category.title}.
                      </Text>
                      <Text style={styles.expandedNotice}>
                        Course-specific details and current admission
                        schedules will be displayed when verified data is
                        connected.
                      </Text>
                    </View>
                  ) : null}
                </View>
              );
            })
          )}
        </View>

        <View style={styles.guidanceCard}>
          <View style={styles.guidanceIcon}>
            <Text style={styles.guidanceIconText}>✦</Text>
          </View>

          <View style={styles.guidanceContent}>
            <Text style={styles.guidanceTitle}>Need admission guidance?</Text>
            <Text style={styles.guidanceDescription}>
              Get help understanding course options and admission procedures.
            </Text>

            <Pressable
              accessibilityRole="button"
              onPress={() => {
                // Connect to the verified guidance-request route.
              }}
              style={styles.guidanceButton}
            >
              <Text style={styles.guidanceButtonText}>
                Request guidance →
              </Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.noticeCard}>
          <Text style={styles.noticeTitle}>Important information</Text>
          <Text style={styles.noticeText}>
            Admission eligibility, application dates, counselling schedules,
            seat availability, and fees are determined by the relevant
            authorities and institutions. Always verify current information
            through official admission notifications before applying.
          </Text>
        </View>

        <Text style={styles.footer}>
          MEDORBITS · Education and Career Guidance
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
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 22,
  },
  eyebrow: {
    color: "#956E77",
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 1.5,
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
    maxWidth: 275,
  },
  headerIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: "#EFE1E2",
    justifyContent: "center",
    alignItems: "center",
  },
  headerIconText: {
    color: "#762E42",
    fontSize: 25,
    fontWeight: "700",
  },
  heroCard: {
    backgroundColor: "#762E42",
    borderRadius: 23,
    padding: 21,
    marginBottom: 27,
    overflow: "hidden",
  },
  heroContent: {
    maxWidth: 310,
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
    fontSize: 22,
    fontWeight: "800",
    lineHeight: 29,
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
  heroFooterIcon: {
    width: 21,
    height: 21,
    borderRadius: 11,
    backgroundColor: "#F0DDE1",
    alignItems: "center",
    justifyContent: "center",
  },
  heroFooterIconText: {
    color: "#762E42",
    fontSize: 12,
    fontWeight: "900",
  },
  heroFooterText: {
    color: "#F5E7E9",
    fontSize: 11,
    fontWeight: "600",
  },
  sectionHeading: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    marginBottom: 14,
  },
  sectionTitle: {
    color: "#35252A",
    fontSize: 18,
    fontWeight: "800",
  },
  sectionSubtitle: {
    color: "#8A7A7D",
    fontSize: 11,
    marginTop: 5,
  },
  resultCount: {
    color: "#946D76",
    fontSize: 10,
    fontWeight: "700",
    paddingBottom: 2,
  },
  searchContainer: {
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
    color: "#35252A",
    fontSize: 13,
    minHeight: 47,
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
  filterContainer: {
    paddingVertical: 15,
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 15,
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
    fontSize: 11,
    fontWeight: "700",
  },
  filterTextActive: {
    color: "#FFFFFF",
  },
  categoryList: {
    gap: 11,
  },
  categoryCard: {
    backgroundColor: "#FFF9F6",
    borderRadius: 17,
    borderWidth: 1,
    borderColor: "#EADBD9",
    overflow: "hidden",
  },
  categoryMain: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    gap: 12,
  },
  categoryIcon: {
    width: 43,
    height: 43,
    borderRadius: 14,
    backgroundColor: "#F1E5E4",
    alignItems: "center",
    justifyContent: "center",
  },
  categoryIconText: {
    color: "#762E42",
    fontSize: 21,
    fontWeight: "700",
  },
  categoryContent: {
    flex: 1,
    gap: 6,
  },
  categoryTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 7,
  },
  categoryTitle: {
    color: "#403035",
    fontSize: 14,
    fontWeight: "800",
  },
  statusPill: {
    backgroundColor: "#F1E8E5",
    borderRadius: 10,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  statusText: {
    color: "#88636D",
    fontSize: 8,
    fontWeight: "800",
  },
  categoryDescription: {
    color: "#88797C",
    fontSize: 10,
    lineHeight: 15,
  },
  tagRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 5,
    marginTop: 2,
  },
  tag: {
    backgroundColor: "#F8F0ED",
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 4,
  },
  tagText: {
    color: "#906D75",
    fontSize: 8,
    fontWeight: "700",
  },
  chevron: {
    color: "#946D76",
    fontSize: 24,
    paddingHorizontal: 2,
  },
  expandedContent: {
    borderTopWidth: 1,
    borderTopColor: "#EFE2DF",
    paddingHorizontal: 15,
    paddingVertical: 13,
    gap: 8,
  },
  expandedDescription: {
    color: "#655458",
    fontSize: 11,
    lineHeight: 17,
  },
  expandedNotice: {
    color: "#9A777E",
    fontSize: 10,
    lineHeight: 15,
  },
  emptyState: {
    alignItems: "center",
    backgroundColor: "#FFF9F6",
    borderRadius: 18,
    padding: 25,
    borderWidth: 1,
    borderColor: "#EADBD9",
  },
  emptyIcon: {
    color: "#946D76",
    fontSize: 30,
    marginBottom: 8,
  },
  emptyTitle: {
    color: "#49363B",
    fontSize: 15,
    fontWeight: "800",
  },
  emptyDescription: {
    color: "#88797C",
    fontSize: 11,
    lineHeight: 17,
    textAlign: "center",
    marginTop: 6,
  },
  resetButton: {
    backgroundColor: "#762E42",
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 9,
    marginTop: 15,
  },
  resetButtonText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "700",
  },
  guidanceCard: {
    flexDirection: "row",
    backgroundColor: "#F0E5E1",
    borderRadius: 18,
    padding: 16,
    marginTop: 25,
    gap: 13,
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
    fontSize: 14,
    fontWeight: "800",
  },
  guidanceDescription: {
    color: "#806E72",
    fontSize: 10,
    lineHeight: 16,
    marginTop: 5,
  },
  guidanceButton: {
    alignSelf: "flex-start",
    marginTop: 11,
    paddingVertical: 5,
  },
  guidanceButtonText: {
    color: "#762E42",
    fontSize: 11,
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
