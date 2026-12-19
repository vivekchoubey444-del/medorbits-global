import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Stack, useLocalSearchParams, router } from 'expo-router';

const COLORS = {
  forest: '#162D25',
  forestLight: '#203B30',
  gold: '#D6B779',
  cream: '#F5EBD8',
  sand: '#E8DDC9',
  card: '#F9F2E6',
  muted: '#857E70',
  success: '#397653',
  warning: '#A87528',
  danger: '#A63D40',
  blue: '#426A91',
};

const API_BASE =
  process.env.EXPO_PUBLIC_API_BASE_URL ??
  'https://medorbits.in/api';

const APPLICATION_ENDPOINT =
  process.env.EXPO_PUBLIC_APPLICATION_ENDPOINT ??
  '/applications';

type ApplicationStatus =
  | 'draft'
  | 'submitted'
  | 'under_review'
  | 'documents_required'
  | 'approved'
  | 'rejected'
  | 'completed';

type ApplicationDocument = {
  id: string;
  name: string;
  status: 'uploaded' | 'verified' | 'rejected' | 'pending';
  uploadedAt?: string;
};

type ApplicationTimeline = {
  id: string;
  title: string;
  description: string;
  date?: string;
  completed: boolean;
};

type Application = {
  id: string;
  referenceNumber?: string;
  courseName: string;
  courseLevel?: string;
  institutionName?: string;
  admissionSession?: string;
  status: ApplicationStatus;
  submittedAt?: string;
  updatedAt?: string;
  applicantName?: string;
  documents: ApplicationDocument[];
  timeline: ApplicationTimeline[];
  remarks?: string;
  nextAction?: string;
};

function normalizeApplication(
  input: Record<string, unknown>
): Application {
  const rawDocuments = Array.isArray(input.documents)
    ? input.documents
    : [];

  const rawTimeline = Array.isArray(input.timeline)
    ? input.timeline
    : [];

  return {
    id: String(input.id ?? ''),
    referenceNumber: input.referenceNumber
      ? String(input.referenceNumber)
      : undefined,
    courseName: String(input.courseName ?? 'Course information unavailable'),
    courseLevel: input.courseLevel
      ? String(input.courseLevel)
      : undefined,
    institutionName: input.institutionName
      ? String(input.institutionName)
      : undefined,
    admissionSession: input.admissionSession
      ? String(input.admissionSession)
      : undefined,
    status: (
      input.status ?? 'submitted'
    ) as ApplicationStatus,
    submittedAt: input.submittedAt
      ? String(input.submittedAt)
      : undefined,
    updatedAt: input.updatedAt
      ? String(input.updatedAt)
      : undefined,
    applicantName: input.applicantName
      ? String(input.applicantName)
      : undefined,
    documents: rawDocuments.map((item, index) => {
      const document = item as Record<string, unknown>;

      return {
        id: String(document.id ?? index),
        name: String(document.name ?? 'Document'),
        status: (
          document.status ?? 'pending'
        ) as ApplicationDocument['status'],
        uploadedAt: document.uploadedAt
          ? String(document.uploadedAt)
          : undefined,
      };
    }),
    timeline: rawTimeline.map((item, index) => {
      const event = item as Record<string, unknown>;

      return {
        id: String(event.id ?? index),
        title: String(event.title ?? 'Application update'),
        description: String(event.description ?? ''),
        date: event.date ? String(event.date) : undefined,
        completed: Boolean(event.completed),
      };
    }),
    remarks: input.remarks
      ? String(input.remarks)
      : undefined,
    nextAction: input.nextAction
      ? String(input.nextAction)
      : undefined,
  };
}

