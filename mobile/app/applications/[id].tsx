import { useMemo } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  Alert,
  Pressable,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from "react-native";

const COLORS = {
  background: "#F7F1EF",
  surface: "#FFF9F6",
  surfaceAlt: "#F0E5E1",
  primary: "#762E42",
  primaryLight: "#F3E5E8",
  text: "#35252A",
  muted: "#88777B",
  border: "#E9DAD7",
  success: "#477A60",
  warning: "#A77B3E",
  danger: "#A34D4D",
};

type ApplicationStatus =
  | "draft"
  | "submitted"
  | "under_review"
  | "action_required"
  | "approved"
  | "rejected";

type Application = {
  id: string;
  reference: string;
  course: string;
  institution: string;
  academicYear: string;
  applicant: string;
  submittedOn: string;
  updatedOn: string;
  status: ApplicationStatus;
  category: string;
  documents: {
    name: string;
    status: "received" | "pending" | "verified";
  }[];
};

const SAMPLE_APPLICATIONS: Record<string, Application> = {
  "MO-2026-001": {
    id: "MO-2026-001",
    reference: "MO-2026-001",
    course: "MBBS",
    institution: "Institution not assigned",
    academicYear: "2026–27",
    applicant: "Applicant",
    submittedOn: "Not submitted",
    updatedOn: "Sample record",
    status: "draft",
    category: "Undergraduate Medical Admission",
    documents: [
      { name: "Class 10 certificate", status: "pending" },
      { name: "Class 12 marksheet", status: "pending" },
      { name: "NEET scorecard", status: "pending" },
      { name: "Identity document", status: "pending" },
    ],
  },
};

const STATUS_CONFIG: Record<
  ApplicationStatus,
  { label: string; description: string; color: string; background: string }
> = {
  draft: {
    label: "Draft",
    description: "This application has not been submitted.",
    color: COLORS.muted,
    background: COLORS.surfaceAlt,
  },
  submitted: {
    label: "Submitted",
    description: "Your application has been submitted for processing.",
    color: "#356C88",
    background: "#E7F0F4",
  },
  under_review: {
    label: "Under review",
    description: "Your application is being reviewed.",
    color: COLORS.warning,
    background: "#F7EFDF",
  },
  action_required: {
    label: "Action required",
    description: "Additional information or documents may be required.",
    color: COLORS.danger,
    background: "#F8E8E7",
  },
  approved: {
    label: "Approved",
    description: "The application has been marked as approved.",
    color: COLORS.success,
    background: "#E7F1EA",
  },
  rejected: {
    label: "Rejected",
    description: "The application has been marked as rejected.",
    color: COLORS.danger,
    background: "#F8E8E7",
  },
};

function formatStatus(status: ApplicationStatus) {
  return STATUS_CONFIG[status];
}

function DetailRow({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  );
}

function StatusBadge({ status }: { status: ApplicationStatus }) {
  const config = formatStatus(status);

  return (
    <View
      style={[
        styles.statusBadge,
        { backgroundColor: config.background },
      ]}
    >
      <View
        style={[
          styles.statusIndicator,
          { backgroundColor: config.color },
        ]}
      />
      <Text style={[styles.statusText, { color: config.color }]}>
        {config.label}
      </Text>
    </View>
  );
}

function DocumentStatus({
  status,
}: {
  status: Application["documents"][number]["status"];
}) {
  const config = {
    received: {
      label: "Received",
      color: "#356C88",
      background: "#E7F0F4",
    },
    pending: {
      label: "Pending",
      color: COLORS.warning,
      background: "#F7EFDF",
    },
    verified: {
      label: "Verified",
      color: COLORS.success,
      background: "#E7F1EA",
    },
  }[status];

  return (
    <View style={[styles.documentBadge, { backgroundColor: config.background }]}>
      <Text style={[styles.documentBadgeText, { color: config.color }]}>
        {config.label}
      </Text>
    </View>
  );
}

