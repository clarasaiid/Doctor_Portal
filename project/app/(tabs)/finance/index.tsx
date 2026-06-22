import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  ActivityIndicator,
  TouchableOpacity,
  Platform,
} from 'react-native';
import { Stack } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Download,
  MoreVertical,
} from 'lucide-react-native';
import Svg, { Path } from 'react-native-svg';
import type { FinanceOverview, FinanceOverviewRow } from '@/types/medical';
import { apiFetch } from '@/services/api';
import { useUser } from '@/contexts/user-context';
import { cp } from '@/constants/carepulse-theme';
import {
  buildMonthlyRevenue,
  buildDailySparkline,
  sparklinePath,
  patientInitials,
  statusLabel,
} from '@/utils/finance-charts';
import { exportFinancePdf } from '@/utils/finance-pdf';

function Sparkline({ values }: { values: number[] }) {
  const d = sparklinePath(values, 100, 24);
  if (!d) return <View style={{ height: 24 }} />;
  return (
    <Svg width="100%" height={24} viewBox="0 0 100 24" preserveAspectRatio="none">
      <Path d={d} fill="none" stroke={cp.primary} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}

function MetricCard({
  label,
  value,
  currency,
  accent,
  sparkValues,
}: {
  label: string;
  value: number;
  currency: string;
  accent?: boolean;
  sparkValues: number[];
}) {
  return (
    <View style={[styles.metricCard, accent && styles.metricCardAccent]}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={styles.metricValue} numberOfLines={1}>
        {value.toFixed(0)} {currency}
      </Text>
      <Sparkline values={sparkValues} />
    </View>
  );
}

function RevenueTrendsChart({ months }: { months: { label: string; value: number }[] }) {
  const max = Math.max(...months.map((m) => m.value), 1);

  return (
    <View style={styles.trendsCard}>
      <View style={styles.trendsHeader}>
        <Text style={styles.sectionTitle}>Revenue Trends</Text>
        <View style={styles.periodPill}>
          <Text style={styles.periodPillText}>6 months</Text>
        </View>
      </View>
      <View style={styles.chartArea}>
        <View style={styles.barsRow}>
          {months.map((m, i) => {
            const h = Math.max(6, (m.value / max) * 100);
            const isLast = i === months.length - 1;
            return (
              <View key={m.label} style={styles.barCol}>
                <View style={[styles.bar, { height: `${h}%` }, isLast && styles.barActive]} />
                <Text style={[styles.monthLabel, isLast && styles.monthLabelActive]}>{m.label}</Text>
              </View>
            );
          })}
        </View>
      </View>
    </View>
  );
}

function TransactionRow({ row, currency }: { row: FinanceOverviewRow; currency: string }) {
  const status = statusLabel(row);
  const total = row.consultationFee + row.expensesTotal;
  const isPaid = status === 'Paid';
  const isPending = status === 'Pending';

  return (
    <View style={styles.tableRow}>
      <View style={[styles.patientCell, { flex: 1.5 }]}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{patientInitials(row.patientName)}</Text>
        </View>
        <Text style={styles.patientName} numberOfLines={1}>{row.patientName}</Text>
      </View>
      <Text style={[styles.td, { flex: 0.85 }]}>{row.date}</Text>
      <Text style={[styles.tdBold, { flex: 0.7 }]}>{total.toFixed(0)}</Text>
      <Text style={[styles.td, { flex: 0.7 }]}>{row.amountPaid.toFixed(0)}</Text>
      <View style={{ flex: 0.8, alignItems: 'center' }}>
        <View
          style={[
            styles.statusChip,
            isPaid && styles.statusPaid,
            isPending && styles.statusPending,
            status === 'Partial' && styles.statusPartial,
          ]}
        >
          <Text
            style={[
              styles.statusChipText,
              isPaid && styles.statusPaidText,
              isPending && styles.statusPendingText,
              status === 'Partial' && styles.statusPartialText,
            ]}
          >
            {status}
          </Text>
        </View>
      </View>
      <View style={styles.moreBtn}>
        <MoreVertical size={14} color={cp.onSurfaceVariant} />
      </View>
    </View>
  );
}

export default function DoctorFinanceScreen() {
  const { userId, userName } = useUser();
  const [data, setData] = useState<FinanceOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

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

  const currency = data?.currency ?? 'EGP';
  const sparkline = useMemo(() => buildDailySparkline(data?.rows ?? []), [data?.rows]);
  const monthly = useMemo(() => buildMonthlyRevenue(data?.rows ?? []), [data?.rows]);
  const recentRows = useMemo(() => (data?.rows ?? []).slice(0, 20), [data?.rows]);

  const handleExport = async () => {
    if (!data || exporting) return;
    setExporting(true);
    try {
      await exportFinancePdf(data, userName || 'Doctor');
    } finally {
      setExporting(false);
    }
  };

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ headerShown: false }} />

      <View style={styles.content}>
        <View style={styles.pageHeader}>
          <View style={styles.pageHeaderText}>
            <Text style={styles.pageTitle}>Financial Overview</Text>
            <Text style={styles.pageSub}>Consultation fees, payments, and revenue trends.</Text>
          </View>
          {data ? (
            <TouchableOpacity
              style={[styles.exportBtn, exporting && styles.exportBtnDisabled]}
              onPress={handleExport}
              disabled={exporting}
            >
              <Download size={16} color={cp.primary} />
              <Text style={styles.exportBtnText}>{exporting ? 'Exporting…' : 'Export PDF'}</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {loading ? (
          <ActivityIndicator style={{ marginTop: 24 }} color={cp.primary} />
        ) : error ? (
          <View style={styles.errBanner}>
            <AlertCircle size={18} color={cp.error} />
            <Text style={styles.errText}>{error}</Text>
          </View>
        ) : data ? (
          <>
            <View style={styles.metricsRow}>
              <MetricCard
                label="Today"
                value={data.revenueToday ?? 0}
                currency={currency}
                accent
                sparkValues={sparkline}
              />
              <MetricCard label="This Week" value={data.revenueWeek ?? 0} currency={currency} sparkValues={sparkline} />
              <MetricCard label="This Month" value={data.revenueMonth ?? 0} currency={currency} sparkValues={sparkline} />
            </View>

            <View style={styles.middleRow}>
              <RevenueTrendsChart months={monthly} />
            </View>

            <View style={styles.tableCard}>
              <View style={styles.tableHeader}>
                <Text style={styles.sectionTitle}>Recent Transactions</Text>
                <Text style={styles.viewAll}>{data.rows.length} total</Text>
              </View>
              <View style={styles.tableHead}>
                <Text style={[styles.th, { flex: 1.5 }]}>Patient</Text>
                <Text style={[styles.th, { flex: 0.85 }]}>Date</Text>
                <Text style={[styles.th, { flex: 0.7 }]}>Total</Text>
                <Text style={[styles.th, { flex: 0.7 }]}>Paid</Text>
                <Text style={[styles.th, { flex: 0.8, textAlign: 'center' }]}>Status</Text>
                <View style={{ width: 24 }} />
              </View>
              <ScrollView style={styles.tableScroll} nestedScrollEnabled showsVerticalScrollIndicator>
                {recentRows.length === 0 ? (
                  <Text style={styles.empty}>No transactions yet</Text>
                ) : (
                  recentRows.map((row) => (
                    <TransactionRow key={row.appointmentId} row={row} currency={currency} />
                  ))
                )}
              </ScrollView>
            </View>
          </>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: cp.background, overflow: 'hidden' },
  content: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
    gap: 10,
    minHeight: 0,
  },
  pageHeader: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 10,
    flexShrink: 0,
  },
  pageHeaderText: { flex: 1, minWidth: 0 },
  pageTitle: { fontSize: 22, fontWeight: '700', color: cp.onSurface, letterSpacing: -0.3 },
  pageSub: { fontSize: 13, color: cp.onSurfaceVariant, marginTop: 2 },
  exportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: cp.primary,
  },
  exportBtnText: { fontSize: 13, fontWeight: '600', color: cp.primary },
  exportBtnDisabled: { opacity: 0.6 },
  metricsRow: {
    flexDirection: 'row',
    gap: 10,
    height: 96,
    flexShrink: 0,
  },
  metricCard: {
    flex: 1,
    backgroundColor: cp.surfaceContainerLowest,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: cp.cardBorder,
    padding: 10,
    justifyContent: 'space-between',
    minWidth: 0,
  },
  metricCardAccent: { borderLeftWidth: 3, borderLeftColor: cp.primary },
  metricLabel: {
    fontSize: 9,
    fontWeight: '600',
    color: cp.onSurfaceVariant,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  metricValue: { fontSize: 17, fontWeight: '700', color: cp.onSurface },
  middleRow: {
    flex: 1,
    flexDirection: 'row',
    gap: 10,
    minHeight: 0,
  },
  trendsCard: {
    flex: 1,
    backgroundColor: cp.surfaceContainerLowest,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: cp.cardBorder,
    padding: 12,
    minWidth: 0,
  },
  trendsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  sectionTitle: { fontSize: 14, fontWeight: '600', color: cp.onSurface },
  periodPill: {
    backgroundColor: cp.surfaceContainerLow,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  periodPillText: { fontSize: 10, fontWeight: '600', color: cp.onSurfaceVariant },
  chartArea: { flex: 1, minHeight: 0 },
  barsRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 6,
    paddingTop: 4,
  },
  barCol: { flex: 1, alignItems: 'center', height: '100%', justifyContent: 'flex-end' },
  bar: {
    width: '70%',
    backgroundColor: 'rgba(0, 74, 198, 0.28)',
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
    minHeight: 6,
  },
  barActive: { backgroundColor: cp.primaryContainer },
  monthLabel: { fontSize: 9, fontWeight: '700', color: cp.onSurfaceVariant, marginTop: 4 },
  monthLabelActive: { color: cp.primary },
  tableCard: {
    flex: 1.15,
    backgroundColor: cp.surfaceContainerLowest,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: cp.cardBorder,
    overflow: 'hidden',
    minHeight: 0,
  },
  tableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: cp.outlineVariant,
    flexShrink: 0,
  },
  viewAll: { fontSize: 11, fontWeight: '600', color: cp.primary },
  tableHead: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: cp.surfaceContainerLow,
    gap: 4,
    flexShrink: 0,
  },
  th: {
    fontSize: 9,
    fontWeight: '700',
    color: cp.onSurfaceVariant,
    letterSpacing: 0.3,
    textTransform: 'uppercase',
  },
  tableScroll: { flex: 1 },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: cp.outlineVariant,
    gap: 4,
  },
  patientCell: { flexDirection: 'row', alignItems: 'center', gap: 8, minWidth: 0 },
  avatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: cp.surfaceContainer,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 10, fontWeight: '800', color: cp.primary },
  patientName: { fontSize: 12, fontWeight: '600', color: cp.onSurface, flex: 1 },
  td: { fontSize: 11, color: cp.onSurfaceVariant },
  tdBold: { fontSize: 11, fontWeight: '700', color: cp.onSurface },
  statusChip: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  statusPaid: { backgroundColor: 'rgba(0, 106, 97, 0.1)' },
  statusPaidText: { color: '#006f66' },
  statusPending: { backgroundColor: 'rgba(120, 75, 0, 0.1)' },
  statusPendingText: { color: '#784b00' },
  statusPartial: { backgroundColor: 'rgba(0, 74, 198, 0.1)' },
  statusPartialText: { color: cp.primary },
  statusChipText: { fontSize: 9, fontWeight: '700', textTransform: 'uppercase' },
  moreBtn: { width: 24, alignItems: 'center' },
  empty: { textAlign: 'center', color: cp.onSurfaceVariant, padding: 20, fontSize: 12 },
  errBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#fef2f2',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#fecaca',
  },
  errText: { flex: 1, fontSize: 12, color: cp.error },
});
