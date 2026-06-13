import { StyleSheet, Text, View, ScrollView, TouchableOpacity, ActivityIndicator } from "react-native";
import { Stack } from "expo-router";
import { useState, useMemo, useEffect } from "react";
import { FontAwesome5 } from '@expo/vector-icons';
import Svg, { Path, Circle, Defs, LinearGradient, Stop, G, Text as SvgText } from "react-native-svg";
import {
  User, Calendar, Activity, Menu, SquareCheck, FileText,
  Users, Mail, Bell, Clock
} from "lucide-react-native";
import { useUser } from "@/contexts/user-context";
import type { Appointment, Patient } from "@/types/medical";
import { apiFetch } from "@/services/api";

const StethoscopeIcon = (props: any) => <FontAwesome5 name="stethoscope" {...props} />;


const financialData = {
  todaysRevenue: "4,250 EGP",
  weeklyRevenue: "28,500 EGP",
  avgPerPatient: "850 EGP",
  pendingPayments: "3,150 EGP",
  weeklyEarnings: [40, 60, 45, 80, 55, 70, 65], // Mock values for chart
};

const communicationItems = [
  { title: "Patient messages/chat", icon: Mail, color: "#3b82f6", bg: "#eff6ff", count: 3 },
  { title: "Internal staff messaging", icon: Users, color: "#a855f7", bg: "#f3e8ff", count: 5 },
  { title: "Email notifications", icon: Mail, color: "#f59e0b", bg: "#fef3c7", count: 12 },
  { title: "SMS reminders queue", icon: Bell, color: "#10b981", bg: "#d1fae5", count: 0 },
];

const todos = [
  { text: "Check patient report", priority: "High", color: "#ef4444" },
  { text: "Request for festive holiday", priority: "High", color: "#ef4444" },
  { text: "Order new medicine stock", priority: "Low", color: "#22c55e" },
  { text: "Remind for lunch in hotel", priority: "Normal", color: "#64748b" },
];

// --- Components ---

function AreaChart() {
  return (
    <View style={{ height: 120, marginTop: 10 }}>
      <Svg height="100%" width="100%" viewBox="0 0 300 100" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id="grad" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#3b82f6" stopOpacity="0.4" />
            <Stop offset="1" stopColor="#3b82f6" stopOpacity="0" />
          </LinearGradient>
          <LinearGradient id="grad2" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#ec4899" stopOpacity="0.4" />
            <Stop offset="1" stopColor="#ec4899" stopOpacity="0" />
          </LinearGradient>
        </Defs>
        <Path d="M0,80 C50,80 50,20 100,20 C150,20 150,60 200,60 C250,60 250,10 300,10 L300,100 L0,100 Z" fill="url(#grad2)" stroke="#ec4899" strokeWidth="2" />
        <Path d="M0,90 C60,90 60,40 120,40 C180,40 180,70 240,70 C280,70 280,30 300,30 L300,100 L0,100 Z" fill="url(#grad)" stroke="#3b82f6" strokeWidth="2" />
      </Svg>
    </View>
  );
}

// --- Components ---

interface DaySummary {
  date: string;
  hasSurgery: boolean;
  hasClinic: boolean;
  count: number;
  details: string;
}

