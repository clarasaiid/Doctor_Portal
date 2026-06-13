import { StyleSheet, Text, View, ScrollView, RefreshControl, ActivityIndicator } from 'react-native';
import { Stack } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Wallet, TrendingUp, AlertCircle, Calendar, CalendarClock } from 'lucide-react-native';
import type { FinanceOverview } from '@/types/medical';
import { apiFetch } from '@/services/api';
import { useUser } from '@/contexts/user-context';

export default function DoctorFinanceScreen() {
  const { userId } = useUser();
  const [data, setData] = useState<FinanceOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(() => {
    setError(null);
    const q = encodeURIComponent(userId);
    return apiFetch<FinanceOverview>(`/finance/overview?doctor_id=${q}`)
      .then(setData)
      .catch((e) => {
        setError(e instanceof Error ? e.message : 'Failed to load');
        setData(null);
      });
  }, [userId]);

  useEffect(() => {
    setLoading(true);
    load().finally(() => setLoading(false));
  }, [load]);

  const onRefresh = () => {
    setRefreshing(true);
    load().finally(() => setRefreshing(false));
  };

  const currency = data?.currency ?? 'EGP';

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#3b82f6" />}
      >
        <Text style={styles.title}>Finance</Text>
        <Text style={styles.sub}>Your patients — consultation fees, payments, and balances</Text>

        {loading ? (
          <ActivityIndicator style={{ marginTop: 24 }} color="#3b82f6" />
        ) : error ? (
          <View style={styles.errBanner}>
            <AlertCircle size={18} color="#b91c1c" />
            <Text style={styles.errText}>{error}</Text>
          </View>
        ) : data ? (
          <>
            <Text style={styles.periodSectionTitle}>Revenue collected (by visit date)</Text>
            <View style={styles.row3}>
              <View style={[styles.periodCard, { borderTopColor: '#3b82f6' }]}>
                <Calendar size={18} color="#3b82f6" />
                <Text style={styles.periodLabel}>Today</Text>
                <Text style={styles.periodVal}>
                  {(data.revenueToday ?? 0).toFixed(0)} {currency}
                </Text>
              </View>
              <View style={[styles.periodCard, { borderTopColor: '#8b5cf6' }]}>
                <CalendarClock size={18} color="#8b5cf6" />
                <Text style={styles.periodLabel}>This week</Text>
                <Text style={styles.periodVal}>
                  {(data.revenueWeek ?? 0).toFixed(0)} {currency}
                </Text>
              </View>
              <View style={[styles.periodCard, { borderTopColor: '#0ea5e9' }]}>
                <Calendar size={18} color="#0ea5e9" />
                <Text style={styles.periodLabel}>This month</Text>
                <Text style={styles.periodVal}>
                  {(data.revenueMonth ?? 0).toFixed(0)} {currency}
                </Text>
              </View>
            </View>
            <Text style={styles.periodHint}>
              Week = Mon–Sun. Revenue = sum of payments recorded for visits on those dates (cancelled visits excluded).
            </Text>

            <View style={styles.row}>
              <View style={[styles.statCard, { borderLeftColor: '#10b981' }]}>
                <TrendingUp size={20} color="#10b981" />
                <Text style={styles.statLabel}>All-time collected</Text>
                <Text style={styles.statVal}>
                  {data.totalCollected.toFixed(0)} {currency}
                </Text>
              </View>
              <View style={[styles.statCard, { borderLeftColor: '#f59e0b' }]}>
                <Wallet size={20} color="#f59e0b" />
                <Text style={styles.statLabel}>Outstanding</Text>
                <Text style={styles.statVal}>
                  {data.totalOutstanding.toFixed(0)} {currency}
                </Text>
              </View>
            </View>
            <View style={styles.metaCard}>
              <Text style={styles.metaText}>
                {data.appointmentCount} appointment{data.appointmentCount === 1 ? '' : 's'} assigned to you
              </Text>
            </View>

            <Text style={styles.sectionTitle}>By appointment</Text>
            <View style={styles.tableCard}>
              <View style={styles.thead}>
                <Text style={[styles.th, { flex: 1.4 }]}>Patient</Text>
                <Text style={[styles.th, { flex: 0.85 }]}>Date</Text>
                <Text style={[styles.th, { flex: 0.65 }]}>Total</Text>
                <Text style={[styles.th, { flex: 0.65 }]}>Paid</Text>
                <Text style={[styles.th, { flex: 0.85 }]}>Due</Text>
              </View>
              {data.rows.length === 0 ? (
                <Text style={styles.empty}>No appointments</Text>
              ) : (
                data.rows.map((r) => (
                  <View key={r.appointmentId} style={styles.tr}>
                    <Text style={[styles.td, { flex: 1.4 }]} numberOfLines={2}>
                      {r.patientName}
                    </Text>
                    <Text style={[styles.td, { flex: 0.85 }]}>{r.date}</Text>
                    <Text style={[styles.td, { flex: 0.65 }]}>
                      {(r.consultationFee + r.expensesTotal).toFixed(0)}
                    </Text>
                    <Text style={[styles.td, { flex: 0.65 }]}>{r.amountPaid.toFixed(0)}</Text>
                    <Text style={[styles.td, { flex: 0.85, color: r.balanceDue > 0 ? '#b45309' : '#15803d' }]}>
                      {r.balanceDue.toFixed(0)}
                    </Text>
                  </View>
                ))
              )}
            </View>
            <Text style={styles.hint}>
              Totals include consultation fees and any extra charges recorded by reception for each visit.
            </Text>
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#eff6ff' },
  scroll: { padding: 12, paddingBottom: 40 },
  title: { fontSize: 20, fontWeight: '800', color: '#0f172a' },
  sub: { fontSize: 13, color: '#64748b', marginBottom: 16 },
  periodSectionTitle: { fontSize: 12, fontWeight: '700', color: '#475569', marginBottom: 10 },
  row3: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 8 },
  periodCard: {
    flexGrow: 1,
    flexBasis: '28%',
    minWidth: 100,
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderTopWidth: 3,
    gap: 4,
  },
  periodLabel: { fontSize: 10, fontWeight: '700', color: '#64748b', textTransform: 'uppercase' },
  periodVal: { fontSize: 15, fontWeight: '800', color: '#0f172a' },
  periodHint: { fontSize: 10, color: '#94a3b8', marginBottom: 14, lineHeight: 14 },
  row: { flexDirection: 'row', gap: 12, marginBottom: 12 },
  statCard: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderLeftWidth: 4,
    gap: 6,
  },
  statLabel: { fontSize: 11, color: '#64748b', fontWeight: '600' },
  statVal: { fontSize: 18, fontWeight: '800', color: '#0f172a' },
  metaCard: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 10,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  metaText: { fontSize: 12, color: '#64748b', textAlign: 'center' },
  sectionTitle: { fontSize: 14, fontWeight: '700', color: '#3b82f6', marginBottom: 10 },
  tableCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  thead: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: '#f1f5f9', paddingBottom: 8, marginBottom: 4 },
  th: { fontSize: 10, fontWeight: '700', color: '#64748b' },
  tr: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#f8fafc' },
  td: { fontSize: 11, color: '#0f172a' },
  empty: { textAlign: 'center', color: '#94a3b8', padding: 20 },
  errBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#fef2f2',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#fecaca',
  },
  errText: { flex: 1, fontSize: 12, color: '#b91c1c' },
  hint: { fontSize: 11, color: '#94a3b8', marginTop: 12, lineHeight: 16 },
});