export default function ApplicationDetailsScreen() {
  const router = useRouter();

  const params = useLocalSearchParams<{
    id?: string | string[];
  }>();

  const applicationId = Array.isArray(params.id)
    ? params.id[0]
    : params.id;

  const application = useMemo(() => {
    if (!applicationId) return undefined;
    return SAMPLE_APPLICATIONS[applicationId];
  }, [applicationId]);

  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/(tabs)/profile");
    }
  };

  const showPending = (feature: string) => {
    Alert.alert(
      "Feature unavailable",
      `${feature} is not connected to the application service yet.`,
    );
  };

  if (!application) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <StatusBar
          barStyle="dark-content"
          backgroundColor={COLORS.background}
        />

        <View style={styles.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={goBack}
            style={styles.backButton}
          >
            <Text style={styles.backArrow}>‹</Text>
          </Pressable>

          <Text style={styles.headerTitle}>Application details</Text>
        </View>

        <View style={styles.notFoundContainer}>
          <View style={styles.notFoundIcon}>
            <Text style={styles.notFoundIconText}>!</Text>
          </View>

          <Text style={styles.notFoundTitle}>
            Application not found
          </Text>

          <Text style={styles.notFoundDescription}>
            We couldn't find an application matching this reference.
            Check the application ID or return to your account.
          </Text>

          <Pressable
            accessibilityRole="button"
            onPress={() => router.replace("/(tabs)/profile")}
            style={styles.primaryButton}
          >
            <Text style={styles.primaryButtonText}>
              Return to Profile
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const status = formatStatus(application.status);

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar
        barStyle="dark-content"
        backgroundColor={COLORS.background}
      />

      {/* Header */}
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go back"
          onPress={goBack}
          style={styles.backButton}
        >
          <Text style={styles.backArrow}>‹</Text>
        </Pressable>

        <View style={styles.headerContent}>
          <Text style={styles.headerTitle}>Application details</Text>
          <Text style={styles.headerSubtitle}>
            Reference: {application.reference}
          </Text>
        </View>
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Sample data notice */}
        <View style={styles.sampleNotice}>
          <Text style={styles.sampleNoticeIcon}>ⓘ</Text>
          <Text style={styles.sampleNoticeText}>
            Preview record: this is sample application data, not a live
            application retrieved from the server.
          </Text>
        </View>

        {/* Application summary */}
        <View style={styles.heroCard}>
          <View style={styles.heroTop}>
            <View style={styles.courseIcon}>
              <Text style={styles.courseIconText}>M</Text>
            </View>

            <StatusBadge status={application.status} />
          </View>

          <Text style={styles.courseLabel}>COURSE APPLICATION</Text>
          <Text style={styles.courseTitle}>{application.course}</Text>

          <Text style={styles.institutionName}>
            {application.institution}
          </Text>

          <View style={styles.heroDivider} />

          <View style={styles.referenceRow}>
            <View>
              <Text style={styles.referenceLabel}>APPLICATION ID</Text>
              <Text style={styles.referenceValue}>
                {application.reference}
              </Text>
            </View>

            <View style={styles.yearContainer}>
              <Text style={styles.referenceLabel}>ACADEMIC YEAR</Text>
              <Text style={styles.referenceValue}>
                {application.academicYear}
              </Text>
            </View>
          </View>
        </View>

        {/* Current status */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>APPLICATION STATUS</Text>

          <View style={styles.statusCard}>
            <View style={styles.statusCardTop}>
              <View
                style={[
                  styles.largeStatusIcon,
                  { backgroundColor: status.background },
                ]}
              >
                <Text style={[styles.largeStatusIconText, { color: status.color }]}>
                  {application.status === "approved"
                    ? "✓"
                    : application.status === "rejected"
                      ? "×"
                      : application.status === "action_required"
                        ? "!"
                        : "•"}
                </Text>
              </View>

              <View style={styles.statusCardContent}>
                <Text style={styles.statusCardTitle}>
                  {status.label}
                </Text>
                <Text style={styles.statusCardDescription}>
                  {status.description}
                </Text>
              </View>
            </View>

            <View style={styles.statusMeta}>
              <Text style={styles.statusMetaLabel}>Last updated</Text>
              <Text style={styles.statusMetaValue}>
                {application.updatedOn}
              </Text>
            </View>
          </View>
        </View>

        {/* Applicant and course details */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>APPLICATION INFORMATION</Text>

          <View style={styles.infoCard}>
            <DetailRow
              label="Applicant"
              value={application.applicant}
            />
            <View style={styles.infoDivider} />

            <DetailRow
              label="Course"
              value={application.course}
            />
            <View style={styles.infoDivider} />

            <DetailRow
              label="Admission category"
              value={application.category}
            />
            <View style={styles.infoDivider} />

            <DetailRow
              label="Institution"
              value={application.institution}
            />
            <View style={styles.infoDivider} />

            <DetailRow
              label="Submitted on"
              value={application.submittedOn}
            />
          </View>
        </View>

        {/* Timeline */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>APPLICATION JOURNEY</Text>

          <View style={styles.timelineCard}>
            <TimelineItem
              title="Application created"
              description="A draft application record is available."
              state="current"
              last={false}
            />

            <TimelineItem
              title="Application submitted"
              description="Submission confirmation will appear here."
              state="upcoming"
              last={false}
            />

            <TimelineItem
              title="Document verification"
              description="Document review status will appear here."
              state="upcoming"
              last={false}
            />

            <TimelineItem
              title="Final decision"
              description="The official decision will appear here."
              state="upcoming"
              last
            />
          </View>
        </View>

        {/* Documents */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>DOCUMENT CHECKLIST</Text>

            <Text style={styles.documentCount}>
              {application.documents.filter(
                (document) => document.status === "verified",
              ).length}
              /{application.documents.length} verified
            </Text>
          </View>

          <View style={styles.infoCard}>
            {application.documents.map((document, index) => (
              <View key={document.name}>
                <View style={styles.documentRow}>
                  <View style={styles.documentIcon}>
                    <Text style={styles.documentIconText}>▤</Text>
                  </View>

                  <Text style={styles.documentName}>
                    {document.name}
                  </Text>

                  <DocumentStatus status={document.status} />
                </View>

                {index !== application.documents.length - 1 && (
                  <View style={styles.infoDivider} />
                )}
              </View>
            ))}
          </View>

          <Text style={styles.documentDisclaimer}>
            This checklist is illustrative. Confirm the actual document
            requirements with the relevant admission authority.
          </Text>
        </View>

        {/* Actions */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>APPLICATION ACTIONS</Text>

          <Pressable
            accessibilityRole="button"
            onPress={() => showPending("Document upload")}
            style={({ pressed }) => [
              styles.actionButton,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.actionIcon}>↑</Text>
            <View style={styles.actionContent}>
              <Text style={styles.actionTitle}>Upload documents</Text>
              <Text style={styles.actionDescription}>
                Submit required application documents
              </Text>
            </View>
            <Text style={styles.chevron}>›</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            onPress={() => showPending("Application receipt")}
            style={({ pressed }) => [
              styles.actionButton,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.actionIcon}>▧</Text>
            <View style={styles.actionContent}>
              <Text style={styles.actionTitle}>Application receipt</Text>
              <Text style={styles.actionDescription}>
                View or download your official receipt
              </Text>
            </View>
            <Text style={styles.chevron}>›</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            onPress={() => showPending("Application support")}
            style={({ pressed }) => [
              styles.actionButton,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.actionIcon}>?</Text>
            <View style={styles.actionContent}>
              <Text style={styles.actionTitle}>Get assistance</Text>
              <Text style={styles.actionDescription}>
                Request help with this application
              </Text>
            </View>
            <Text style={styles.chevron}>›</Text>
          </Pressable>
        </View>

        <View style={styles.footer}>
          <Text style={styles.footerBrand}>MEDORBITS</Text>
          <Text style={styles.footerText}>
            Learn. Explore. Advance.
          </Text>
          <Text style={styles.footerDisclaimer}>
            Application status shown here is illustrative until connected
            to the official application service.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function TimelineItem({
  title,
  description,
  state,
  last,
}: {
  title: string;
  description: string;
  state: "current" | "upcoming" | "complete";
  last: boolean;
}) {
  const isComplete = state === "complete";
  const isCurrent = state === "current";

  return (
    <View style={styles.timelineItem}>
      <View style={styles.timelineTrack}>
        <View
          style={[
            styles.timelineDot,
            isComplete && styles.timelineDotComplete,
            isCurrent && styles.timelineDotCurrent,
          ]}
        >
          {isComplete ? (
            <Text style={styles.timelineCheck}>✓</Text>
          ) : null}
        </View>

        {!last && <View style={styles.timelineLine} />}
      </View>

      <View style={styles.timelineContent}>
        <Text
          style={[
            styles.timelineTitle,
            state === "upcoming" && styles.timelineUpcoming,
          ]}
        >
          {title}
        </Text>

        <Text style={styles.timelineDescription}>
          {description}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 19,
    paddingTop: 12,
    paddingBottom: 14,
  },
  backButton: {
    width: 41,
    height: 41,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  backArrow: {
    color: COLORS.primary,
    fontSize: 29,
    lineHeight: 32,
    marginTop: -3,
  },
  headerContent: {
    flex: 1,
    marginLeft: 12,
  },
  headerTitle: {
    color: COLORS.text,
    fontSize: 17,
    fontWeight: "900",
  },
  headerSubtitle: {
    color: COLORS.muted,
    fontSize: 9,
    marginTop: 3,
  },
  scrollView: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 18,
    paddingTop: 5,
    paddingBottom: 35,
  },

  sampleNotice: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F7EFDF",
    borderWidth: 1,
    borderColor: "#E9D9B8",
    borderRadius: 12,
    padding: 11,
    marginBottom: 15,
  },
  sampleNoticeIcon: {
    color: COLORS.warning,
    fontSize: 15,
    fontWeight: "900",
    marginRight: 9,
  },
  sampleNoticeText: {
    flex: 1,
    color: "#80663E",
    fontSize: 9,
    lineHeight: 14,
  },

  heroCard: {
    backgroundColor: COLORS.primary,
    borderRadius: 20,
    padding: 19,
    overflow: "hidden",
  },
  heroTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  courseIcon: {
    width: 43,
    height: 43,
    borderRadius: 14,
    backgroundColor: "#92596A",
    borderWidth: 1,
    borderColor: "#B17D8B",
    alignItems: "center",
    justifyContent: "center",
  },
  courseIconText: {
    color: "#FFFFFF",
    fontSize: 20,
    fontWeight: "900",
  },
  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
  },
  statusIndicator: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusText: {
    fontSize: 9,
    fontWeight: "900",
  },
  courseLabel: {
    color: "#E4C9D0",
    fontSize: 8,
    fontWeight: "900",
    letterSpacing: 1.4,
    marginTop: 19,
  },
  courseTitle: {
    color: "#FFFFFF",
    fontSize: 27,
    fontWeight: "900",
    marginTop: 5,
  },
  institutionName: {
    color: "#EAD9DE",
    fontSize: 11,
    marginTop: 5,
  },
  heroDivider: {
    height: 1,
    backgroundColor: "#A16B7A",
    marginVertical: 17,
  },
  referenceRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  yearContainer: {
    alignItems: "flex-end",
  },
  referenceLabel: {
    color: "#D7B7C0",
    fontSize: 8,
    fontWeight: "800",
    letterSpacing: 0.8,
  },
  referenceValue: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "800",
    marginTop: 5,
  },

  section: {
    marginTop: 24,
  },
  sectionTitle: {
    color: "#987B82",
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 1.2,
    marginBottom: 11,
  },
  statusCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 15,
  },
  statusCardTop: {
    flexDirection: "row",
    alignItems: "center",
  },
  largeStatusIcon: {
    width: 43,
    height: 43,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  largeStatusIconText: {
    fontSize: 23,
    fontWeight: "900",
  },
  statusCardContent: {
    flex: 1,
    marginLeft: 12,
  },
  statusCardTitle: {
    color: COLORS.text,
    fontSize: 12,
    fontWeight: "900",
  },
  statusCardDescription: {
    color: COLORS.muted,
    fontSize: 9,
    lineHeight: 14,
    marginTop: 4,
  },
  statusMeta: {
    flexDirection: "row",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    marginTop: 14,
    paddingTop: 12,
  },
  statusMetaLabel: {
    color: COLORS.muted,
    fontSize: 9,
  },
  statusMetaValue: {
    color: COLORS.text,
    fontSize: 9,
    fontWeight: "800",
  },

  infoCard: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 16,
    paddingHorizontal: 14,
  },
  detailRow: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  detailLabel: {
    color: COLORS.muted,
    fontSize: 10,
    flex: 1,
  },
  detailValue: {
    color: COLORS.text,
    fontSize: 10,
    fontWeight: "800",
    textAlign: "right",
    flex: 1.3,
  },
  infoDivider: {
    height: 1,
    backgroundColor: "#F0E6E3",
  },

  timelineCard: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 16,
    padding: 16,
  },
  timelineItem: {
    flexDirection: "row",
    minHeight: 65,
  },
  timelineTrack: {
    width: 23,
    alignItems: "center",
  },
  timelineDot: {
    width: 15,
    height: 15,
    borderRadius: 8,
    backgroundColor: "#E8DEDC",
    borderWidth: 2,
    borderColor: "#D5C6C4",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 1,
  },
  timelineDotCurrent: {
    backgroundColor: COLORS.primary,
    borderColor: "#CDAAB4",
  },
  timelineDotComplete: {
    backgroundColor: COLORS.success,
    borderColor: COLORS.success,
  },
  timelineCheck: {
    color: "#FFFFFF",
    fontSize: 8,
    fontWeight: "900",
  },
  timelineLine: {
    position: "absolute",
    width: 2,
    top: 14,
    bottom: 0,
    backgroundColor: "#E8DEDC",
  },
  timelineContent: {
    flex: 1,
    paddingLeft: 9,
    paddingBottom: 17,
  },
  timelineTitle: {
    color: COLORS.text,
    fontSize: 10,
    fontWeight: "800",
  },
  timelineUpcoming: {
    color: "#9B8B8F",
  },
  timelineDescription: {
    color: COLORS.muted,
    fontSize: 9,
    lineHeight: 14,
    marginTop: 4,
  },

  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  documentCount: {
    color: COLORS.muted,
    fontSize: 9,
    fontWeight: "700",
    marginBottom: 11,
  },
  documentRow: {
    minHeight: 55,
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
  },
  documentIcon: {
    width: 31,
    height: 31,
    borderRadius: 10,
    backgroundColor: COLORS.surfaceAlt,
    alignItems: "center",
    justifyContent: "center",
  },
  documentIconText: {
    color: COLORS.primary,
    fontSize: 15,
  },
  documentName: {
    flex: 1,
    color: COLORS.text,
    fontSize: 9,
    fontWeight: "700",
  },
  documentBadge: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
  },
  documentBadgeText: {
    fontSize: 8,
    fontWeight: "900",
  },
  documentDisclaimer: {
    color: COLORS.muted,
    fontSize: 9,
    lineHeight: 14,
    marginTop: 9,
    paddingHorizontal: 3,
  },

  actionButton: {
    minHeight: 67,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    paddingHorizontal: 13,
    marginBottom: 9,
    flexDirection: "row",
    alignItems: "center",
  },
  actionIcon: {
    color: COLORS.primary,
    fontSize: 19,
    fontWeight: "900",
    width: 30,
    textAlign: "center",
  },
  actionContent: {
    flex: 1,
    marginLeft: 9,
  },
  actionTitle: {
    color: COLORS.text,
    fontSize: 10,
    fontWeight: "900",
  },
  actionDescription: {
    color: COLORS.muted,
    fontSize: 9,
    marginTop: 4,
  },
  chevron: {
    color: "#A78D93",
    fontSize: 22,
  },

  notFoundContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 28,
  },
  notFoundIcon: {
    width: 64,
    height: 64,
    borderRadius: 22,
    backgroundColor: COLORS.primaryLight,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 19,
  },
  notFoundIconText: {
    color: COLORS.primary,
    fontSize: 30,
    fontWeight: "900",
  },
  notFoundTitle: {
    color: COLORS.text,
    fontSize: 20,
    fontWeight: "900",
    textAlign: "center",
  },
  notFoundDescription: {
    color: COLORS.muted,
    fontSize: 11,
    lineHeight: 19,
    textAlign: "center",
    marginTop: 9,
    marginBottom: 23,
  },
  primaryButton: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 25,
    minHeight: 47,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryButtonText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "900",
  },

  footer: {
    alignItems: "center",
    marginTop: 28,
    gap: 6,
  },
  footerBrand: {
    color: COLORS.primary,
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 2,
  },
  footerText: {
    color: COLORS.muted,
    fontSize: 10,
  },
  footerDisclaimer: {
    color: "#A18F93",
    fontSize: 8,
    lineHeight: 13,
    textAlign: "center",
    marginTop: 5,
    maxWidth: 290,
  },
  pressed: {
    opacity: 0.78,
  },
});
