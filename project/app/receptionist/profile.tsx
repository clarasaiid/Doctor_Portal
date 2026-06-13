import { StyleSheet, Text, View, TouchableOpacity } from 'react-native';
import { Stack } from 'expo-router';
import { LogOut, UserRound } from 'lucide-react-native';
import { useAuth } from '@/contexts/auth-context';
import { useUser } from '@/contexts/user-context';

export default function ReceptionistProfile() {
  const { logout } = useAuth();
  const { userName, identifier } = useUser();

  const handleLogout = async () => {
    await logout();
  };

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={styles.card}>
        <View style={styles.avatar}>
          <UserRound size={32} color="#2563eb" />
        </View>
        <Text style={styles.name}>{userName}</Text>
        <Text style={styles.role}>Receptionist · {identifier || '—'}</Text>
        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
          <LogOut size={18} color="#fff" />
          <Text style={styles.logoutText}>Sign out</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#eff6ff', padding: 16, justifyContent: 'center' },
  card: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#dbeafe',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  name: { fontSize: 18, fontWeight: '800', color: '#0f172a' },
  role: { fontSize: 13, color: '#64748b', marginTop: 4, marginBottom: 24 },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#2563eb',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
  },
  logoutText: { color: '#fff', fontWeight: '700', fontSize: 15 },
});
