import { StyleSheet, Text, View, ScrollView, TouchableOpacity } from 'react-native';
import { Stack, router } from 'expo-router';
import { Users, UserPlus, FileText, Bell, Clock } from 'lucide-react-native';

const walkIns = [
  { id: 'w1', name: 'Walk-in · Mona Ali', time: '09:05', note: 'Urgent prescription refill' },
  { id: 'w2', name: 'Walk-in · Hany Fathy', time: '09:22', note: 'Lab results pickup' },
];

export default function ReceptionistQueue() {
  return (
    <View style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.title}>Queue & walk-ins</Text>
        <Text style={styles.sub}>Support front desk and doctor workflow</Text>

        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Users size={18} color="#3b82f6" />
            <Text style={styles.cardTitle}>Today&apos;s waiting</Text>
          </View>
          {walkIns.map((w) => (
            <View key={w.id} style={styles.row}>
              <Clock size={16} color="#64748b" />
              <View style={{ flex: 1 }}>
                <Text style={styles.rowName}>{w.name}</Text>
                <Text style={styles.rowMeta}>{w.time} · {w.note}</Text>
              </View>
              <TouchableOpacity style={styles.smallBtn}>
                <Text style={styles.smallBtnText}>Notify Dr</Text>
              </TouchableOpacity>
            </View>
          ))}
          <TouchableOpacity style={styles.primaryOutline}>
            <UserPlus size={18} color="#2563eb" />
            <Text style={styles.primaryOutlineText}>Register walk-in</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Doctor support</Text>
          <TouchableOpacity style={styles.linkRow} onPress={() => router.push('/receptionist/patients')}>
            <FileText size={18} color="#334155" />
            <Text style={styles.linkText}>Open patient directory</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.linkRow} onPress={() => router.push('/receptionist/appointments')}>
            <Bell size={18} color="#334155" />
            <Text style={styles.linkText}>Upcoming appointments alerts</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#eff6ff' },
  scroll: { padding: 16, paddingBottom: 40 },
  title: { fontSize: 20, fontWeight: '800', color: '#0f172a' },
  sub: { fontSize: 13, color: '#64748b', marginBottom: 16 },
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
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  rowName: { fontSize: 13, fontWeight: '600', color: '#0f172a' },
  rowMeta: { fontSize: 11, color: '#94a3b8', marginTop: 2 },
  smallBtn: {
    backgroundColor: '#eff6ff',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  smallBtnText: { fontSize: 11, fontWeight: '700', color: '#2563eb' },
  primaryOutline: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 12,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#bfdbfe',
    backgroundColor: '#f8fafc',
  },
  primaryOutlineText: { fontSize: 14, fontWeight: '700', color: '#2563eb' },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  linkText: { fontSize: 14, fontWeight: '600', color: '#334155' },
});
