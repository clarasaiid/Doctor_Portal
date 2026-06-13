import { StyleSheet, Text, View, ScrollView, TouchableOpacity, TextInput } from 'react-native';
import { router } from 'expo-router';
import { Search, User, ChevronRight } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import type { PatientStatus, Patient } from '@/types/medical';
import { apiFetch } from '@/services/api';

export default function PatientsScreen() {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<PatientStatus | 'all'>('all');
  const [patients, setPatients] = useState<Patient[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    apiFetch<Patient[]>('/patients/')
      .then((data) => {
        if (mounted) setPatients(data);
      })
      .catch((e) => {
        console.error('Failed to load patients:', e);
        if (mounted) setPatients([]);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const filteredPatients = useMemo(() => {
    return patients.filter((patient) => {
      const matchesSearch =
        patient.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        patient.phone.includes(searchQuery) ||
        patient.email.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesStatus = statusFilter === 'all' || patient.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [searchQuery, statusFilter]);

  const getStatusColor = (status: PatientStatus) => {
    switch (status) {
      case 'stable':
        return '#10b981';
      case 'follow-up':
        return '#f59e0b';
      case 'critical':
        return '#dc2626';
    }
  };

  const getStatusLabel = (status: PatientStatus) => {
    switch (status) {
      case 'stable':
        return 'Stable';
      case 'follow-up':
        return 'Follow-up';
      case 'critical':
        return 'Critical';
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.contentContainer}>
        <View style={styles.searchContainer}>
          <View style={styles.searchBar}>
            <Search size={20} color="#64748b" />
            <TextInput
              nativeID="patient-search"
              id="patient-search"
              style={styles.searchInput}
              placeholder="Search patients by name, phone, or email"
              placeholderTextColor="#94a3b8"
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
          </View>
        </View>

        <View style={styles.filtersContainer}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
            <TouchableOpacity
              style={[styles.filterButton, statusFilter === 'all' && styles.filterButtonActive]}
              onPress={() => setStatusFilter('all')}
            >
              <Text style={[styles.filterText, statusFilter === 'all' && styles.filterTextActive]}>
                All ({patients.length})
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.filterButton, statusFilter === 'stable' && styles.filterButtonActive]}
              onPress={() => setStatusFilter('stable')}
            >
              <View style={[styles.filterDot, { backgroundColor: '#10b981' }]} />
              <Text style={[styles.filterText, statusFilter === 'stable' && styles.filterTextActive]}>
                Stable ({patients.filter((p) => p.status === 'stable').length})
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.filterButton, statusFilter === 'follow-up' && styles.filterButtonActive]}
              onPress={() => setStatusFilter('follow-up')}
            >
              <View style={[styles.filterDot, { backgroundColor: '#f59e0b' }]} />
              <Text style={[styles.filterText, statusFilter === 'follow-up' && styles.filterTextActive]}>
                Follow-up ({patients.filter((p) => p.status === 'follow-up').length})
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.filterButton, statusFilter === 'critical' && styles.filterButtonActive]}
              onPress={() => setStatusFilter('critical')}
            >
              <View style={[styles.filterDot, { backgroundColor: '#dc2626' }]} />
              <Text style={[styles.filterText, statusFilter === 'critical' && styles.filterTextActive]}>
                Critical ({patients.filter((p) => p.status === 'critical').length})
              </Text>
            </TouchableOpacity>
          </ScrollView>
        </View>

        <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle}>Patients</Text>
            </View>
            {loading ? (
              <View style={styles.emptyState}>
                <Text style={styles.emptyText}>Loading patients…</Text>
                <Text style={styles.emptySubtext}>Connecting to backend</Text>
              </View>
            ) : filteredPatients.length === 0 ? (
              <View style={styles.emptyState}>
                <User size={48} color="#cbd5e1" />
                <Text style={styles.emptyText}>No patients found</Text>
                <Text style={styles.emptySubtext}>Try adjusting your search or filters</Text>
              </View>
            ) : (
              filteredPatients.map((patient) => {
                const statusColor = getStatusColor(patient.status);
                const statusBg = statusColor === '#10b981' ? '#eff6ff' : statusColor === '#f59e0b' ? '#fef3c7' : '#fee2e2';
                return (
                  <TouchableOpacity
                    key={patient.id}
                    style={styles.docRow}
                    onPress={() => router.push(`/patients/${patient.id}`)}
                  >
                    <View style={[styles.iconBox, { backgroundColor: statusBg }]}>
                      <User size={16} color={statusColor} />
                    </View>
                    <View style={styles.patientInfo}>
                      <Text style={styles.docName}>{patient.name}</Text>
                      <Text style={styles.docSub}>{patient.age}y • {patient.gender} • {new Date(patient.lastVisit).toLocaleDateString()}</Text>
                    </View>
                    <View style={[styles.tag, { backgroundColor: statusBg }]}>
                      <Text style={[styles.tagText, { color: statusColor }]}>{getStatusLabel(patient.status)}</Text>
                    </View>
                    <ChevronRight size={18} color="#94a3b8" />
                  </TouchableOpacity>
                );
              })
            )}
          </View>
          <View style={{ height: 20 }} />
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#eff6ff' },
  contentContainer: { flex: 1, padding: 12, gap: 12 },
  searchContainer: { paddingBottom: 4 },
  searchBar: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 12,
    paddingHorizontal: 12, paddingVertical: 10, gap: 12,
    shadowColor: '#000', shadowOpacity: 0.03, shadowRadius: 4, elevation: 1,
  },
  searchInput: { flex: 1, fontSize: 13, color: '#1e293b', fontWeight: '500' },
  filtersContainer: { paddingBottom: 4 },
  filters: { paddingVertical: 4, gap: 8 },
  filterButton: {
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 6,
    borderRadius: 20, backgroundColor: '#fff', gap: 6,
    shadowColor: '#000', shadowOpacity: 0.02, shadowRadius: 2, elevation: 1,
  },
  filterButtonActive: { backgroundColor: '#3b82f6' },
  filterDot: { width: 6, height: 6, borderRadius: 3 },
  filterText: { fontSize: 12, fontWeight: '600', color: '#64748b' },
  filterTextActive: { color: '#ffffff' },
  scrollView: { flex: 1 },
  card: {
    backgroundColor: '#fff', borderRadius: 16, padding: 12,
    shadowColor: '#000', shadowOpacity: 0.03, shadowRadius: 4, elevation: 1,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  cardTitle: { fontSize: 13, fontWeight: '700', color: '#3b82f6' },
  docRow: {
    flexDirection: 'row', alignItems: 'center', paddingVertical: 10,
    borderBottomWidth: 1, borderBottomColor: '#f8fafc',
  },
  iconBox: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  patientInfo: { flex: 1, marginLeft: 10 },
  docName: { fontSize: 12, fontWeight: '600', color: '#1e293b' },
  docSub: { fontSize: 10, color: '#94a3b8', marginTop: 2 },
  tag: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, alignSelf: 'flex-start' },
  tagText: { fontSize: 9, fontWeight: '600' },
  emptyState: { alignItems: 'center', justifyContent: 'center', paddingVertical: 40 },
  emptyText: { fontSize: 16, fontWeight: '600', color: '#475569', marginTop: 12 },
  emptySubtext: { fontSize: 13, color: '#94a3b8', marginTop: 4 },
});
