import { StyleSheet, Text, View, ScrollView, TouchableOpacity } from 'react-native';
import { router } from 'expo-router';
import { Calendar, Clock, User, Plus, ChevronRight } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { useUser } from '@/contexts/user-context';
import type { Appointment } from '@/types/medical';
import { apiFetch } from '@/services/api';

type DateFilter = 'today' | 'upcoming' | 'all';

export default function AppointmentsScreen() {
  const { userId } = useUser();
  const [dateFilter, setDateFilter] = useState<DateFilter>('today');
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(false);

  const today = new Date().toISOString().split('T')[0];

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    apiFetch<Appointment[]>('/appointments/')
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
  }, []);

  const filteredAppointments = useMemo(() => {
    return appointments
      .filter((apt) => {
        if (dateFilter === 'today') {
          return apt.date === today && apt.doctorId === userId;
        } else if (dateFilter === 'upcoming') {
          return apt.date >= today && apt.doctorId === userId;
        }
        return apt.doctorId === userId;
      })
      .sort((a, b) => {
        const dateCompare = a.date.localeCompare(b.date);
        if (dateCompare !== 0) return dateCompare;
        return a.time.localeCompare(b.time);
      });
  }, [dateFilter, userId]);

  const groupedAppointments = useMemo(() => {
    const groups: Record<string, typeof appointments> = {};
    filteredAppointments.forEach((apt) => {
      if (!groups[apt.date]) {
        groups[apt.date] = [];
      }
      groups[apt.date].push(apt);
    });
    return groups;
  }, [filteredAppointments]);

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    if (dateStr === today) return 'Today';
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    if (dateStr === tomorrow.toISOString().split('T')[0]) return 'Tomorrow';
    return date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  };

  return (
    <View style={styles.container}>
      <View style={styles.contentContainer}>
        <View style={styles.filtersContainer}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
            <TouchableOpacity
              style={[styles.filterButton, dateFilter === 'today' && styles.filterButtonActive]}
              onPress={() => setDateFilter('today')}
            >
              <Text style={[styles.filterText, dateFilter === 'today' && styles.filterTextActive]}>
                Today ({appointments.filter((a) => a.date === today && a.doctorId === userId).length})
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.filterButton, dateFilter === 'upcoming' && styles.filterButtonActive]}
              onPress={() => setDateFilter('upcoming')}
            >
              <Text style={[styles.filterText, dateFilter === 'upcoming' && styles.filterTextActive]}>
                Upcoming ({appointments.filter((a) => a.date >= today && a.doctorId === userId).length})
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.filterButton, dateFilter === 'all' && styles.filterButtonActive]}
              onPress={() => setDateFilter('all')}
            >
              <Text style={[styles.filterText, dateFilter === 'all' && styles.filterTextActive]}>
                All ({appointments.filter((a) => a.doctorId === userId).length})
              </Text>
            </TouchableOpacity>
          </ScrollView>
        </View>

        <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
          {loading ? (
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <Text style={styles.cardTitle}>Appointments</Text>
              </View>
              <View style={styles.emptyState}>
                <Text style={styles.emptyText}>Loading appointments…</Text>
                <Text style={styles.emptySubtext}>Connecting to backend</Text>
              </View>
            </View>
          ) : Object.keys(groupedAppointments).length === 0 ? (
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <Text style={styles.cardTitle}>Appointments</Text>
              </View>
              <View style={styles.emptyState}>
                <Calendar size={48} color="#cbd5e1" />
                <Text style={styles.emptyText}>No appointments found</Text>
                <Text style={styles.emptySubtext}>Your schedule is clear</Text>
              </View>
            </View>
          ) : (
            Object.entries(groupedAppointments).map(([date, apts]) => (
              <View key={date} style={styles.card}>
                <View style={styles.cardHeader}>
                  <Text style={styles.cardTitle}>{formatDate(date)}</Text>
                  <Text style={styles.dateCount}>{apts.length}</Text>
                </View>
                <View style={styles.tableHeader}>
                  <Text style={[styles.th, { flex: 1 }]}>Time</Text>
                  <Text style={[styles.th, { flex: 2 }]}>Patient</Text>
                  <Text style={[styles.th, { flex: 1 }]}>Status</Text>
                </View>
                {apts.map((apt) => (
                  <TouchableOpacity
                    key={apt.id}
                    style={styles.tableRow}
                    onPress={() => router.push(`/patients/${apt.patientId}`)}
                  >
                    <View style={[styles.td, { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4 }]}>
                      <Clock size={14} color="#3b82f6" />
                      <Text style={styles.tdText}>{apt.time}</Text>
                    </View>
                    <View style={[styles.td, { flex: 2, flexDirection: 'row', alignItems: 'center', gap: 8 }]}>
                      <View style={styles.avatarSm}><User size={14} color="#64748b" /></View>
                      <Text style={styles.tdText} numberOfLines={1}>{apt.patientName}</Text>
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
              </View>
            ))
          )}
          <View style={{ height: 80 }} />
        </ScrollView>
      </View>

      <TouchableOpacity style={styles.fab}>
        <Plus size={24} color="#ffffff" />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#eff6ff' },
  contentContainer: { flex: 1, padding: 12, gap: 12 },
  filtersContainer: { paddingBottom: 4 },
  filters: { paddingVertical: 4, gap: 8 },
  filterButton: {
    paddingHorizontal: 16, paddingVertical: 6, borderRadius: 20, backgroundColor: '#fff',
    shadowColor: '#000', shadowOpacity: 0.02, shadowRadius: 2, elevation: 1,
  },
  filterButtonActive: { backgroundColor: '#3b82f6' },
  filterText: { fontSize: 12, fontWeight: '600', color: '#64748b' },
  filterTextActive: { color: '#ffffff' },
  scrollView: { flex: 1 },
  card: {
    marginBottom: 12,
    backgroundColor: '#fff', borderRadius: 16, padding: 12,
    shadowColor: '#000', shadowOpacity: 0.03, shadowRadius: 4, elevation: 1,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  cardTitle: { fontSize: 13, fontWeight: '700', color: '#3b82f6' },
  dateCount: { fontSize: 11, color: '#94a3b8', fontWeight: '600' },
  tableHeader: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: '#f1f5f9', paddingBottom: 6, marginBottom: 4 },
  th: { fontSize: 10, fontWeight: '700', color: '#64748b' },
  tableRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#f8fafc' },
  td: {},
  tdText: { fontSize: 11, color: '#1e293b', fontWeight: '500' },
  avatarSm: { width: 24, height: 24, borderRadius: 12, backgroundColor: '#eff6ff', alignItems: 'center', justifyContent: 'center' },
  tag: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, alignSelf: 'flex-start' },
  tagText: { fontSize: 9, fontWeight: '600', color: '#475569' },
  emptyState: { alignItems: 'center', justifyContent: 'center', paddingVertical: 40 },
  emptyText: { fontSize: 16, fontWeight: '600', color: '#475569', marginTop: 12 },
  emptySubtext: { fontSize: 13, color: '#94a3b8', marginTop: 4 },
  fab: {
    position: 'absolute', right: 20, bottom: 20, width: 56, height: 56, borderRadius: 28,
    backgroundColor: '#3b82f6', alignItems: 'center', justifyContent: 'center',
    shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 8, elevation: 4,
  },
});