function getStatusInfo(status: ApplicationStatus) {
  const statuses: Record<
    ApplicationStatus,
    { label: string; color: string; description: string }
  > = {
    draft: {
      label: 'Draft',
      color: COLORS.muted,
      description: 'Your application has not been submitted.',
    },
    submitted: {
      label: 'Submitted',
      color: COLORS.blue,
      description: 'Your application has been submitted successfully.',
    },
    under_review: {
      label: 'Under review',
      color: COLORS.warning,
      description: 'Your application is being reviewed.',
    },
    documents_required: {
      label: 'Documents required',
      color: COLORS.danger,
      description: 'Additional documents or corrections are required.',
    },
    approved: {
      label: 'Approved',
      color: COLORS.success,
      description: 'Your application has been approved.',
    },
    rejected: {
      label: 'Rejected',
      color: COLORS.danger,
      description: 'Your application was not approved.',
    },
    completed: {
      label: 'Completed',
      color: COLORS.success,
      description: 'Your application process is complete.',
    },
  };

  return statuses[status] ?? statuses.submitted;
}

function formatDate(value?: string) {
  if (!value) return 'Not available';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function SectionHeading({ children }: { children: string }) {
  return <Text style={styles.sectionHeading}>{children}</Text>;
}

function DocumentStatus({
  status,
}: {
  status: ApplicationDocument['status'];
}) {
  const config = {
    uploaded: {
      label: 'Uploaded',
      color: COLORS.blue,
    },
    verified: {
      label: 'Verified',
      color: COLORS.success,
    },
    rejected: {
      label: 'Rejected',
      color: COLORS.danger,
    },
    pending: {
      label: 'Pending',
      color: COLORS.warning,
    },
  };

  const item = config[status] ?? config.pending;

  return (
    <View
      style={[
        styles.documentBadge,
        { backgroundColor: `${item.color}18` },
      ]}
    >
      <Text style={[styles.documentBadgeText, { color: item.color }]}>
        {item.label}
      </Text>
    </View>
  );
}

export default function ApplicationDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();

  const [application, setApplication] =
    useState<Application | null>(null);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const loadApplication = useCallback(async () => {
    if (!id || typeof id !== 'string') {
      setError('Invalid application reference.');
      setLoading(false);
      return;
    }

    try {
      setError('');

      const response = await fetch(
        `${API_BASE}${APPLICATION_ENDPOINT}/${encodeURIComponent(id)}`,
        {
          method: 'GET',
          headers: {
            Accept: 'application/json',
          },
          credentials: 'omit',
        }
      );

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          result?.message ?? 'Unable to load application details.'
        );
      }

      const payload = result?.data ?? result?.application ?? result;

      if (!payload || typeof payload !== 'object') {
        throw new Error('Invalid application response.');
      }

      setApplication(normalizeApplication(payload));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Something went wrong while loading your application.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [id]);

  useEffect(() => {
    void loadApplication();
  }, [loadApplication]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    void loadApplication();
  }, [loadApplication]);

  const openDocuments = () => {
    router.push(`/applications/${id}/documents` as never);
  };

  const contactSupport = () => {
    router.push('/support' as never);
  };

  const requestCancellation = () => {
    Alert.alert(
      'Application cancellation',
      'Contact MedOrbits support to request cancellation. Cancellation may be subject to institutional rules and applicable fees.',
      [
        {
          text: 'Close',
          style: 'cancel',
        },
        {
          text: 'Contact support',
          onPress: contactSupport,
        },
      ]
    );
  };

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <StatusBar style="light" />
        <ActivityIndicator size="large" color={COLORS.gold} />
        <Text style={styles.loadingText}>
          Loading application details...
        </Text>
      </View>
    );
  }

  if (error || !application) {
    return (
      <View style={styles.centerContainer}>
        <StatusBar style="light" />
        <Text style={styles.errorIcon}>!</Text>
        <Text style={styles.errorTitle}>
          Unable to load application
        </Text>
        <Text style={styles.errorDescription}>
          {error || 'Application details are unavailable.'}
        </Text>

        <TouchableOpacity
          style={styles.primaryButton}
          onPress={() => {
            setLoading(true);
            void loadApplication();
          }}
        >
          <Text style={styles.primaryButtonText}>Try again</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.backLink}
          onPress={() => router.back()}
        >
          <Text style={styles.backLinkText}>Go back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const statusInfo = getStatusInfo(application.status);

  return (
    <View style={styles.container}>
      <StatusBar style="light" />

      <Stack.Screen
        options={{
          title: 'Application details',
          headerShown: false,
        }}
      />

      <View style={styles.header}>
        <View style={styles.headerTop}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <Text style={styles.backIcon}>‹</Text>
          </TouchableOpacity>

          <Text style={styles.headerTitle}>
            Application details
          </Text>

          <TouchableOpacity
            style={styles.refreshButton}
            onPress={onRefresh}
            accessibilityRole="button"
            accessibilityLabel="Refresh application"
          >
            <Text style={styles.refreshIcon}>↻</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.headerSubtitle}>
          Track your admission application
        </Text>
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={COLORS.forest}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        {/* Application overview */}

        <View style={styles.overviewCard}>
          <View style={styles.overviewTop}>
            <Text style={styles.overviewLabel}>
              APPLICATION REFERENCE
            </Text>

            <View
              style={[
                styles.statusBadge,
                { backgroundColor: `${statusInfo.color}20` },
              ]}
            >
              <View
                style={[
                  styles.statusDot,
                  { backgroundColor: statusInfo.color },
                ]}
              />
              <Text
                style={[
                  styles.statusText,
                  { color: statusInfo.color },
                ]}
              >
                {statusInfo.label}
              </Text>
            </View>
          </View>

          <Text style={styles.referenceNumber}>
            {application.referenceNumber ?? application.id}
          </Text>

          <Text style={styles.courseName}>
            {application.courseName}
          </Text>

          {application.institutionName ? (
            <Text style={styles.institutionName}>
              {application.institutionName}
            </Text>
          ) : null}

          <View style={styles.overviewDivider} />

          <View style={styles.overviewMeta}>
            <View style={styles.metaItem}>
              <Text style={styles.metaLabel}>Submitted on</Text>
              <Text style={styles.metaValue}>
                {formatDate(application.submittedAt)}
              </Text>
            </View>

            <View style={styles.metaItem}>
              <Text style={styles.metaLabel}>Last updated</Text>
              <Text style={styles.metaValue}>
                {formatDate(application.updatedAt)}
              </Text>
            </View>
          </View>
        </View>

        {/* Status information */}

        <View style={styles.statusCard}>
          <Text style={styles.statusCardTitle}>
            Current application status
          </Text>

          <Text style={styles.statusCardDescription}>
            {statusInfo.description}
          </Text>

          {application.nextAction ? (
            <View style={styles.nextActionBox}>
              <Text style={styles.nextActionLabel}>
                NEXT ACTION
              </Text>
              <Text style={styles.nextActionText}>
                {application.nextAction}
              </Text>
            </View>
          ) : null}
        </View>

        {/* Applicant details */}

        <SectionHeading>APPLICATION INFORMATION</SectionHeading>

        <View style={styles.sectionCard}>
          {application.applicantName ? (
            <InfoRow
              label="Applicant"
              value={application.applicantName}
            />
          ) : null}

          <InfoRow
            label="Course"
            value={application.courseName}
          />

          <InfoRow
            label="Course level"
            value={application.courseLevel ?? 'Not specified'}
          />

          <InfoRow
            label="Admission session"
            value={application.admissionSession ?? 'Not specified'}
          />

          <InfoRow
            label="Institution"
            value={application.institutionName ?? 'Not specified'}
            last
          />
        </View>

        {/* Documents */}

        <View style={styles.sectionHeaderRow}>
          <SectionHeading>DOCUMENTS</SectionHeading>

          <TouchableOpacity onPress={openDocuments}>
            <Text style={styles.viewAllText}>View all ›</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.sectionCard}>
          {application.documents.length === 0 ? (
            <Text style={styles.emptyText}>
              No document information is currently available.
            </Text>
          ) : (
            application.documents.map((document, index) => (
              <View
                key={document.id}
                style={[
                  styles.documentRow,
                  index === application.documents.length - 1 &&
                    styles.lastRow,
                ]}
              >
                <View style={styles.documentIcon}>
                  <Text style={styles.documentIconText}>PDF</Text>
                </View>

                <View style={styles.documentInfo}>
                  <Text style={styles.documentName}>
                    {document.name}
                  </Text>

                  <Text style={styles.documentDate}>
                    {document.uploadedAt
                      ? `Uploaded ${formatDate(document.uploadedAt)}`
                      : 'Upload date unavailable'}
                  </Text>
                </View>

                <DocumentStatus status={document.status} />
              </View>
            ))
          )}
        </View>

        {/* Timeline */}

        <SectionHeading>APPLICATION TIMELINE</SectionHeading>

        <View style={styles.timelineCard}>
          {application.timeline.length === 0 ? (
            <Text style={styles.emptyText}>
              No timeline updates are available yet.
            </Text>
          ) : (
            application.timeline.map((event, index) => (
              <View
                key={event.id}
                style={styles.timelineRow}
              >
                <View style={styles.timelineTrack}>
                  <View
                    style={[
                      styles.timelineDot,
                      event.completed && styles.timelineDotCompleted,
                    ]}
                  />

                  {index !== application.timeline.length - 1 ? (
                    <View style={styles.timelineLine} />
                  ) : null}
                </View>

                <View style={styles.timelineContent}>
                  <Text style={styles.timelineTitle}>
                    {event.title}
                  </Text>

                  {event.description ? (
                    <Text style={styles.timelineDescription}>
                      {event.description}
                    </Text>
                  ) : null}

                  {event.date ? (
                    <Text style={styles.timelineDate}>
                      {formatDate(event.date)}
                    </Text>
                  ) : null}
                </View>
              </View>
            ))
          )}
        </View>

        {/* Remarks */}

        {application.remarks ? (
          <>
            <SectionHeading>REVIEW REMARKS</SectionHeading>

            <View style={styles.remarksCard}>
              <Text style={styles.remarksText}>
                {application.remarks}
              </Text>
            </View>
          </>
        ) : null}

        {/* Actions */}

        <SectionHeading>NEED ASSISTANCE?</SectionHeading>

        <View style={styles.supportCard}>
          <Text style={styles.supportTitle}>
            Need help with this application?
          </Text>

          <Text style={styles.supportDescription}>
            Contact the MedOrbits support team for application-related
            assistance.
          </Text>

          <TouchableOpacity
            style={styles.primaryButton}
            onPress={contactSupport}
          >
            <Text style={styles.primaryButtonText}>
              Contact support
            </Text>
          </TouchableOpacity>
        </View>

        {!['approved', 'rejected', 'completed'].includes(
          application.status
        ) ? (
          <TouchableOpacity
            style={styles.cancelButton}
            onPress={requestCancellation}
          >
            <Text style={styles.cancelButtonText}>
              Request application cancellation
            </Text>
          </TouchableOpacity>
        ) : null}

        <Text style={styles.footerText}>
          MedOrbits Global · Application Services
        </Text>
      </ScrollView>
    </View>
  );
}

