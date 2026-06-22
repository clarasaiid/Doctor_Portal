import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { Stack, router, useFocusEffect } from 'expo-router';
import { useMemo, useState, useCallback } from 'react';
import { Calendar, Users, ClipboardList, Plus, X, Clock, Check } from 'lucide-react-native';
import type { Appointment, Patient } from '@/types/medical';
import { apiFetch } from '@/services/api';
import { formatTime12h, localDateString } from '@/utils/date';
import {
  applyQueueActionLocal,
  badgeStyle,
  checkInLabel,
  findActiveInRoomId,
  queueStatus,
  sortTodayQueue,
  type QueueAction,
} from '@/utils/queue';

export default function ReceptionistHome() {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const today = localDateString();

  const reload = useCallback(() => {
    Promise.all([apiFetch<Appointment[]>('/appointments/'), apiFetch<Patient[]>('/patients/')])
      .then(([a, p]) => {
        setAppointments(a);
        setPatients(p);
      })
      .catch(() => {
        setAppointments([]);
        setPatients([]);
      });
  }, []);

  useFocusEffect(
    useCallback(() => {
      reload();
      const timer = setInterval(reload, 10000);
      return () => clearInterval(timer);
    }, [reload])
  );

  const todayCount = useMemo(
    () => appointments.filter((a) => a.date === today && a.status !== 'cancelled').length,
    [appointments, today]
  );

  const waitingList = useMemo(() => sortTodayQueue(appointments, today), [appointments, today]);
  const activeId = useMemo(() => findActiveInRoomId(waitingList), [waitingList]);

  const updateQueue = async (appt: Appointment, action: QueueAction) => {
    setUpdatingId(appt.id);
    setAppointments((prev) => applyQueueActionLocal(prev, appt.id, action));
    try {
      const body =
        action === 'cancelled'
          ? { status: 'cancelled', checkInStatus: 'cancelled' }
          : { checkInStatus: action };
      const updated = await apiFetch<Appointment>(`/appointments/${encodeURIComponent(appt.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      setAppointments((prev) =>
        prev.map((a) => (a.id === updated.id ? updated : a)).map((a) => {
          if (a.id !== updated.id && action === 'checked-in' && a.date === updated.date && a.doctorId === updated.doctorId) {
            const st = queueStatus(a);
            if (st === 'checked-in' || st === 'in-progress') return { ...a, checkInStatus: 'completed' };
          }
          return a;
        })
      );
      reload();
    } catch (e) {
      reload();
      Alert.alert('Update failed', e instanceof Error ? e.message : 'Could not update');
    } finally {
      setUpdatingId(null);
    }
  };

  const renderQueueRow = (w: Appointment, index: number) => {
    const status = queueStatus(w);
    const cancelled = status === 'cancelled';
    const checkedIn = status === 'checked-in' || status === 'in-progress';
    const isActive = w.id === activeId;
    const badge = badgeStyle(status);
    const busy = updatingId === w.id;

    return (
      <View
        key={w.id}
        style={[
          styles.waitRow,
          isActive && styles.waitRowActive,
          cancelled && styles.waitRowCancelled,
        ]}
      >
        <View style={[styles.queueNum, isActive && styles.queueNumActive]}>
          <Text style={[styles.queueNumText, isActive && styles.queueNumTextActive]}>{index + 1}</Text>
        </View>
        <View style={styles.waitInfo}>
          <Text style={[styles.waitName, cancelled && styles.textMuted]} numberOfLines={1}>
            {w.patientName}
          </Text>
          <Text style={styles.waitMeta} numberOfLines={1}>
            {formatTime12h(w.time)} · {w.type}
            {isActive ? ' · With doctor now' : ''}
          </Text>
        </View>
        <View style={[styles.waitBadge, { backgroundColor: badge.bg }]}>
          <Text style={[styles.waitBadgeText, { color: badge.color }]} numberOfLines={1}>
            {checkInLabel(status)}
          </Text>
        </View>
        {busy ? (
          <ActivityIndicator size="small" color="#2563eb" style={styles.waitActions} />
        ) : (
          <View style={styles.waitActions}>
            <TouchableOpacity
              style={[styles.iconBtn, styles.iconBtnDanger, cancelled && styles.iconBtnDisabled]}
              onPress={() => updateQueue(w, 'cancelled')}
              disabled={cancelled}
              accessibilityLabel="Cancel"
            >
              <X size={14} color={cancelled ? '#cbd5e1' : '#b91c1c'} />
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.iconBtn, styles.iconBtnWarn, (cancelled || checkedIn) && styles.iconBtnDisabled]}
              onPress={() => updateQueue(w, 'late')}
              disabled={cancelled || checkedIn}
              accessibilityLabel="Mark late"
            >
              <Clock size={14} color={cancelled || checkedIn ? '#cbd5e1' : '#b45309'} />
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.iconBtn, styles.iconBtnOk, (cancelled || checkedIn) && styles.iconBtnDisabled]}
              onPress={() => updateQueue(w, 'checked-in')}
              disabled={cancelled || checkedIn}
              accessibilityLabel="Went in"
            >
              <Check size={14} color={cancelled || checkedIn ? '#cbd5e1' : '#15803d'} />
            </TouchableOpacity>
          </View>
        )}
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />

      <View style={styles.header}>
        <View>
          <Text style={styles.pageTitle}>Clinic overview</Text>
          <Text style={styles.pageSub}>Today · {new Date().toLocaleDateString()}</Text>
        </View>
      </View>

      <View style={styles.row}>
        <View style={[styles.statCard, { borderLeftColor: '#3b82f6' }]}>
          <Calendar size={16} color="#3b82f6" />
          <Text style={styles.statVal}>{todayCount}</Text>
          <Text style={styles.statLabel}>Today</Text>
        </View>
        <View style={[styles.statCard, { borderLeftColor: '#10b981' }]}>
          <Users size={16} color="#10b981" />
          <Text style={styles.statVal}>{patients.length}</Text>
          <Text style={styles.statLabel}>Patients</Text>
        </View>
      </View>

      <View style={styles.queueCard}>
        <View style={styles.cardHeader}>
          <ClipboardList size={16} color="#3b82f6" />
          <Text style={styles.cardTitle}>Today&apos;s queue</Text>
          <Text style={styles.queueCount}>{waitingList.length}</Text>
        </View>

        {waitingList.length === 0 ? (
          <View style={styles.emptyWrap}>
            <Text style={styles.emptyQueue}>No appointments today.</Text>
            <TouchableOpacity style={styles.emptyBtn} onPress={() => router.push('/receptionist/appointments')}>
              <Text style={styles.emptyBtnText}>Book</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.queueList}>{waitingList.map(renderQueueRow)}</View>
        )}
      </View>

      <View style={styles.actions}>
        <TouchableOpacity style={styles.actionBtn} onPress={() => router.push('/receptionist/appointments')}>
          <Calendar size={18} color="#fff" />
          <Text style={styles.actionBtnText}>Appointments</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.actionBtnOutline}
          onPress={() => router.push('/receptionist/newpatient')}
        >
          <Plus size={18} color="#2563eb" />
          <Text style={styles.actionBtnOutlineText}>Add patient</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#eff6ff',
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 10,
  },
  header: { marginBottom: 8 },
  pageTitle: { fontSize: 17, fontWeight: '800', color: '#0f172a' },
  pageSub: { fontSize: 11, color: '#64748b', marginTop: 2 },
  row: { flexDirection: 'row', gap: 10, marginBottom: 8 },
  statCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#fff',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderLeftWidth: 3,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  statVal: { fontSize: 18, fontWeight: '800', color: '#0f172a' },
  statLabel: { fontSize: 10, color: '#64748b', fontWeight: '600', flex: 1 },
  queueCard: {
    flex: 1,
    minHeight: 0,
    backgroundColor: '#fff',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 8,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 },
  cardTitle: { fontSize: 13, fontWeight: '700', color: '#0f172a', flex: 1 },
  queueCount: {
    fontSize: 11,
    fontWeight: '700',
    color: '#2563eb',
    backgroundColor: '#eff6ff',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    overflow: 'hidden',
  },
  queueList: { flex: 1 },
  emptyWrap: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyQueue: { fontSize: 12, color: '#94a3b8', marginBottom: 8 },
  emptyBtn: {
    backgroundColor: '#2563eb',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
  },
  emptyBtnText: { color: '#fff', fontWeight: '700', fontSize: 12 },
  waitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 7,
    paddingHorizontal: 4,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    borderRadius: 8,
  },
  waitRowActive: {
    backgroundColor: '#f0fdf4',
    borderWidth: 2,
    borderColor: '#22c55e',
    borderBottomColor: '#22c55e',
    marginVertical: 2,
  },
  waitRowCancelled: { opacity: 0.55 },
  queueNum: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  queueNumActive: { backgroundColor: '#22c55e' },
  queueNumText: { fontSize: 11, fontWeight: '800', color: '#475569' },
  queueNumTextActive: { color: '#fff' },
  waitInfo: { flex: 1, minWidth: 0 },
  waitName: { fontSize: 12, fontWeight: '600', color: '#0f172a' },
  textMuted: { color: '#94a3b8', textDecorationLine: 'line-through' },
  waitMeta: { fontSize: 10, color: '#94a3b8', marginTop: 1 },
  waitBadge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, maxWidth: 72 },
  waitBadgeText: { fontSize: 9, fontWeight: '700' },
  waitActions: { flexDirection: 'row', gap: 4 },
  iconBtn: {
    width: 28,
    height: 28,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  iconBtnDanger: { backgroundColor: '#fef2f2', borderColor: '#fecaca' },
  iconBtnWarn: { backgroundColor: '#fffbeb', borderColor: '#fde68a' },
  iconBtnOk: { backgroundColor: '#f0fdf4', borderColor: '#bbf7d0' },
  iconBtnDisabled: { backgroundColor: '#f8fafc', borderColor: '#e2e8f0' },
  actions: { flexDirection: 'row', gap: 8 },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#2563eb',
    paddingVertical: 11,
    borderRadius: 10,
  },
  actionBtnOutline: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#fff',
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#2563eb',
  },
  actionBtnText: { color: '#fff', fontWeight: '700', fontSize: 12 },
  actionBtnOutlineText: { color: '#2563eb', fontWeight: '700', fontSize: 12 },
});
