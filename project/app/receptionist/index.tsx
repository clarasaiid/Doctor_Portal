import { StyleSheet, Text, View, ScrollView, TouchableOpacity } from 'react-native';
import { Stack } from 'expo-router';
import { router } from 'expo-router';
import { useMemo, useEffect, useState } from 'react';
import {
  Calendar,
  Users,
  Clock,
  Bell,
  ClipboardList,
  ChevronRight,
  Plus,
} from 'lucide-react-native';
import type { Appointment } from '@/types/medical';
import { apiFetch } from '@/services/api';

export default function ReceptionistHome() {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const today = new Date().toISOString().split('T')[0];

  useEffect(() => {
    apiFetch<Appointment[]>('/appointments/')
      .then(setAppointments)
      .catch(() => setAppointments([]));
  }, []);

  const todayCount = useMemo(
    () => appointments.filter((a) => a.date === today).length,
    [appointments, today]
  );
  const pending = useMemo(
    () => appointments.filter((a) => a.status === 'scheduled').length,
    [appointments]
  );

  const waitingPreview = [
    { id: 'w1', name: 'Layla Mostafa', time: '10:15', status: 'Waiting' },
    { id: 'w2', name: 'Karim Nabil', time: '10:40', status: 'In progress' },
  ];

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Text style={styles.pageTitle}>Clinic overview</Text>
        <Text style={styles.pageSub}>Today · {new Date().toLocaleDateString()}</Text>

        <View style={styles.row}>
          <View style={[styles.statCard, { borderLeftColor: '#3b82f6' }]}>
            <Calendar size={20} color="#3b82f6" />
            <Text style={styles.statVal}>{todayCount}</Text>
            <Text style={styles.statLabel}>Appointments today</Text>
          </View>
          <View style={[styles.statCard, { borderLeftColor: '#f59e0b' }]}>
            <Clock size={20} color="#f59e0b" />
            <Text style={styles.statVal}>{pending}</Text>
            <Text style={styles.statLabel}>Pending / scheduled</Text>
          </View>
        </View>

        <View style={styles.row}>
          <View style={[styles.statCard, { borderLeftColor: '#10b981' }]}>
            <Users size={20} color="#10b981" />
            <Text style={styles.statVal}>—</Text>
            <Text style={styles.statLabel}>Walk-ins (demo)</Text>
          </View>
          <View style={[styles.statCard, { borderLeftColor: '#8b5cf6' }]}>
            <Bell size={20} color="#8b5cf6" />
            <Text style={styles.statVal}>3</Text>
            <Text style={styles.statLabel}>Notifications</Text>
          </View>
        </View>

        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <ClipboardList size={18} color="#3b82f6" />
            <Text style={styles.cardTitle}>Waiting list</Text>
          </View>
          {waitingPreview.map((w) => (
            <View key={w.id} style={styles.waitRow}>
              <View>
                <Text style={styles.waitName}>{w.name}</Text>
                <Text style={styles.waitMeta}>{w.time}</Text>
              </View>
              <View style={styles.waitBadge}>
                <Text style={styles.waitBadgeText}>{w.status}</Text>
              </View>
            </View>
          ))}
          <TouchableOpacity style={styles.linkBtn} onPress={() => router.push('/receptionist/queue')}>
            <Text style={styles.linkText}>Open queue & walk-ins</Text>
            <ChevronRight size={16} color="#2563eb" />
          </TouchableOpacity>
        </View>

        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>Quick actions</Text>
          </View>
          <View style={styles.actions}>
            <TouchableOpacity style={styles.actionBtn} onPress={() => router.push('/receptionist/appointments')}>
              <Calendar size={20} color="#fff" />
              <Text style={styles.actionBtnText}>Appointments</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.actionBtn, styles.actionBtnSecondary]} onPress={() => router.push('/receptionist/patients')}>
              <Plus size={20} color="#334155" />
              <Text style={[styles.actionBtnText, styles.actionBtnTextDark]}>Add patient</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#eff6ff' },
  scroll: { padding: 16, paddingBottom: 40 },
  pageTitle: { fontSize: 20, fontWeight: '800', color: '#0f172a' },
  pageSub: { fontSize: 13, color: '#64748b', marginBottom: 16 },
  row: { flexDirection: 'row', gap: 12, marginBottom: 12 },
  statCard: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 14,
    borderLeftWidth: 4,
    gap: 6,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  statVal: { fontSize: 22, fontWeight: '800', color: '#1e293b' },
  statLabel: { fontSize: 11, color: '#64748b', fontWeight: '600' },
  card: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 14,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  cardTitle: { fontSize: 14, fontWeight: '700', color: '#3b82f6' },
  waitRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  waitName: { fontSize: 13, fontWeight: '600', color: '#1e293b' },
  waitMeta: { fontSize: 11, color: '#94a3b8', marginTop: 2 },
  waitBadge: { backgroundColor: '#eff6ff', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  waitBadgeText: { fontSize: 10, fontWeight: '700', color: '#2563eb' },
  linkBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, marginTop: 10 },
  linkText: { fontSize: 13, fontWeight: '600', color: '#2563eb' },
  actions: { flexDirection: 'row', gap: 10 },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#2563eb',
    paddingVertical: 12,
    borderRadius: 12,
  },
  actionBtnSecondary: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#e2e8f0' },
  actionBtnText: { fontSize: 13, fontWeight: '700', color: '#fff' },
  actionBtnTextDark: { color: '#334155' },
});
