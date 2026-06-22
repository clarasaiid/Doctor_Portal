import { StyleSheet, Text, View, ScrollView, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { Calendar, Clock, User, ChevronRight } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/contexts/auth-context';
import type { Appointment } from '@/types/medical';
import { apiFetch } from '@/services/api';
import { formatTime12h } from '@/utils/date';

function formatDayTitle(dateStr: string) {
  const d = new Date(`${dateStr}T12:00:00`);
  if (Number.isNaN(d.getTime())) return 'Appointments';
  return d.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

export default function DayAppointmentsScreen() {
  const { date } = useLocalSearchParams<{ date: string }>();
  const { session } = useAuth();
  const doctorId = session?.userId ?? '';
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);

  const dateStr = typeof date === 'string' ? date : '';

  useEffect(() => {
    if (!doctorId || !dateStr) return;
    let mounted = true;
    setLoading(true);
    apiFetch<Appointment[]>(
      `/appointments/?doctor_id=${encodeURIComponent(doctorId)}&date=${encodeURIComponent(dateStr)}`
    )
      .then((data) => {
        if (mounted) setAppointments(data);
      })
      .catch((e) => {
        console.error('Failed to load appointments:', e);
        if (mounted) setAppointments([]);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [doctorId, dateStr]);

  const dayAppointments = useMemo(() => {
    return appointments.sort((a, b) => a.time.localeCompare(b.time));
  }, [appointments]);

  const screenTitle = formatDayTitle(dateStr);

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ title: screenTitle, headerBackTitle: 'Dashboard' }} />
      <View style={styles.contentContainer}>
        {loading ? (
          <View style={styles.card}>
            <View style={styles.loadingRow}>
              <ActivityIndicator color="#3b82f6" />
              <Text style={styles.loadingText}>Loading appointments…</Text>
            </View>
          </View>
        ) : dayAppointments.length === 0 ? (
          <View style={styles.card}>
            <View style={styles.emptyState}>
              <Calendar size={48} color="#cbd5e1" />
              <Text style={styles.emptyText}>No appointments on this day</Text>
              <Text style={styles.emptySubtext}>Your schedule is clear</Text>
            </View>
          </View>
        ) : (
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle}>{dayAppointments.length} appointment{dayAppointments.length === 1 ? '' : 's'}</Text>
            </View>
            <View style={styles.tableHeader}>
              <Text style={[styles.th, { flex: 1 }]}>Time</Text>
              <Text style={[styles.th, { flex: 2 }]}>Patient</Text>
              <Text style={[styles.th, { flex: 1 }]}>Type</Text>
              <Text style={[styles.th, { flex: 1 }]}>Status</Text>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              {dayAppointments.map((apt) => (
                <TouchableOpacity
                  key={apt.id}
                  style={styles.tableRow}
                  onPress={() => router.push(`/patients/${apt.patientId}`)}
                >
                  <View style={[styles.td, { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4 }]}>
                    <Clock size={14} color="#3b82f6" />
                      <Text style={styles.tdText}>{formatTime12h(apt.time)}</Text>
                  </View>
                  <View style={[styles.td, { flex: 2, flexDirection: 'row', alignItems: 'center', gap: 8 }]}>
                    <View style={styles.avatarSm}><User size={14} color="#64748b" /></View>
                    <Text style={styles.tdText} numberOfLines={1}>{apt.patientName}</Text>
                  </View>
                  <View style={[styles.td, { flex: 1 }]}>
                    <View style={styles.tag}>
                      <Text style={styles.tagText}>
                        {apt.type === 'surgery' ? 'Surgery' : apt.type === 'new' ? 'New' : 'Follow-up'}
                      </Text>
                    </View>
                  </View>
                  <View style={[styles.td, { flex: 1 }]}>
                    <View style={[
                      styles.tag,
                      apt.status === 'completed' && { backgroundColor: '#eff6ff' },
                      apt.status === 'cancelled' && { backgroundColor: '#fee2e2' },
                      apt.status === 'scheduled' && { backgroundColor: '#f1f5f9' },
                    ]}>
                      <Text style={[
                        styles.tagText,
                        apt.status === 'completed' && { color: '#3b82f6' },
                        apt.status === 'cancelled' && { color: '#dc2626' },
                        apt.status === 'scheduled' && { color: '#64748b' },
                      ]}>
                        {apt.status.charAt(0).toUpperCase() + apt.status.slice(1)}
                      </Text>
                    </View>
                  </View>
                  <ChevronRight size={16} color="#94a3b8" />
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#eff6ff' },
  contentContainer: { flex: 1, padding: 12 },
  card: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 12,
    shadowColor: '#000',
    shadowOpacity: 0.03,
    shadowRadius: 4,
    elevation: 1,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  cardTitle: { fontSize: 13, fontWeight: '700', color: '#3b82f6' },
  loadingRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 24, justifyContent: 'center' },
  loadingText: { fontSize: 13, color: '#64748b' },
  tableHeader: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: '#f1f5f9', paddingBottom: 6, marginBottom: 4 },
  th: { fontSize: 10, fontWeight: '700', color: '#64748b' },
  tableRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#f8fafc' },
  td: {},
  tdText: { fontSize: 12, color: '#1e293b', fontWeight: '500' },
  avatarSm: { width: 24, height: 24, borderRadius: 12, backgroundColor: '#eff6ff', alignItems: 'center', justifyContent: 'center' },
  tag: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, alignSelf: 'flex-start', backgroundColor: '#f1f5f9' },
  tagText: { fontSize: 9, fontWeight: '600', color: '#475569' },
  emptyState: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 48 },
  emptyText: { fontSize: 16, fontWeight: '600', color: '#475569', marginTop: 12 },
  emptySubtext: { fontSize: 13, color: '#94a3b8', marginTop: 4 },
});
