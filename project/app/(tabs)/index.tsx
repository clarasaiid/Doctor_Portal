import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  Pressable,
  ActivityIndicator,
  Linking,
  ScrollView,
} from "react-native";
import { Stack, router, useFocusEffect } from "expo-router";
import { useState, useMemo, useCallback, useEffect } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Newspaper,
  Filter,
} from "lucide-react-native";
import { useAuth } from "@/contexts/auth-context";
import { useMessages } from "@/contexts/messages-context";
import type { Appointment, Patient, FinanceOverview, PubMedArticle } from "@/types/medical";
import { apiFetch } from "@/services/api";
import PatientQueue from "@/components/PatientQueue";
import { localDateString } from "@/utils/date";
import { sortTodayQueue, queueStatus } from "@/utils/queue";
import { cp } from "@/constants/carepulse-theme";
import { useReadPublications } from "@/hooks/use-read-publications";
import {
  DASHBOARD_DEMO_MODE,
  DEMO_MESSAGES,
  DEMO_RESEARCH,
  DEMO_FINANCE,
  DEMO_VISIT_STATS,
  DEMO_WEEKLY_CHART,
  buildDemoAppointments,
} from "@/constants/dashboard-demo";

interface DaySummary {
  date: string;
  count: number;
}

function MiniCalendar({ appointments, doctorId }: { appointments: Appointment[]; doctorId: string }) {
  const [viewMonth, setViewMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const weekdays = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
  const today = new Date();

  const summaries = useMemo(() => {
    const data: Record<string, DaySummary> = {};
    appointments.filter((a) => a.doctorId === doctorId).forEach((a) => {
      if (!data[a.date]) data[a.date] = { date: a.date, count: 0 };
      data[a.date].count++;
    });
    return data;
  }, [doctorId, appointments]);

  const weeks = useMemo(() => {
    const y = viewMonth.getFullYear();
    const m = viewMonth.getMonth();
    const first = new Date(y, m, 1);
    const last = new Date(y, m + 1, 0);
    const leading = (first.getDay() + 6) % 7;
    const cells: (Date | null)[] = [
      ...Array(leading).fill(null),
      ...Array.from({ length: last.getDate() }, (_, i) => new Date(y, m, i + 1)),
    ];
    const trailing = (7 - (cells.length % 7)) % 7;
    for (let i = 0; i < trailing; i++) cells.push(null);
    const rows: (Date | null)[][] = [];
    for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));
    return rows;
  }, [viewMonth]);

  const goToMonth = (delta: number) => {
    setViewMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1));
  };

  return (
    <View style={calStyles.container}>
      <View style={calStyles.header}>
        <Text style={calStyles.monthTitle}>
          {viewMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
        </Text>
        <View style={calStyles.nav}>
          <TouchableOpacity style={calStyles.navBtn} onPress={() => goToMonth(-1)}>
            <ChevronLeft size={16} color={cp.onSurfaceVariant} />
          </TouchableOpacity>
          <TouchableOpacity style={calStyles.navBtn} onPress={() => goToMonth(1)}>
            <ChevronRight size={16} color={cp.onSurfaceVariant} />
          </TouchableOpacity>
        </View>
      </View>

      <View style={calStyles.weekdayRow}>
        {weekdays.map((d) => (
          <Text key={d} style={calStyles.weekday}>{d}</Text>
        ))}
      </View>

      <View style={calStyles.weeksBody}>
        {weeks.map((week, wi) => (
          <View key={wi} style={calStyles.weekRow}>
            {week.map((d, di) => {
              if (!d) return <View key={di} style={calStyles.dayCell} />;
              const dateStr = localDateString(d);
              const summary = summaries[dateStr];
              const isToday =
                d.getDate() === today.getDate() &&
                d.getMonth() === today.getMonth() &&
                d.getFullYear() === today.getFullYear();
              const hasAppt = (summary?.count ?? 0) > 0;

              return (
                <Pressable
                  key={di}
                  style={[calStyles.dayCell, isToday && calStyles.dayToday]}
                  onPress={() => router.push(`/appointments/${dateStr}`)}
                >
                  <Text style={[calStyles.dayText, isToday && calStyles.dayTextToday]}>{d.getDate()}</Text>
                  {hasAppt && !isToday && <View style={calStyles.apptDot} />}
                  {hasAppt && isToday && <View style={calStyles.apptDotToday} />}
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );
}

const calStyles = StyleSheet.create({
  container: { flex: 1, minHeight: 0 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  monthTitle: { fontSize: 15, fontWeight: '600', color: cp.onSurface },
  nav: { flexDirection: 'row', gap: 2 },
  navBtn: { padding: 4, borderRadius: 6 },
  weekdayRow: { flexDirection: 'row', marginBottom: 2 },
  weekday: {
    flex: 1,
    textAlign: 'center',
    fontSize: 9,
    fontWeight: '700',
    color: cp.onSurfaceVariant,
    paddingVertical: 4,
  },
  weeksBody: { flex: 1, minHeight: 0 },
  weekRow: { flex: 1, flexDirection: 'row', minHeight: 0 },
  dayCell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 0,
    position: 'relative',
  },
  dayToday: {
    backgroundColor: cp.primary,
    borderRadius: 999,
    marginHorizontal: 2,
  },
  dayText: { fontSize: 12, color: cp.onSurface },
  dayTextToday: { color: cp.onPrimary, fontWeight: '700' },
  apptDot: {
    position: 'absolute',
    bottom: 2,
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#996100',
  },
  apptDotToday: {
    position: 'absolute',
    bottom: 2,
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: cp.onPrimary,
  },
});

function MedicalResearchCard({
  articles,
  loading,
  error,
}: {
  articles: PubMedArticle[];
  loading: boolean;
  error: string | null;
}) {
  const { isRead, markRead, unreadCount } = useReadPublications();
  const unread = unreadCount(articles);

  const openArticle = async (article: PubMedArticle) => {
    if (!isRead(article.pmid)) {
      await markRead(article.pmid);
    }
    Linking.openURL(article.url).catch((e) => console.error('Failed to open PubMed link', e));
  };

  return (
    <View style={[styles.clinicalCard, styles.researchCard]}>
      <View style={styles.cardHeaderRow}>
        <View style={styles.researchTitleRow}>
          <Text style={styles.cardTitle}>Medical Research</Text>
          {unread > 0 && (
            <View style={styles.unreadBadge}>
              <Text style={styles.unreadBadgeText}>+{unread}</Text>
            </View>
          )}
        </View>
        <Newspaper size={18} color={cp.onSurfaceVariant} />
      </View>

      <View style={styles.researchBody}>
        {loading ? (
          <View style={styles.centered}>
            <ActivityIndicator size="small" color={cp.primary} />
          </View>
        ) : error ? (
          <Text style={styles.errorText}>{error}</Text>
        ) : articles.length === 0 ? (
          <Text style={styles.mutedText}>No articles found</Text>
        ) : (
          <ScrollView
            style={styles.researchScroll}
            contentContainerStyle={styles.researchScrollContent}
            showsVerticalScrollIndicator
            nestedScrollEnabled
          >
            {articles.map((article) => {
              const read = isRead(article.pmid);
              return (
                <TouchableOpacity
                  key={article.pmid}
                  style={[styles.researchRow, !read && styles.researchRowUnread]}
                  onPress={() => openArticle(article)}
                  activeOpacity={0.7}
                >
                  <Text
                    style={[styles.researchTitle, !read && styles.researchTitleUnread]}
                    numberOfLines={2}
                  >
                    {article.title}
                  </Text>
                  <Text
                    style={[styles.researchMeta, !read && styles.researchMetaUnread]}
                    numberOfLines={1}
                  >
                    {[article.journal || 'PubMed', article.pub_date].filter(Boolean).join(' · ')}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}
      </View>
    </View>
  );
}

function BarChart({ data, todayIndex }: { data: number[]; todayIndex: number }) {
  const max = Math.max(...data, 1);
  const labels = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  return (
    <View style={chartStyles.wrap}>
      <View style={chartStyles.bars}>
        {data.map((value, index) => {
          const h = Math.max(4, (value / max) * 56);
          const isToday = index === todayIndex;
          return (
            <View key={index} style={chartStyles.barCol}>
              <View
                style={[
                  chartStyles.bar,
                  { height: h },
                  isToday ? chartStyles.barToday : chartStyles.barDefault,
                ]}
              />
            </View>
          );
        })}
      </View>
      <View style={chartStyles.labels}>
        {labels.map((l, i) => (
          <Text key={i} style={[chartStyles.label, i === todayIndex && chartStyles.labelToday]}>{l}</Text>
        ))}
      </View>
    </View>
  );
}

const chartStyles = StyleSheet.create({
  wrap: { marginTop: 'auto' as const, paddingTop: 8 },
  bars: { flexDirection: 'row', alignItems: 'flex-end', height: 56, gap: 4, paddingHorizontal: 2 },
  barCol: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  bar: { width: '100%', borderTopLeftRadius: 3, borderTopRightRadius: 3 },
  barDefault: { backgroundColor: cp.outlineVariant },
  barToday: { backgroundColor: cp.primaryContainer },
  labels: { flexDirection: 'row', marginTop: 6, paddingHorizontal: 2 },
  label: { flex: 1, textAlign: 'center', fontSize: 9, fontWeight: '700', color: cp.onSurfaceVariant },
  labelToday: { color: cp.primary },
});

function formatRelativeTime(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const diffMs = Date.now() - d.getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min${mins === 1 ? '' : 's'} ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
}

type RecentMessageItem = {
  id: string;
  label: string;
  body: string;
  at?: string;
  unread: boolean;
  dotColor: string;
  href?: string;
};

function RecentMessagesCard() {
  const { staffMessages, patientThreads, peer } = useMessages();

  const items = useMemo(() => {
    const list: RecentMessageItem[] = [];

    if (staffMessages.length > 0) {
      const latest = staffMessages[staffMessages.length - 1];
      const fromPeer = latest.senderId === peer.id;
      list.push({
        id: `staff-${latest.id}`,
        label: peer.name || 'Receptionist',
        body: latest.body,
        at: latest.createdAt,
        unread: fromPeer && !latest.read,
        dotColor: fromPeer && !latest.read ? cp.error : cp.primary,
      });
    }

    for (const thread of patientThreads) {
      list.push({
        id: `patient-${thread.patientId}`,
        label: `Patient: ${thread.patientName}`,
        body: thread.lastMessage,
        at: thread.lastAt,
        unread: thread.unreadCount > 0,
        dotColor: thread.unreadCount > 0 ? cp.error : '#996100',
        href: '/messages?tab=patients',
      });
    }

    return list
      .sort((a, b) => {
        const ta = a.at ? new Date(a.at).getTime() : 0;
        const tb = b.at ? new Date(b.at).getTime() : 0;
        return tb - ta;
      })
      .slice(0, 4);
  }, [staffMessages, patientThreads, peer]);

  const displayItems = DASHBOARD_DEMO_MODE || items.length === 0 ? DEMO_MESSAGES : items;

  return (
    <View style={styles.messagesCard}>
      <View style={styles.messagesHeader}>
        <Text style={styles.cardTitle}>Recent Messages</Text>
        <TouchableOpacity onPress={() => router.push('/messages')}>
          <Text style={styles.viewAllLink}>View All</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.messagesGrid}>
        {displayItems.map((item) => (
          <TouchableOpacity
            key={item.id}
            style={styles.messageTile}
            onPress={() => router.push((item.href ?? '/messages') as '/messages')}
            activeOpacity={0.75}
          >
            <View style={[styles.messageDot, { backgroundColor: item.dotColor }]} />
            <View style={styles.messageTileBody}>
              <View style={styles.messageTileTop}>
                <Text style={styles.messageSender} numberOfLines={1}>
                  {item.label}
                </Text>
                <Text style={styles.messageTime}>{formatRelativeTime(item.at).toUpperCase()}</Text>
              </View>
              <Text style={styles.messagePreview} numberOfLines={1}>
                {item.body}
              </Text>
            </View>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

export default function DashboardScreen() {
  const { isReady, session } = useAuth();
  const doctorId = session?.userId ?? '';
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [finance, setFinance] = useState<FinanceOverview | null>(null);
  const [diabetesNews, setDiabetesNews] = useState<PubMedArticle[]>([]);
  const [newsLoading, setNewsLoading] = useState(true);
  const [newsError, setNewsError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const todayDate = localDateString();

  const loadDashboard = useCallback(() => {
    if (!doctorId) return;
    setLoading(true);
    Promise.all([
      apiFetch<Appointment[]>(`/appointments/?doctor_id=${encodeURIComponent(doctorId)}&limit=500`),
      apiFetch<Patient[]>('/patients/'),
      apiFetch<FinanceOverview>(`/finance/overview?doctor_id=${encodeURIComponent(doctorId)}`),
    ])
      .then(([ap, pat, fin]) => {
        setAppointments(ap);
        setPatients(pat);
        setFinance(fin);
        setLoadError(null);
      })
      .catch((e) => {
        console.error(e);
        setLoadError(e instanceof Error ? e.message : 'Failed to load dashboard data');
      })
      .finally(() => setLoading(false));
  }, [doctorId]);

  useEffect(() => {
    if (isReady && doctorId) loadDashboard();
  }, [isReady, doctorId, loadDashboard]);

  const loadDiabetesNews = useCallback(() => {
    setNewsLoading(true);
    apiFetch<PubMedArticle[]>('/news/diabetes?limit=8')
      .then((articles) => {
        setDiabetesNews(articles);
        setNewsError(null);
      })
      .catch((e) => {
        console.error(e);
        setNewsError(e instanceof Error ? e.message : 'Failed to load PubMed news');
      })
      .finally(() => setNewsLoading(false));
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (!doctorId) return;
      loadDashboard();
      loadDiabetesNews();
      const timer = setInterval(loadDashboard, 10000);
      const newsTimer = setInterval(loadDiabetesNews, 30 * 60 * 1000);
      return () => {
        clearInterval(timer);
        clearInterval(newsTimer);
      };
    }, [doctorId, loadDashboard, loadDiabetesNews])
  );

  const todayAppointments = useMemo(() => {
    const source = DASHBOARD_DEMO_MODE
      ? buildDemoAppointments(todayDate, doctorId)
      : appointments;
    return sortTodayQueue(source, todayDate);
  }, [appointments, todayDate, doctorId]);

  const calendarAppointments = useMemo(
    () => (DASHBOARD_DEMO_MODE ? buildDemoAppointments(todayDate, doctorId) : appointments),
    [appointments, todayDate, doctorId]
  );

  const visitStats = useMemo(() => {
    if (DASHBOARD_DEMO_MODE) return DEMO_VISIT_STATS;
    const booked = todayAppointments.filter((a) => a.status !== 'cancelled');
    const cancelled = todayAppointments.filter((a) => a.status === 'cancelled').length;
    const completed = todayAppointments.filter((a) => queueStatus(a) === 'completed').length;
    const remaining = Math.max(0, booked.length - completed);
    const progress = booked.length > 0 ? Math.round((completed / booked.length) * 100) : 0;
    const inProgress = booked.some((a) => {
      const s = queueStatus(a);
      return s === 'checked-in' || s === 'checked in' || s === 'in-progress';
    });
    return { booked: booked.length, completed, cancelled, remaining, progress, inProgress };
  }, [todayAppointments]);

  const displayFinance = DASHBOARD_DEMO_MODE ? DEMO_FINANCE : finance;
  const displayNews = DASHBOARD_DEMO_MODE ? DEMO_RESEARCH : diabetesNews;
  const newsBusy = DASHBOARD_DEMO_MODE ? false : newsLoading;
  const newsErr = DASHBOARD_DEMO_MODE ? null : newsError;
  const dashboardBusy = DASHBOARD_DEMO_MODE ? false : loading;
  const dashboardErr = DASHBOARD_DEMO_MODE ? null : loadError;

  const currency = displayFinance?.currency ?? 'EGP';
  const todayIndex = new Date().getDay() === 0 ? 6 : new Date().getDay() - 1;

  const weeklyChart = useMemo(() => {
    if (DASHBOARD_DEMO_MODE) return DEMO_WEEKLY_CHART;
    if (!finance?.rows.length) return [0, 0, 0, 0, 0, 0, 0];
    const ref = new Date();
    const start = new Date(ref);
    const day = ref.getDay();
    start.setDate(ref.getDate() - ((day + 6) % 7));
    start.setHours(0, 0, 0, 0);
    const buckets = Array(7).fill(0);
    for (const row of finance.rows) {
      const d = new Date(row.date);
      if (Number.isNaN(d.getTime()) || d < start) continue;
      const idx = (d.getDay() + 6) % 7;
      buckets[idx] += row.amountPaid;
    }
    return buckets;
  }, [finance]);

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ headerShown: false }} />

      <View style={styles.content}>
        {dashboardErr ? (
          <View style={styles.errorBanner}>
            <Text style={styles.errorBannerText}>{dashboardErr}</Text>
          </View>
        ) : null}

        {dashboardBusy ? (
          <View style={styles.loadingRow}>
            <ActivityIndicator color={cp.primary} size="small" />
          </View>
        ) : null}

        <View style={styles.topRow}>
          <View style={[styles.clinicalCard, styles.visitsCard]}>
            <View style={styles.cardHeaderRow}>
              <Text style={styles.cardTitle}>Today&apos;s Visits</Text>
              {visitStats.inProgress ? (
                <View style={[styles.pill, { backgroundColor: 'rgba(134, 242, 228, 0.35)' }]}>
                  <Text style={[styles.pillText, { color: cp.onSecondaryContainer }]}>In Progress</Text>
                </View>
              ) : null}
            </View>

            <View style={styles.statsRow}>
              <View style={styles.statBlock}>
                <Text style={styles.statValue}>{visitStats.booked}</Text>
                <Text style={styles.statLabel}>Total Booked</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statBlock}>
                <Text style={[styles.statValue, { color: cp.onSecondaryContainer }]}>{visitStats.completed}</Text>
                <Text style={styles.statLabel}>Completed</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statBlock}>
                <Text style={[styles.statValue, { color: cp.error }]}>{visitStats.cancelled}</Text>
                <Text style={styles.statLabel}>Cancellations</Text>
              </View>
            </View>

            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${visitStats.progress}%` as `${number}%` }]} />
            </View>
          </View>

          <MedicalResearchCard articles={displayNews} loading={newsBusy} error={newsErr} />
        </View>

        <View style={styles.bottomRow}>
          <View style={[styles.clinicalCard, styles.queueCard]}>
            <View style={styles.queueHeader}>
              <Text style={styles.cardTitle}>Patient Queue</Text>
              <Filter size={16} color={cp.onSurfaceVariant} />
            </View>
            <PatientQueue appointments={todayAppointments} patients={patients} />
          </View>

          <View style={[styles.clinicalCard, styles.calendarCard]}>
            <MiniCalendar appointments={calendarAppointments} doctorId={doctorId} />
          </View>

          <View style={[styles.clinicalCard, styles.financeCard]}>
            <Text style={styles.cardTitle}>Financial Summary</Text>

            <View style={styles.revenueBox}>
              <Text style={styles.revenueLabel}>Today&apos;s Revenue</Text>
              <Text style={styles.revenueValue}>
                {(displayFinance?.revenueToday ?? 0).toLocaleString('en-US', { maximumFractionDigits: 0 })} {currency}
              </Text>
            </View>

            <View style={styles.weeklyBox}>
              <Text style={styles.revenueLabel}>Weekly Forecast</Text>
              <Text style={styles.weeklyValue}>
                {(displayFinance?.revenueWeek ?? 0).toLocaleString('en-US', { maximumFractionDigits: 0 })} {currency}
              </Text>
            </View>

            <BarChart data={weeklyChart} todayIndex={todayIndex} />
          </View>
        </View>

        <RecentMessagesCard />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: cp.background, overflow: 'hidden' },
  content: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 6,
    paddingBottom: 10,
    gap: 10,
    minHeight: 0,
  },
  errorBanner: {
    backgroundColor: '#fef2f2',
    borderRadius: 10,
    padding: 8,
    borderWidth: 1,
    borderColor: '#fecaca',
  },
  errorBannerText: { fontSize: 12, color: cp.error },
  loadingRow: { height: 16, alignItems: 'center', justifyContent: 'center' },
  topRow: {
    flexDirection: 'row',
    gap: 14,
    height: 172,
    flexShrink: 0,
  },
  bottomRow: {
    flex: 1,
    flexDirection: 'row',
    gap: 14,
    minHeight: 0,
  },
  clinicalCard: {
    backgroundColor: cp.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: cp.cardBorder,
    borderRadius: 12,
    padding: 16,
    overflow: 'hidden',
  },
  visitsCard: { flex: 1, justifyContent: 'space-between' },
  researchCard: { flex: 1 },
  queueCard: {
    flex: 4,
    paddingHorizontal: 0,
    paddingBottom: 0,
    paddingTop: 0,
    flexDirection: 'column',
    minWidth: 0,
  },
  calendarCard: { flex: 5, minWidth: 0 },
  financeCard: { flex: 3, minWidth: 0, justifyContent: 'flex-start' },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  cardTitle: { fontSize: 15, fontWeight: '600', color: cp.onSurface },
  pill: { paddingHorizontal: 10, paddingVertical: 2, borderRadius: 999 },
  pillText: { fontSize: 11, fontWeight: '500' },
  statsRow: { flexDirection: 'row', alignItems: 'center', gap: 16, marginBottom: 12 },
  statBlock: { flex: 1 },
  statValue: { fontSize: 24, fontWeight: '700', color: cp.onSurface },
  statLabel: { fontSize: 10, color: cp.onSurfaceVariant, marginTop: 2, letterSpacing: 0.3 },
  statDivider: { width: 1, height: 32, backgroundColor: cp.outlineVariant },
  progressTrack: {
    height: 6,
    backgroundColor: cp.surfaceContainer,
    borderRadius: 999,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: cp.primaryContainer,
    borderRadius: 999,
  },
  queueHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: cp.outlineVariant,
    flexShrink: 0,
  },
  revenueBox: {
    backgroundColor: cp.surfaceContainerLow,
    borderRadius: 8,
    padding: 10,
    marginTop: 12,
    marginBottom: 10,
  },
  revenueLabel: {
    fontSize: 10,
    color: cp.onSurfaceVariant,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  revenueValue: { fontSize: 20, fontWeight: '700', color: cp.onSurface, marginTop: 2 },
  weeklyBox: { marginBottom: 4 },
  weeklyValue: { fontSize: 15, fontWeight: '600', color: cp.onSurface, marginTop: 2 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  errorText: { fontSize: 11, color: cp.error },
  mutedText: { fontSize: 11, color: cp.onSurfaceVariant },
  researchBody: { flex: 1, minHeight: 0 },
  researchTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  unreadBadge: {
    backgroundColor: cp.primaryContainer,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  unreadBadgeText: { fontSize: 11, fontWeight: '700', color: cp.onPrimary },
  researchScroll: { flex: 1 },
  researchScrollContent: { paddingBottom: 4, gap: 8 },
  researchRow: {
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: 8,
  },
  researchRowUnread: {
    backgroundColor: '#f1f5f9',
    opacity: 0.85,
  },
  researchTitle: { fontSize: 13, color: cp.onSurface, lineHeight: 18, fontWeight: '500' },
  researchTitleUnread: { color: '#94a3b8', fontWeight: '500' },
  researchMeta: { fontSize: 10, color: cp.onSurfaceVariant, marginTop: 2 },
  researchMetaUnread: { color: '#cbd5e1' },

  messagesCard: {
    backgroundColor: cp.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: cp.cardBorder,
    borderRadius: 12,
    padding: 14,
    flexShrink: 0,
    gap: 10,
  },
  messagesHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  viewAllLink: {
    fontSize: 11,
    fontWeight: '700',
    color: cp.primary,
  },
  messagesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  messageTile: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    flex: 1,
    minWidth: 200,
    padding: 10,
    borderRadius: 8,
    backgroundColor: cp.surfaceContainerLow,
    borderWidth: 1,
    borderColor: cp.outlineVariant,
  },
  messageDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginTop: 4,
    flexShrink: 0,
  },
  messageTileBody: { flex: 1, minWidth: 0 },
  messageTileTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 2,
  },
  messageSender: { fontSize: 11, fontWeight: '700', color: cp.onSurface, flex: 1 },
  messageTime: { fontSize: 9, color: cp.onSurfaceVariant, letterSpacing: 0.3 },
  messagePreview: { fontSize: 13, color: cp.onSurfaceVariant },
});
