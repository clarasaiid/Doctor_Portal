import { StyleSheet, Text, View, ScrollView, TouchableOpacity, ActivityIndicator, RefreshControl } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  FlaskConical,
  Calendar,
  AlertTriangle,
  CheckCheck,
  AlertCircle,
} from 'lucide-react-native';
import type { Alert, Patient } from '@/types/medical';
import { apiFetch } from '@/services/api';
import { useUser } from '@/contexts/user-context';
import { useNotifications } from '@/contexts/notifications-context';
import { theme } from '@/constants/theme';

type Filter = 'all' | 'unread';

const SEVERITY_STYLES: Record<Alert['severity'], { border: string; bg: string; color: string; label: string }> = {
  critical: { border: '#ef4444', bg: '#fef2f2', color: '#b91c1c', label: 'Critical' },
  high: { border: '#f97316', bg: '#fff7ed', color: '#c2410c', label: 'High' },
  medium: { border: '#f59e0b', bg: '#fffbeb', color: '#b45309', label: 'Medium' },
  low: { border: '#22c55e', bg: '#f0fdf4', color: '#15803d', label: 'Low' },
};

function typeIcon(type: Alert['type']) {
  switch (type) {
    case 'lab':
      return FlaskConical;
    case 'follow-up':
      return Calendar;
    case 'risk':
      return AlertTriangle;
    default:
      return Bell;
  }
}

