import { useMemo, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

type CareerItem = {
  id: string;
  title: string;
  description: string;
  category: string;
  icon: string;
  tags: string[];
  details: string;
};

const CAREER_PATHWAYS: CareerItem[] = [
  {
    id: "clinical",
    title: "Clinical Careers",
    description: "Explore patient-care and clinical professional pathways.",
    category: "Healthcare",
    icon: "⚕",
    tags: ["Doctors", "Clinical Practice"],
    details:
      "Explore clinical education pathways, professional requirements, recognised qualifications, and relevant career progression routes.",
  },
  {
    id: "nursing",
    title: "Nursing Careers",
    description: "Discover nursing education and professional opportunities.",
    category: "Healthcare",
    icon: "✚",
    tags: ["Nursing", "Patient Care"],
    details:
      "Learn about nursing qualifications, registration requirements, specialisations, and employment pathways.",
  },
  {
    id: "allied-health",
    title: "Allied Health",
    description: "Explore diagnostic, rehabilitation, and allied health roles.",
    category: "Healthcare",
    icon: "⌕",
    tags: ["Paramedical", "Diagnostics"],
    details:
      "Explore opportunities in medical laboratory technology, radiology, physiotherapy, and other allied health disciplines.",
  },
  {
    id: "pharmacy",
    title: "Pharmacy Careers",
    description: "Understand pharmacy education and career possibilities.",
    category: "Healthcare",
    icon: "✿",
    tags: ["Pharmacy", "Medicine"],
    details:
      "Review pharmacy qualifications, professional registration, industry roles, and further study options.",
  },
  {
    id: "public-health",
    title: "Public Health",
    description: "Explore community health, research, and health programmes.",
    category: "Healthcare",
    icon: "◎",
    tags: ["Research", "Community Health"],
    details:
      "Discover public health, epidemiology, health administration, research, and community programme pathways.",
  },
  {
    id: "technology",
    title: "Healthcare Technology",
    description: "Combine technology, data, and healthcare knowledge.",
    category: "Technology",
    icon: "⌘",
    tags: ["HealthTech", "Data"],
    details:
      "Explore health informatics, healthcare software, data analysis, digital health, and technology-enabled services.",
  },
  {
    id: "administration",
    title: "Healthcare Administration",
    description: "Explore management and hospital administration roles.",
    category: "Management",
    icon: "▤",
    tags: ["Management", "Operations"],
    details:
      "Learn about hospital operations, healthcare management, quality assurance, and administrative career routes.",
  },
  {
    id: "education",
    title: "Education & Research",
    description: "Explore teaching, academic, and research opportunities.",
    category: "Education",
    icon: "▧",
    tags: ["Teaching", "Research"],
    details:
      "Explore academic careers, research pathways, teaching qualifications, and institutional opportunities.",
  },
];

const FILTERS = [
  "All",
  "Healthcare",
  "Technology",
  "Management",
  "Education",
];

type ServiceItem = {
  id: string;
  title: string;
  description: string;
  icon: string;
};

const CAREER_SERVICES: ServiceItem[] = [
  {
    id: "assistance",
    title: "Career Assistance",
    description:
      "Guidance on career planning, qualifications, and professional pathways.",
    icon: "✦",
  },
  {
    id: "recruitment",
    title: "Recruitment Support",
    description:
      "Support for exploring suitable opportunities and recruitment processes.",
    icon: "▣",
  },
  {
    id: "resume",
    title: "Resume & Interview Preparation",
    description:
      "Prepare professional resumes and develop interview readiness.",
    icon: "▤",
  },
];

export default function CareersScreen() {
  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState("All");
  const [expandedPathway, setExpandedPathway] = useState<string | null>(null);

  const filteredPathways = useMemo(() => {
    const query = search.trim().toLowerCase();

    return CAREER_PATHWAYS.filter((item) => {
      const matchesSearch =
        !query ||
        item.title.toLowerCase().includes(query) ||
        item.description.toLowerCase().includes(query) ||
        item.tags.some((tag) => tag.toLowerCase().includes(query));

      const matchesFilter =
        activeFilter === "All" || item.category === activeFilter;

      return matchesSearch && matchesFilter;
    });
  }, [search, activeFilter]);

  const togglePathway = (id: string) => {
    setExpandedPathway((current) => (current === id ? null : id));
  };

  const handleServiceRequest = (serviceId: string) => {
    // Connect to the verified MedOrbits career-support request workflow.
    // Do not imply that a job application or recruitment request was submitted.
    void serviceId;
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
            <Text style={styles.eyebrow}>MEDORBITS • CAREER DEVELOPMENT</Text>
            <Text accessibilityRole="header" style={styles.title}>
              Careers
            </Text>
            <Text style={styles.subtitle}>
              Discover opportunities. Build skills. Plan your professional
              future.
            </Text>
          </View>

          <View style={styles.headerIcon}>
            <Text style={styles.headerIconText}>✦</Text>
          </View>
        </View>

        <View style={styles.heroCard}>
          <Text style={styles.heroEyebrow}>YOUR NEXT CHAPTER STARTS HERE</Text>
          <Text style={styles.heroTitle}>
            Turn your education into a career.
          </Text>
          <Text style={styles.heroDescription}>
            Explore professional pathways, understand qualification
            requirements, and access career development support.
          </Text>

          <View style={styles.heroDivider} />

          <View style={styles.heroFooter}>
            <Text style={styles.heroFooterIcon}>✓</Text>
            <Text style={styles.heroFooterText}>
              Career planning and professional guidance
            </Text>
          </View>
        </View>

        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionTitle}>Career pathways</Text>
            <Text style={styles.sectionSubtitle}>
              Explore fields aligned with your interests.
            </Text>
          </View>

          <Text style={styles.countText}>
            {filteredPathways.length} fields
          </Text>
        </View>

        <View style={styles.searchBox}>
          <Text style={styles.searchIcon}>⌕</Text>
          <TextInput
            accessibilityLabel="Search career pathways"
            style={styles.searchInput}
            value={search}
            onChangeText={setSearch}
            placeholder="Search careers, skills or fields"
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
          contentContainerStyle={styles.filters}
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

        <View style={styles.pathwayList}>
          {filteredPathways.length === 0 ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyIcon}>⌕</Text>
              <Text style={styles.emptyTitle}>No career pathways found</Text>
              <Text style={styles.emptyDescription}>
                Try another keyword or change the selected category.
              </Text>

              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setSearch("");
                  setActiveFilter("All");
                }}
                style={styles.resetButton}
              >
                <Text style={styles.resetButtonText}>Reset filters</Text>
              </Pressable>
            </View>
          ) : (
            filteredPathways.map((item) => {
              const expanded = expandedPathway === item.id;

              return (
                <View key={item.id} style={styles.pathwayCard}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded }}
                    onPress={() => togglePathway(item.id)}
                    style={styles.pathwayMain}
                  >
                    <View style={styles.pathwayIcon}>
                      <Text style={styles.pathwayIconText}>{item.icon}</Text>
                    </View>

                    <View style={styles.pathwayContent}>
                      <Text style={styles.pathwayTitle}>{item.title}</Text>
                      <Text style={styles.pathwayDescription}>
                        {item.description}
                      </Text>

                      <View style={styles.tagRow}>
                        {item.tags.map((tag) => (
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
                    <View style={styles.expandedSection}>
                      <Text style={styles.expandedText}>{item.details}</Text>
                      <Text style={styles.expandedNote}>
                        Specific qualifications, eligibility, and job
                        opportunities should be checked against the relevant
                        professional authority and employer.
                      </Text>
                    </View>
                  ) : null}
                </View>
              );
            })
          )}
        </View>

        <View style={styles.servicesSection}>
          <View style={styles.sectionHeader}>
            <View>
              <Text style={styles.sectionTitle}>Career support services</Text>
              <Text style={styles.sectionSubtitle}>
                Support for your professional journey.
              </Text>
            </View>
          </View>

          {CAREER_SERVICES.map((service) => (
            <View key={service.id} style={styles.serviceCard}>
              <View style={styles.serviceIcon}>
                <Text style={styles.serviceIconText}>{service.icon}</Text>
              </View>

              <View style={styles.serviceContent}>
                <Text style={styles.serviceTitle}>{service.title}</Text>
                <Text style={styles.serviceDescription}>
                  {service.description}
                </Text>

                <Pressable
                  accessibilityRole="button"
                  onPress={() => handleServiceRequest(service.id)}
                  style={styles.serviceAction}
                >
                  <Text style={styles.serviceActionText}>
                    Explore service →
                  </Text>
                </Pressable>
              </View>
            </View>
          ))}
        </View>

        <View style={styles.guidanceCard}>
          <Text style={styles.guidanceEyebrow}>PERSONALISED GUIDANCE</Text>
          <Text style={styles.guidanceTitle}>
            Not sure which career to choose?
          </Text>
          <Text style={styles.guidanceDescription}>
            Identify your interests, review qualification options, and plan
            your next educational or professional step.
          </Text>

          <Pressable
            accessibilityRole="button"
            onPress={() => {
              // Connect to the verified career-guidance form.
            }}
            style={styles.guidanceButton}
          >
            <Text style={styles.guidanceButtonText}>
              Request career guidance →
            </Text>
          </Pressable>
        </View>

        <View style={styles.disclaimerCard}>
          <Text style={styles.disclaimerTitle}>Career information notice</Text>
          <Text style={styles.disclaimerText}>
            Career pathways and professional requirements vary by
            qualification, institution, regulator, and employer. Listing a
            career does not guarantee employment, placement, eligibility, or
            recruitment.
          </Text>
        </View>

        <Text style={styles.footer}>
          MEDORBITS · Education, Careers & Recruitment Support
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
    marginBottom: 23,
  },
  headerText: {
    flex: 1,
    paddingRight: 10,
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
    letterSpacing: 1.4,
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
  heroDivider: {
    height: 1,
    backgroundColor: "#925566",
    marginTop: 19,
    marginBottom: 13,
  },
  heroFooter: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
  },
  heroFooterIcon: {
    width: 21,
    height: 21,
    borderRadius: 11,
    backgroundColor: "#F0DDE1",
    color: "#762E42",
    fontSize: 12,
    fontWeight: "900",
    textAlign: "center",
    textAlignVertical: "center",
    overflow: "hidden",
  },
  heroFooterText: {
    color: "#F5E7E9",
    fontSize: 10,
    fontWeight: "600",
  },
  sectionHeader: {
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
  countText: {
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
  filters: {
    paddingVertical: 15,
    gap: 8,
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
  pathwayList: {
    gap: 11,
  },
  pathwayCard: {
    backgroundColor: "#FFF9F6",
    borderRadius: 17,
    borderWidth: 1,
    borderColor: "#EADBD9",
    overflow: "hidden",
  },
  pathwayMain: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    gap: 11,
  },
  pathwayIcon: {
    width: 43,
    height: 43,
    borderRadius: 14,
    backgroundColor: "#F1E5E4",
    alignItems: "center",
    justifyContent: "center",
  },
  pathwayIconText: {
    color: "#762E42",
    fontSize: 21,
    fontWeight: "700",
  },
  pathwayContent: {
    flex: 1,
    gap: 6,
  },
  pathwayTitle: {
    color: "#403035",
    fontSize: 13,
    fontWeight: "800",
  },
  pathwayDescription: {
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
  expandedSection: {
    borderTopWidth: 1,
    borderTopColor: "#EFE2DF",
    paddingHorizontal: 15,
    paddingVertical: 13,
    gap: 8,
  },
  expandedText: {
    color: "#655458",
    fontSize: 11,
    lineHeight: 17,
  },
  expandedNote: {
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
  servicesSection: {
    marginTop: 29,
  },
  serviceCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    backgroundColor: "#FFF9F6",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#EADBD9",
    padding: 14,
    marginBottom: 10,
  },
  serviceIcon: {
    width: 39,
    height: 39,
    borderRadius: 13,
    backgroundColor: "#F1E5E4",
    alignItems: "center",
    justifyContent: "center",
  },
  serviceIconText: {
    color: "#762E42",
    fontSize: 19,
    fontWeight: "700",
  },
  serviceContent: {
    flex: 1,
  },
  serviceTitle: {
    color: "#49363B",
    fontSize: 13,
    fontWeight: "800",
  },
  serviceDescription: {
    color: "#88797C",
    fontSize: 10,
    lineHeight: 16,
    marginTop: 5,
  },
  serviceAction: {
    alignSelf: "flex-start",
    paddingVertical: 7,
    marginTop: 3,
  },
  serviceActionText: {
    color: "#762E42",
    fontSize: 10,
    fontWeight: "800",
  },
  guidanceCard: {
    backgroundColor: "#F0E5E1",
    borderRadius: 19,
    padding: 18,
    marginTop: 19,
  },
  guidanceEyebrow: {
    color: "#946D76",
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 1.3,
    marginBottom: 8,
  },
  guidanceTitle: {
    color: "#49363B",
    fontSize: 18,
    fontWeight: "800",
  },
  guidanceDescription: {
    color: "#806E72",
    fontSize: 11,
    lineHeight: 17,
    marginTop: 7,
  },
  guidanceButton: {
    alignSelf: "flex-start",
    backgroundColor: "#762E42",
    borderRadius: 11,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginTop: 15,
  },
  guidanceButtonText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "800",
  },
  disclaimerCard: {
    backgroundColor: "#F8EEDC",
    borderRadius: 15,
    padding: 15,
    marginTop: 16,
    borderWidth: 1,
    borderColor: "#EDE0C8",
  },
  disclaimerTitle: {
    color: "#705A36",
    fontSize: 12,
    fontWeight: "800",
    marginBottom: 6,
  },
  disclaimerText: {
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