function InfoRow({
  label,
  value,
  last = false,
}: {
  label: string;
  value: string;
  last?: boolean;
}) {
  return (
    <View style={[styles.infoRow, last && styles.lastRow]}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.cream,
  },

  centerContainer: {
    flex: 1,
    backgroundColor: COLORS.forest,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 25,
  },

  loadingText: {
    color: COLORS.cream,
    marginTop: 14,
    fontSize: 13,
  },

  errorIcon: {
    width: 55,
    height: 55,
    lineHeight: 55,
    textAlign: 'center',
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: `${COLORS.danger}30`,
    color: COLORS.gold,
    fontSize: 30,
    fontWeight: '900',
    marginBottom: 18,
  },

  errorTitle: {
    color: COLORS.cream,
    fontSize: 19,
    fontWeight: '900',
    textAlign: 'center',
  },

  errorDescription: {
    color: COLORS.sand,
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 19,
    marginTop: 9,
    marginBottom: 20,
  },

  header: {
    backgroundColor: COLORS.forest,
    paddingTop: 55,
    paddingHorizontal: 20,
    paddingBottom: 24,
    borderBottomLeftRadius: 23,
    borderBottomRightRadius: 23,
  },

  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  backButton: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: COLORS.forestLight,
    alignItems: 'center',
    justifyContent: 'center',
  },

  backIcon: {
    color: COLORS.gold,
    fontSize: 32,
    lineHeight: 35,
  },

  headerTitle: {
    color: COLORS.cream,
    fontSize: 18,
    fontWeight: '900',
  },

  refreshButton: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: COLORS.forestLight,
    alignItems: 'center',
    justifyContent: 'center',
  },

  refreshIcon: {
    color: COLORS.gold,
    fontSize: 25,
  },

  headerSubtitle: {
    color: COLORS.gold,
    fontSize: 11,
    marginTop: 11,
    marginLeft: 3,
  },

  scrollView: {
    flex: 1,
  },

  content: {
    padding: 18,
    paddingBottom: 35,
  },

  overviewCard: {
    backgroundColor: COLORS.forest,
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.gold,
    marginBottom: 15,
  },

  overviewTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
  },

  overviewLabel: {
    color: COLORS.gold,
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1.2,
  },

  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
  },

  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 6,
  },

  statusText: {
    fontSize: 10,
    fontWeight: '900',
  },

  referenceNumber: {
    color: COLORS.gold,
    fontSize: 13,
    fontWeight: '800',
    marginTop: 14,
  },

  courseName: {
    color: COLORS.cream,
    fontSize: 19,
    fontWeight: '900',
    marginTop: 9,
    lineHeight: 26,
  },

  institutionName: {
    color: COLORS.sand,
    fontSize: 12,
    marginTop: 6,
  },

  overviewDivider: {
    height: 1,
    backgroundColor: '#FFFFFF20',
    marginVertical: 17,
  },

  overviewMeta: {
    flexDirection: 'row',
    gap: 20,
  },

  metaItem: {
    flex: 1,
  },

  metaLabel: {
    color: COLORS.sand,
    fontSize: 10,
  },

  metaValue: {
    color: COLORS.cream,
    fontSize: 12,
    fontWeight: '800',
    marginTop: 5,
  },

  statusCard: {
    backgroundColor: '#EEE5D4',
    borderRadius: 15,
    padding: 16,
    marginBottom: 24,
    borderLeftWidth: 4,
    borderLeftColor: COLORS.gold,
  },

  statusCardTitle: {
    color: COLORS.forest,
    fontSize: 13,
    fontWeight: '900',
  },

  statusCardDescription: {
    color: COLORS.muted,
    fontSize: 11,
    lineHeight: 18,
    marginTop: 7,
  },

  nextActionBox: {
    backgroundColor: COLORS.card,
    borderRadius: 10,
    padding: 11,
    marginTop: 13,
  },

  nextActionLabel: {
    color: COLORS.warning,
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1,
  },

  nextActionText: {
    color: COLORS.forest,
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 18,
    marginTop: 5,
  },

  sectionHeading: {
    color: COLORS.forestLight,
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1.3,
    marginBottom: 10,
  },

  sectionCard: {
    backgroundColor: COLORS.card,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: COLORS.sand,
    paddingHorizontal: 15,
    marginBottom: 23,
  },

  infoRow: {
    minHeight: 57,
    justifyContent: 'center',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.sand,
    paddingVertical: 9,
  },

  infoLabel: {
    color: COLORS.muted,
    fontSize: 10,
  },

  infoValue: {
    color: COLORS.forest,
    fontSize: 12,
    fontWeight: '800',
    marginTop: 5,
  },

  lastRow: {
    borderBottomWidth: 0,
  },

  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  viewAllText: {
    color: COLORS.success,
    fontSize: 11,
    fontWeight: '900',
    marginBottom: 10,
  },

  documentRow: {
    minHeight: 69,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.sand,
    paddingVertical: 9,
  },

  documentIcon: {
    width: 37,
    height: 37,
    borderRadius: 10,
    backgroundColor: COLORS.sand,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 11,
  },

  documentIconText: {
    color: COLORS.forest,
    fontSize: 10,
    fontWeight: '900',
  },

  documentInfo: {
    flex: 1,
    paddingRight: 8,
  },

  documentName: {
    color: COLORS.forest,
    fontSize: 11,
    fontWeight: '800',
  },

  documentDate: {
    color: COLORS.muted,
    fontSize: 9,
    marginTop: 5,
  },

  documentBadge: {
    borderRadius: 20,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },

  documentBadgeText: {
    fontSize: 9,
    fontWeight: '900',
  },

  emptyText: {
    color: COLORS.muted,
    fontSize: 11,
    lineHeight: 18,
    paddingVertical: 17,
  },

  timelineCard: {
    backgroundColor: COLORS.card,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: COLORS.sand,
    padding: 16,
    marginBottom: 23,
  },

  timelineRow: {
    flexDirection: 'row',
    minHeight: 76,
  },

  timelineTrack: {
    width: 22,
    alignItems: 'center',
  },

  timelineDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: COLORS.muted,
    backgroundColor: COLORS.card,
    marginTop: 2,
  },

  timelineDotCompleted: {
    backgroundColor: COLORS.success,
    borderColor: COLORS.success,
  },

  timelineLine: {
    flex: 1,
    width: 2,
    backgroundColor: COLORS.sand,
    marginVertical: 4,
  },

  timelineContent: {
    flex: 1,
    paddingLeft: 10,
    paddingBottom: 17,
  },

  timelineTitle: {
    color: COLORS.forest,
    fontSize: 12,
    fontWeight: '900',
  },

  timelineDescription: {
    color: COLORS.muted,
    fontSize: 10,
    lineHeight: 16,
    marginTop: 5,
  },

  timelineDate: {
    color: COLORS.warning,
    fontSize: 9,
    fontWeight: '800',
    marginTop: 6,
  },

  remarksCard: {
    backgroundColor: '#EEE5D4',
    borderRadius: 14,
    padding: 15,
    marginBottom: 23,
  },

  remarksText: {
    color: COLORS.forest,
    fontSize: 12,
    lineHeight: 19,
  },

  supportCard: {
    backgroundColor: COLORS.forest,
    borderRadius: 16,
    padding: 17,
    marginBottom: 16,
  },

  supportTitle: {
    color: COLORS.cream,
    fontSize: 14,
    fontWeight: '900',
  },

  supportDescription: {
    color: COLORS.sand,
    fontSize: 11,
    lineHeight: 18,
    marginTop: 7,
    marginBottom: 15,
  },

  primaryButton: {
    backgroundColor: COLORS.gold,
    borderRadius: 11,
    paddingHorizontal: 20,
    paddingVertical: 13,
    alignItems: 'center',
    minWidth: 140,
  },

  primaryButtonText: {
    color: COLORS.forest,
    fontSize: 12,
    fontWeight: '900',
  },

  backLink: {
    padding: 14,
  },

  backLinkText: {
    color: COLORS.gold,
    fontSize: 12,
    fontWeight: '800',
  },

  cancelButton: {
    borderWidth: 1,
    borderColor: COLORS.danger,
    borderRadius: 12,
    padding: 14,
    alignItems: 'center',
    marginBottom: 22,
  },

  cancelButtonText: {
    color: COLORS.danger,
    fontSize: 11,
    fontWeight: '800',
  },

  footerText: {
    textAlign: 'center',
    color: COLORS.muted,
    fontSize: 10,
    marginTop: 5,
  },
});