function formatWhen(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const diffMs = Date.now() - d.getTime();
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

interface NotificationsPanelProps {
  /** Receptionist sees all clinic alerts; doctor sees assigned patients only */
  scope?: 'doctor' | 'clinic';
}

export default function NotificationsPanel({ scope = 'doctor' }: NotificationsPanelProps) {
  const { userId } = useUser();
  const { decrementUnread, clearUnread, refresh: refreshBadge } = useNotifications();
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [filter, setFilter] = useState<Filter>('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [alertData, patientData] = await Promise.all([
        apiFetch<Alert[]>('/alerts/'),
        scope === 'doctor' ? apiFetch<Patient[]>('/patients/') : Promise.resolve([] as Patient[]),
      ]);
      setAlerts(alertData);
      setPatients(patientData);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load notifications');
      setAlerts([]);
    }
  }, [scope]);

  useEffect(() => {
    setLoading(true);
    load().finally(() => setLoading(false));
  }, [load]);

  const onRefresh = () => {
    setRefreshing(true);
    load().finally(() => setRefreshing(false));
  };

  const assignedIds = useMemo(
    () => new Set(patients.filter((p) => p.assignedDoctorId === userId).map((p) => p.id)),
    [patients, userId]
  );

  const visible = useMemo(() => {
    let list = scope === 'clinic' ? alerts : alerts.filter((a) => assignedIds.has(a.patientId));
    if (filter === 'unread') list = list.filter((a) => !a.read);
    return [...list].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [alerts, assignedIds, filter, scope]);

  const unreadCount = useMemo(() => {
    const list = scope === 'clinic' ? alerts : alerts.filter((a) => assignedIds.has(a.patientId));
    return list.filter((a) => !a.read).length;
  }, [alerts, assignedIds, scope]);

  const markRead = async (id: string) => {
    setAlerts((prev) => prev.map((a) => (a.id === id ? { ...a, read: true } : a)));
    decrementUnread(scope, 1);
    try {
      await apiFetch<Alert>(`/alerts/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ read: true }),
      });
      refreshBadge();
    } catch {
      load();
      refreshBadge();
    }
  };

  const markAllRead = async () => {
    const unread = visible.filter((a) => !a.read);
    if (unread.length === 0) {
      clearUnread(scope);
      return;
    }
    setAlerts((prev) => prev.map((a) => (unread.some((u) => u.id === a.id) ? { ...a, read: true } : a)));
    clearUnread(scope);
    await Promise.all(
      unread.map((a) =>
        apiFetch(`/alerts/${encodeURIComponent(a.id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ read: true }),
        }).catch(() => null)
      )
    );
    refreshBadge();
  };

  const openedRef = useRef(false);
  useFocusEffect(
    useCallback(() => {
      openedRef.current = false;
      clearUnread(scope);
      return () => {
        openedRef.current = false;
      };
    }, [scope, clearUnread])
  );

  useEffect(() => {
    if (loading || openedRef.current) return;
    const list = scope === 'clinic' ? alerts : alerts.filter((a) => assignedIds.has(a.patientId));
    const unread = list.filter((a) => !a.read);
    if (unread.length === 0) return;
    openedRef.current = true;
    setAlerts((prev) => prev.map((a) => (unread.some((u) => u.id === a.id) ? { ...a, read: true } : a)));
    clearUnread(scope);
    Promise.all(
      unread.map((a) =>
        apiFetch(`/alerts/${encodeURIComponent(a.id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ read: true }),
        }).catch(() => null)
      )
    ).then(() => refreshBadge());
  }, [loading, alerts, assignedIds, scope, clearUnread, refreshBadge]);

  const openAlert = (alert: Alert) => {
    if (!alert.read) markRead(alert.id);
    const base = scope === 'clinic' ? '/receptionist/patients' : '/patients';
    router.push(`${base}/${alert.patientId}` as '/patients/[id]');
  };

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <View>
          <Text style={styles.title}>Notifications</Text>
          <Text style={styles.sub}>
            {unreadCount > 0 ? `${unreadCount} unread` : 'You are all caught up'}
          </Text>
        </View>
        {unreadCount > 0 && (
          <TouchableOpacity style={styles.markAllBtn} onPress={markAllRead}>
            <CheckCheck size={16} color={theme.primary} />
            <Text style={styles.markAllText}>Mark all read</Text>
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.filters}>
        {(['all', 'unread'] as Filter[]).map((f) => (
          <TouchableOpacity
            key={f}
            style={[styles.filterBtn, filter === f && styles.filterBtnActive]}
            onPress={() => setFilter(f)}
          >
            <Text style={[styles.filterText, filter === f && styles.filterTextActive]}>
              {f === 'all' ? 'All' : 'Unread'}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <ActivityIndicator style={{ marginTop: 32 }} color={theme.primary} />
      ) : error ? (
        <View style={styles.errBanner}>
          <AlertCircle size={18} color="#b91c1c" />
          <Text style={styles.errText}>{error}</Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />}
          showsVerticalScrollIndicator={false}
        >
          {visible.length === 0 ? (
            <View style={styles.emptyCard}>
              <Bell size={32} color={theme.textMuted} />
              <Text style={styles.emptyTitle}>No notifications</Text>
              <Text style={styles.emptySub}>
                {filter === 'unread' ? 'No unread alerts right now.' : 'New lab results and alerts will appear here.'}
              </Text>
            </View>
          ) : (
            visible.map((alert) => {
              const sev = SEVERITY_STYLES[alert.severity] ?? SEVERITY_STYLES.medium;
              const Icon = typeIcon(alert.type);
              return (
                <TouchableOpacity
                  key={alert.id}
                  style={[styles.card, { borderLeftColor: sev.border }, !alert.read && styles.cardUnread]}
                  onPress={() => openAlert(alert)}
                  activeOpacity={0.85}
                >
                  <View style={[styles.iconBox, { backgroundColor: sev.bg }]}>
                    <Icon size={18} color={sev.color} />
                  </View>
                  <View style={styles.cardBody}>
                    <View style={styles.cardTop}>
                      <Text style={styles.patientName}>{alert.patientName}</Text>
                      {!alert.read && <View style={styles.unreadDot} />}
                    </View>
                    <Text style={styles.message}>{alert.message}</Text>
                    <View style={styles.cardMeta}>
                      <View style={[styles.sevTag, { backgroundColor: sev.bg }]}>
                        <Text style={[styles.sevText, { color: sev.color }]}>{sev.label}</Text>
                      </View>
                      <Text style={styles.typeText}>{alert.type.replace('-', ' ')}</Text>
                      <Text style={styles.when}>{formatWhen(alert.date)}</Text>
                    </View>
                  </View>
                </TouchableOpacity>
              );
            })
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.pageBg },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 8,
    gap: 12,
  },
  title: { fontSize: 22, fontWeight: '800', color: theme.text },
  sub: { fontSize: 13, color: theme.textSecondary, marginTop: 2 },
  markAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: theme.cardBg,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  markAllText: { fontSize: 12, fontWeight: '700', color: theme.primary },
  filters: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  filterBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: '#f1f5f9',
  },
  filterBtnActive: { backgroundColor: theme.primary },
  filterText: { fontSize: 12, fontWeight: '700', color: theme.textSecondary },
  filterTextActive: { color: '#fff' },
  list: { paddingHorizontal: 16, paddingBottom: 32, gap: 10 },
  card: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: theme.cardBg,
    borderRadius: theme.cardRadius,
    padding: 12,
    borderLeftWidth: 4,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    ...theme.cardShadow,
  },
  cardUnread: { backgroundColor: '#f8fbff' },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBody: { flex: 1, minWidth: 0 },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  patientName: { fontSize: 14, fontWeight: '700', color: theme.text, flex: 1 },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: theme.primary },
  message: { fontSize: 12, color: theme.textSecondary, marginTop: 4, lineHeight: 18 },
  cardMeta: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8, flexWrap: 'wrap' },
  sevTag: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8 },
  sevText: { fontSize: 10, fontWeight: '700' },
  typeText: { fontSize: 10, color: theme.textMuted, fontWeight: '600', textTransform: 'capitalize' },
  when: { fontSize: 10, color: theme.textMuted, marginLeft: 'auto' },
  emptyCard: {
    alignItems: 'center',
    paddingVertical: 48,
    paddingHorizontal: 24,
    backgroundColor: theme.cardBg,
    borderRadius: theme.cardRadius,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: theme.text, marginTop: 12 },
  emptySub: { fontSize: 13, color: theme.textSecondary, textAlign: 'center', marginTop: 4 },
  errBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    margin: 16,
    padding: 12,
    backgroundColor: '#fef2f2',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#fecaca',
  },
  errText: { flex: 1, fontSize: 13, color: '#b91c1c' },
});