function MiniCalendar({ appointments }: { appointments: Appointment[] }) {
  const [viewMode, setViewMode] = useState<'daily' | 'weekly' | 'monthly'>('weekly');
  const [selectedDay, setSelectedDay] = useState<DaySummary | null>(null);
  const { userId } = useUser();

  const days = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
  const today = new Date();

  const summaries = useMemo(() => {
    const data: Record<string, DaySummary> = {};
    appointments.filter(a => a.doctorId === userId).forEach(a => {
      const d = a.date;
      if (!data[d]) {
        data[d] = { date: d, hasSurgery: false, hasClinic: false, count: 0, details: '' };
      }
      data[d].count++;
      if (a.type === 'surgery') data[d].hasSurgery = true;
      else data[d].hasClinic = true;
      data[d].details = data[d].hasSurgery ? 'Surgery Scheduled' : 'Regular Clinic';
    });
    return data;
  }, [userId, appointments]);

  const { daysInView, leadingEmpty } = useMemo(() => {
    const ref = new Date();
    if (viewMode === 'monthly') {
      const y = ref.getFullYear();
      const m = ref.getMonth();
      const startOfMonth = new Date(y, m, 1);
      const endOfMonth = new Date(y, m + 1, 0);
      const leading = startOfMonth.getDay();
      const numDays = endOfMonth.getDate();
      return {
        daysInView: Array.from({ length: numDays }, (_, i) => new Date(y, m, i + 1)),
        leadingEmpty: Array(leading).fill(null)
      };
    }
    if (viewMode === 'weekly') {
      const start = new Date(ref);
      start.setDate(ref.getDate() - ref.getDay());
      return {
        daysInView: Array.from({ length: 7 }, (_, i) => {
          const d = new Date(start);
          d.setDate(start.getDate() + i);
          return d;
        }),
        leadingEmpty: []
      };
    }
    return { daysInView: [ref], leadingEmpty: [] };
  }, [viewMode]);

  const todayStr = today.toISOString().split('T')[0];
  const nextTodaySlot = useMemo(() => {
    return appointments
      .filter((a) => a.doctorId === userId && a.date === todayStr)
      .sort((a, b) => a.time.localeCompare(b.time))[0];
  }, [appointments, userId, todayStr]);

  return (
    <View style={miniCalStyles.container}>
      {selectedDay && (
        <TouchableOpacity style={miniCalStyles.tooltip} activeOpacity={1} onPress={() => setSelectedDay(null)}>
          <View style={miniCalStyles.tooltipArrow} />
          <Text style={miniCalStyles.tooltipTitle}>{selectedDay.hasSurgery ? 'Surgery day' : 'Clinic day'}</Text>
          <Text style={miniCalStyles.tooltipBody}>{new Date(selectedDay.date).toLocaleDateString()}</Text>
          <Text style={miniCalStyles.tooltipBody}>{selectedDay.count} Appointments</Text>
        </TouchableOpacity>
      )}

      <View style={miniCalStyles.header}>
        <View style={miniCalStyles.toggle}>
          {['daily', 'weekly', 'monthly'].map((m) => (
            <TouchableOpacity
              key={m}
              onPress={() => setViewMode(m as any)}
              style={[miniCalStyles.toggleBtn, viewMode === m && miniCalStyles.toggleActive]}
            >
              <Text style={[miniCalStyles.toggleText, viewMode === m && miniCalStyles.toggleTextActive]}>
                {m === 'daily' ? 'Day' : m === 'weekly' ? 'Week' : 'Month'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={miniCalStyles.monthText}>
            {viewMode === 'monthly'
              ? today.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
              : viewMode === 'weekly' && daysInView.length === 7
                ? `${daysInView[0].toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – ${daysInView[6].toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`
                : today.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
          </Text>
          {viewMode !== 'daily' && (
            <View style={miniCalStyles.inlineLegend}>
              <View style={miniCalStyles.legendItem}><View style={[miniCalStyles.dotSmall, { backgroundColor: '#ef4444' }]} /><Text style={miniCalStyles.legendText}>Surg</Text></View>
              <View style={miniCalStyles.legendItem}><View style={[miniCalStyles.dotSmall, { backgroundColor: '#3b82f6' }]} /><Text style={miniCalStyles.legendText}>Clin</Text></View>
            </View>
          )}
        </View>
      </View>

      <View style={miniCalStyles.grid}>
        {viewMode !== 'daily' ? (
          <>
            {days.map((d, i) => <Text key={`${d}-${i}`} style={miniCalStyles.dayLabel}>{d}</Text>)}
            {leadingEmpty.map((_, i) => <View key={`empty-${i}`} style={miniCalStyles.dayBox} />)}
            {daysInView.map((d, i) => {
              const dateStr = d.toISOString().split('T')[0];
              const summary = summaries[dateStr];
              const isToday = d.getDate() === today.getDate() && d.getMonth() === today.getMonth();
              const isMonthly = viewMode === 'monthly';

              return (
                <TouchableOpacity
                  key={i}
                  style={[
                    miniCalStyles.dayBox,
                    isToday && miniCalStyles.todayBox,
                    isMonthly && miniCalStyles.dayBoxSmall
                  ]}
                  onPress={() => summary && setSelectedDay(summary)}
                >
                  <Text style={[
                    miniCalStyles.dayText,
                    isToday && miniCalStyles.todayText,
                    isMonthly && { fontSize: 9 }
                  ]}>{d.getDate()}</Text>
                  <View style={miniCalStyles.indicatorRow}>
                    {summary?.hasSurgery && <View style={[miniCalStyles.dot, { backgroundColor: '#ef4444' }]} />}
                    {summary?.hasClinic && <View style={[miniCalStyles.dot, { backgroundColor: '#3b82f6' }]} />}
                  </View>
                </TouchableOpacity>
              );
            })}
          </>
        ) : (
          <View style={miniCalStyles.dailyView}>
            <View style={miniCalStyles.dailyPulse}>
              <View style={[miniCalStyles.pulseDot, { backgroundColor: summaries[todayStr]?.hasSurgery ? '#ef4444' : '#10b981' }]} />
              <Text style={miniCalStyles.dailyText}>Today: {summaries[todayStr]?.count || 0} slots</Text>
            </View>
            <View style={miniCalStyles.dailyMeta}>
              <Text style={miniCalStyles.dailySub}>
                {nextTodaySlot
                  ? `Next: ${nextTodaySlot.patientName} @ ${nextTodaySlot.time}`
                  : 'No appointments today'}
              </Text>
            </View>
          </View>
        )}
      </View>
    </View>
  );
}

const miniCalStyles = StyleSheet.create({
  container: { position: 'relative', flex: 1 },
  dayBoxSmall: { width: '14.28%', height: 20, alignItems: 'center', justifyContent: 'center', marginBottom: 0 },
  tooltip: {
    position: 'absolute', top: -10, left: 0, right: 0, backgroundColor: '#1e293b',
    borderRadius: 12, padding: 12, zIndex: 100,
    shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 10, elevation: 5
  },
  tooltipArrow: {
    position: 'absolute', bottom: -6, left: '50%', marginLeft: -6,
    width: 12, height: 12, backgroundColor: '#1e293b', transform: [{ rotate: '45deg' }]
  },
  tooltipTitle: { color: '#fff', fontSize: 13, fontWeight: '700', marginBottom: 4 },
  tooltipBody: { color: '#94a3b8', fontSize: 11, marginBottom: 2 },
  tooltipNote: { color: '#3b82f6', fontSize: 10, fontWeight: '600' },

  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 6 },
  monthText: { fontSize: 10, fontWeight: '700', color: '#1e293b' },
  toggle: { flexDirection: 'row', backgroundColor: '#f1f5f9', borderRadius: 8, padding: 2 },
  toggleBtn: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  toggleActive: { backgroundColor: '#fff', shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 2, elevation: 1 },
  toggleText: { fontSize: 9, fontWeight: '600', color: '#64748b' },
  toggleTextActive: { color: '#3b82f6' },

  inlineLegend: { flexDirection: 'row', gap: 6, marginTop: 2 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  dotSmall: { width: 4, height: 4, borderRadius: 2 },
  legendText: { fontSize: 8, color: '#64748b', fontWeight: '500' },

  grid: { flexDirection: 'row', flexWrap: 'wrap', flex: 1 },
  dayLabel: { width: '14.28%', textAlign: 'center', fontSize: 8, fontWeight: '700', color: '#94a3b8', marginBottom: 2 },
  dayBox: { width: '14.28%', height: 26, alignItems: 'center', justifyContent: 'center', marginBottom: 1 },
  dayText: { fontSize: 10, color: '#1e293b', fontWeight: '500' },
  todayBox: { backgroundColor: '#eff6ff', borderRadius: 6, borderWidth: 1, borderColor: '#3b82f6' },
  todayText: { color: '#3b82f6', fontWeight: '700' },

  indicatorRow: { flexDirection: 'row', gap: 2, marginTop: 0 },
  dot: { width: 3, height: 3, borderRadius: 1.5 },

  dailyView: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 6 },
  dailyPulse: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#f8fafc', padding: 8, borderRadius: 10, width: '100%' },
  pulseDot: { width: 6, height: 6, borderRadius: 3 },
  dailyText: { fontSize: 11, fontWeight: '700', color: '#1e293b' },
  dailyMeta: { width: '100%', paddingHorizontal: 4 },
  dailySub: { fontSize: 9, color: '#64748b' },
});

export default function DashboardScreen() {
  const { userId } = useUser();
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const todayDate = new Date().toISOString().split('T')[0];

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    Promise.all([apiFetch<Appointment[]>('/appointments/'), apiFetch<Patient[]>('/patients/')])
      .then(([ap, pat]) => {
        if (mounted) {
          setAppointments(ap);
          setPatients(pat);
          setLoadError(null);
        }
      })
      .catch((e) => {
        console.error(e);
        if (mounted) setLoadError(e instanceof Error ? e.message : 'Failed to load dashboard data');
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const statCards = useMemo(() => {
    const mineA = appointments.filter((a) => a.doctorId === userId);
    const mineP = patients.filter((p) => p.assignedDoctorId === userId);
    const surgeryUpcoming = mineA.filter(
      (a) => a.type === 'surgery' && a.date >= todayDate && a.status === 'scheduled'
    ).length;
    const todayAppts = mineA.filter((a) => a.date === todayDate).length;
    return [
      {
        title: 'Upcoming surgeries',
        value: String(surgeryUpcoming),
        sub: 'Scheduled (from server)',
        icon: StethoscopeIcon,
        color: '#3b82f6',
        bg: '#eff6ff',
      },
      {
        title: "Today's visits",
        value: String(todayAppts),
        sub: 'Appointments today',
        icon: Calendar,
        color: '#f59e0b',
        bg: '#fef3c7',
      },
      {
        title: 'My patients',
        value: String(mineP.length),
        sub: 'Assigned to you',
        icon: Activity,
        color: '#10b981',
        bg: '#d1fae5',
      },
    ];
  }, [appointments, patients, userId, todayDate]);

  const todayAppointments = useMemo(() => {
    return appointments
      .filter((a) => a.date === todayDate && a.doctorId === userId)
      .sort((a, b) => a.time.localeCompare(b.time));
  }, [appointments, userId, todayDate]);

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={styles.contentContainer}>
        {loadError && (
          <View style={styles.errorBanner}>
            <Text style={styles.errorBannerText}>{loadError}</Text>
          </View>
        )}
        {loading && (
          <View style={styles.loadingRow}>
            <ActivityIndicator color="#3b82f6" />
            <Text style={styles.loadingText}>Loading dashboard…</Text>
          </View>
        )}

        {/* ROW 1: STATUS CARDS */}
        <View style={styles.row}>
          {statCards.map((s, i) => (
            <View key={i} style={styles.statCard}>
              <View style={styles.statTop}>
                <View>
                  <Text style={styles.statTitle}>{s.title}</Text>
                  <View style={styles.statIconRow}>
                    <View style={[styles.iconBox, { backgroundColor: s.bg }]}>
                      <s.icon size={16} color={s.color} />
                    </View>
                    <Text style={styles.statValue}>{s.value}</Text>
                  </View>
                </View>
              </View>
              <Text style={[styles.statSub, { color: s.color }]}>{s.sub}</Text>
            </View>
          ))}
        </View>

        {/* ROW 2: CHARTS */}
        <View style={[styles.row, { flex: 1.2 }]}>
          <View style={[styles.card, { flex: 2 }]}>
            <View style={styles.cardHeader}>
              <Text style={[styles.cardTitle, { fontSize: 12 }]}>Analytics</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
                <Text style={{ fontSize: 9, color: '#64748b' }}>This week</Text>
                <FontAwesome5 name="chevron-down" size={8} color="#64748b" />
              </View>
            </View>

            <View style={{ flex: 1, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', paddingHorizontal: 4, paddingBottom: 12 }}>
              {[
                { d: 'Mon', a: 40, c: 10 },
                { d: 'Tue', a: 60, c: 5 },
                { d: 'Wed', a: 50, c: 15 },
                { d: 'Thu', a: 80, c: 10, l: '7' },
                { d: 'Fri', a: 50, c: 5 },
                { d: 'Sat', a: 30, c: 0 },
                { d: 'Sun', a: 20, c: 0 }
              ].map((day, i) => (
                <View key={i} style={{ alignItems: 'center', gap: 2, width: 20 }}>
                  {day.l && <Text style={{ fontSize: 10, fontWeight: '700', color: '#3b82f6', marginBottom: -4 }}>{day.l}</Text>}
                  <View style={{ width: 8, height: 60, borderRadius: 4, backgroundColor: '#f1f5f9', justifyContent: 'flex-end', overflow: 'hidden' }}>
                    <View style={{ width: '100%', height: `${day.a}%`, backgroundColor: '#a855f7' }}>
                      <View style={{ width: '100%', height: `${day.c}%`, backgroundColor: '#ec4899', position: 'absolute', bottom: 0 }} />
                    </View>
                  </View>
                  <Text style={{ fontSize: 9, color: '#94a3b8' }}>{day.d.charAt(0)}</Text>
                </View>
              ))}
            </View>

            <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 12, marginBottom: 12 }}>
              <View style={styles.legendItem}><View style={[styles.dot, { backgroundColor: '#a855f7' }]} /><Text style={styles.legendText}>Appointments</Text></View>
              <View style={styles.legendItem}><View style={[styles.dot, { backgroundColor: '#ec4899' }]} /><Text style={styles.legendText}>Cancelled</Text></View>
            </View>

            <View style={{ flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: '#f1f5f9', paddingTop: 8 }}>
              <View>
                <Text style={{ fontSize: 10, color: '#64748b', marginBottom: 2 }}>Patients</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Text style={{ fontSize: 14, fontWeight: '700', color: '#1e293b' }}>
                    {patients.filter((p) => p.assignedDoctorId === userId).length}
                  </Text>
                </View>
              </View>
              <View>
                <Text style={{ fontSize: 10, color: '#64748b', marginBottom: 2 }}>New-type visits</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Text style={{ fontSize: 14, fontWeight: '700', color: '#1e293b' }}>
                    {appointments.filter((a) => a.doctorId === userId && a.type === 'new').length}
                  </Text>
                </View>
              </View>
            </View>
          </View>

          <View style={[styles.card, { flex: 1 }]}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle}>Schedule</Text>
            </View>
            <MiniCalendar appointments={appointments} />
          </View>

          <View style={[styles.card, { flex: 1 }]}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle}>Financial Summary</Text>
            </View>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
                <View>
                  <Text style={{ fontSize: 10, color: '#64748b', marginBottom: 2 }}>Today's Revenue</Text>
                  <Text style={{ fontSize: 16, fontWeight: '700', color: '#1e293b' }}>{financialData.todaysRevenue}</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={{ fontSize: 10, color: '#64748b', marginBottom: 2 }}>Weekly Revenue</Text>
                  <Text style={{ fontSize: 16, fontWeight: '700', color: '#10b981' }}>{financialData.weeklyRevenue}</Text>
                </View>
              </View>

              <View style={{ height: 60, marginBottom: 12 }}>
                <BarChart data={financialData.weeklyEarnings} />
              </View>

              <View style={{ borderTopWidth: 1, borderTopColor: '#f1f5f9', paddingTop: 8, gap: 4 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={{ fontSize: 10, color: '#64748b' }}>Avg per Patient</Text>
                  <Text style={{ fontSize: 11, fontWeight: '600', color: '#1e293b' }}>{financialData.avgPerPatient}</Text>
                </View>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={{ fontSize: 10, color: '#64748b' }}>Pending Payments</Text>
                  <Text style={{ fontSize: 11, fontWeight: '600', color: '#ef4444' }}>{financialData.pendingPayments}</Text>
                </View>
              </View>
            </View>
          </View>
        </View>

        {/* ROW 3: LISTS */}
        <View style={[styles.row, { flex: 1 }]}>
          <View style={[styles.card, { flex: 1.8 }]}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle}>Todays Appointment</Text>
            </View>
            <View style={styles.tableHeader}>
              <Text style={[styles.th, { flex: 1.5 }]}>Patient Name</Text>
              <Text style={[styles.th, { flex: 1 }]}>Type</Text>
              <Text style={[styles.th, { flex: 1.2 }]}>Status</Text>
              <Text style={[styles.th, { flex: 1.3, textAlign: 'center' }]}>Actions</Text>
            </View>
            <ScrollView nestedScrollEnabled>
              {todayAppointments.map((a, i) => (
                <View key={i} style={styles.tableRow}>
                  <View style={{ flex: 1.5, flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                    <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: '#cbd5e1' }} />
                    <Text style={[styles.tdText, { fontSize: 10 }]} numberOfLines={1}>{a.patientName}</Text>
                  </View>
                  <Text style={[styles.td, { flex: 1, fontSize: 10 }]}>
                    {a.type === 'follow-up' ? 'Follow-up' : a.type === 'surgery' ? 'Surgery' : 'New'}
                  </Text>
                  <View style={{ flex: 1.2 }}>
                    <View style={[
                      styles.tag,
                      a.checkInStatus === 'waiting' && { backgroundColor: '#fee2e2' },
                      a.checkInStatus === 'in-progress' && { backgroundColor: '#fef3c7' },
                      a.checkInStatus === 'completed' && { backgroundColor: '#d1fae5' },
                    ]}>
                      <Text style={[
                        styles.tagText,
                        { fontSize: 8 },
                        a.checkInStatus === 'waiting' && { color: '#dc2626' },
                        a.checkInStatus === 'in-progress' && { color: '#d97706' },
                        a.checkInStatus === 'completed' && { color: '#059669' },
                      ]}>
                        {a.checkInStatus?.toUpperCase() || 'WAITING'}
                      </Text>
                    </View>
                  </View>
                  <View style={{ flex: 1.3, flexDirection: 'row', justifyContent: 'center', gap: 10 }}>
                    <TouchableOpacity onPress={() => alert(`Delaying ${a.patientName}'s appointment by 10 mins`)}>
                      <Clock size={16} color="#f59e0b" />
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => alert(`Opening EHR for ${a.patientName}`)}>
                      <FileText size={16} color="#ef4444" />
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </ScrollView>
          </View>

          <View style={[styles.card, { flex: 1 }]}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle}>Communication Center</Text>
            </View>
            <ScrollView nestedScrollEnabled>
              {communicationItems.map((item, i) => (
                <View key={i} style={styles.docRow}>
                  <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: item.bg, alignItems: 'center', justifyContent: 'center' }}>
                    <item.icon size={16} color={item.color} />
                  </View>
                  <View style={{ flex: 1, marginLeft: 10 }}>
                    <Text style={styles.docName}>{item.title}</Text>
                  </View>
                  {item.count > 0 && (
                    <View style={[styles.statusBadge, { backgroundColor: item.color }]}>
                      <Text style={[styles.statusText, { color: '#fff' }]}>{item.count}</Text>
                    </View>
                  )}
                </View>
              ))}
            </ScrollView>
          </View>

          <View style={[styles.card, { flex: 1 }]}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle}>To-Do List</Text>
            </View>
            <ScrollView nestedScrollEnabled>
              {todos.map((t, i) => (
                <View key={i} style={styles.todoRow}>
                  <SquareCheck size={16} color="#cbd5e1" />
                  <Text style={styles.todoText} numberOfLines={1}>{t.text}</Text>
                  <Text style={[styles.priorityText, { color: t.color }]}>{t.priority}</Text>
                </View>
              ))}
            </ScrollView>
          </View>
        </View>


      </View>
    </View>
  );
}


function BarChart({ data }: { data: number[] }) {
  const max = Math.max(...data);
  return (
    <View style={{ flex: 1, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', paddingHorizontal: 4 }}>
      {data.map((value, index) => (
        <View key={index} style={{ alignItems: 'center', flex: 1 }}>
          <View style={{
            width: 8,
            height: `${(value / max) * 100}%`,
            maxHeight: '100%',
            backgroundColor: '#3b82f6',
            borderRadius: 4,
            marginBottom: 4
          }} />
          <Text style={{ fontSize: 9, color: '#94a3b8' }}>{['M', 'T', 'W', 'T', 'F', 'S', 'S'][index]}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#eff6ff",
  },
  contentContainer: {
    flex: 1,
    padding: 12,
    gap: 12,
  },
  errorBanner: {
    backgroundColor: "#fef2f2",
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: "#fecaca",
  },
  errorBannerText: { fontSize: 12, color: "#b91c1c" },
  loadingRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  loadingText: { fontSize: 12, color: "#64748b" },
  row: {
    flexDirection: "row",
    gap: 12,
  },
  // STAT CARD
  statCard: {
    flex: 1,
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 12,
    shadowColor: "#000", shadowOpacity: 0.03, shadowRadius: 4, elevation: 1,
    justifyContent: 'center',
  },
  statTop: { marginBottom: 8 },
  statTitle: { fontSize: 13, color: "#64748b", fontWeight: "600", marginBottom: 4 },
  statIconRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  iconBox: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  statValue: { fontSize: 20, fontWeight: "700", color: "#1e293b" },
  statSub: { fontSize: 10, fontWeight: "500" },

  // GENERIC CARD
  card: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 12,
    shadowColor: "#000", shadowOpacity: 0.03, shadowRadius: 4, elevation: 1,
    overflow: 'hidden',
  },
  cardHeader: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8,
  },
  cardTitle: { fontSize: 13, fontWeight: "700", color: "#3b82f6" },

  // CHARTS
  legendRow: { flexDirection: 'row', justifyContent: 'center', gap: 12, marginTop: 4 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { fontSize: 10, color: '#64748b' },

  // GROUPS
  groupRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 2 },
  groupLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  groupBadge: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  groupBadgeText: { fontSize: 9, color: '#fff', fontWeight: '700' },
  groupLabel: { fontSize: 11, color: '#475569' },
  groupCount: { fontSize: 11, color: '#94a3b8' },

  // TABLE
  tableHeader: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: '#f1f5f9', paddingBottom: 4, marginBottom: 4 },
  th: { fontSize: 10, fontWeight: '700', color: '#64748b' },
  tableRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 4, borderBottomWidth: 1, borderBottomColor: '#f8fafc' },
  td: { fontSize: 11, color: '#1e293b' },
  tdText: { fontSize: 11, color: '#1e293b', fontWeight: '500' },
  tag: { backgroundColor: '#f1f5f9', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, alignSelf: 'flex-start' },
  tagText: { fontSize: 9, color: '#475569' },

  // DOCTORS
  docRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 4, borderBottomWidth: 1, borderBottomColor: '#f8fafc' },
  docName: { fontSize: 12, fontWeight: '600', color: '#1e293b' },
  docSub: { fontSize: 10, color: '#94a3b8' },
  statusBadge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  statusText: { fontSize: 9, fontWeight: '600' },

  // TODOS
  todoRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: '#f8fafc' },
  todoText: { flex: 1, fontSize: 11, color: '#475569' },
  priorityText: { fontSize: 10, fontWeight: '600' },

});
