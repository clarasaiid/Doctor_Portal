import { useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { Stack } from 'expo-router';
import { Activity, Building2, Lock, UserRound } from 'lucide-react-native';
import { useAuth } from '@/contexts/auth-context';
import type { UserRole } from '@/types/medical';
import { DEMO_PASSWORD } from '@/constants/demo-auth';

export default function LoginScreen() {
  const { login } = useAuth();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('doctor');
  const [busy, setBusy] = useState(false);

  const onSubmit = async () => {
    const id = identifier.trim();
    if (!id) {
      Alert.alert('Required', 'Enter username or email.');
      return;
    }
    if (!password) {
      Alert.alert('Required', 'Enter password.');
      return;
    }
    setBusy(true);
    try {
      const res = await login(id, password, role);
      if (!res.ok) {
        Alert.alert('Login failed', res.error || 'Try again.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.hero}>
          <View style={styles.logoCircle}>
            <Activity size={36} color="#fff" />
          </View>
          <Text style={styles.title}>Doctor System</Text>
          <Text style={styles.subtitle}>Clinic management & clinical workspace</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Sign in</Text>
          <Text style={styles.cardHint}>Choose your role, then enter your credentials.</Text>

          <Text style={styles.label}>Role</Text>
          <View style={styles.roleRow}>
            <TouchableOpacity
              style={[styles.roleChip, role === 'doctor' && styles.roleChipActive]}
              onPress={() => setRole('doctor')}
              activeOpacity={0.85}
            >
              <Activity size={18} color={role === 'doctor' ? '#fff' : '#64748b'} />
              <Text style={[styles.roleChipText, role === 'doctor' && styles.roleChipTextActive]}>
                Doctor
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.roleChip, role === 'receptionist' && styles.roleChipActive]}
              onPress={() => setRole('receptionist')}
              activeOpacity={0.85}
            >
              <Building2 size={18} color={role === 'receptionist' ? '#fff' : '#64748b'} />
              <Text
                style={[styles.roleChipText, role === 'receptionist' && styles.roleChipTextActive]}
              >
                Receptionist
              </Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.label}>Username or email</Text>
          <View style={styles.inputWrap}>
            <UserRound size={18} color="#94a3b8" style={styles.inputIcon} />
            <TextInput
              style={styles.input}
              placeholder="e.g. doctor@clinic.com"
              placeholderTextColor="#94a3b8"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              value={identifier}
              onChangeText={setIdentifier}
            />
          </View>

          <Text style={styles.label}>Password</Text>
          <View style={styles.inputWrap}>
            <Lock size={18} color="#94a3b8" style={styles.inputIcon} />
            <TextInput
              style={styles.input}
              placeholder="••••••••"
              placeholderTextColor="#94a3b8"
              secureTextEntry
              value={password}
              onChangeText={setPassword}
            />
          </View>

          <TouchableOpacity
            style={[styles.primaryBtn, busy && styles.primaryBtnDisabled]}
            onPress={onSubmit}
            disabled={busy}
            activeOpacity={0.9}
          >
            {busy ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.primaryBtnText}>Log in</Text>
            )}
          </TouchableOpacity>

          <View style={styles.demoBox}>
            <Text style={styles.demoTitle}>Demo accounts</Text>
            <Text style={styles.demoLine}>
              Doctor: <Text style={styles.demoBold}>doctor@clinic.com</Text>
            </Text>
            <Text style={styles.demoLine}>
              Receptionist: <Text style={styles.demoBold}>reception@clinic.com</Text>
            </Text>
            <Text style={styles.demoLine}>
              Password (both): <Text style={styles.demoBold}>{DEMO_PASSWORD}</Text>
            </Text>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#eff6ff' },
  scroll: { flexGrow: 1, padding: 24, paddingTop: 48, paddingBottom: 40 },
  hero: { alignItems: 'center', marginBottom: 28 },
  logoCircle: {
    width: 72,
    height: 72,
    borderRadius: 20,
    backgroundColor: '#3b82f6',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    shadowColor: '#3b82f6',
    shadowOpacity: 0.35,
    shadowRadius: 16,
    elevation: 6,
  },
  title: { fontSize: 26, fontWeight: '800', color: '#0f172a', letterSpacing: -0.5 },
  subtitle: { fontSize: 14, color: '#64748b', marginTop: 6, textAlign: 'center' },
  card: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 22,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 3,
    maxWidth: 480,
    width: '100%',
    alignSelf: 'center',
  },
  cardTitle: { fontSize: 18, fontWeight: '700', color: '#1e293b' },
  cardHint: { fontSize: 12, color: '#94a3b8', marginTop: 4, marginBottom: 18 },
  label: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748b',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: 8,
  },
  roleRow: { flexDirection: 'row', gap: 10, marginBottom: 18 },
  roleChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
  },
  roleChipActive: {
    backgroundColor: '#2563eb',
    borderColor: '#2563eb',
  },
  roleChipText: { fontSize: 14, fontWeight: '600', color: '#64748b' },
  roleChipTextActive: { color: '#fff' },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    paddingHorizontal: 12,
    marginBottom: 14,
  },
  inputIcon: { marginRight: 8 },
  input: { flex: 1, fontSize: 15, color: '#0f172a', paddingVertical: 12 },
  primaryBtn: {
    backgroundColor: '#2563eb',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 8,
  },
  primaryBtnDisabled: { opacity: 0.7 },
  primaryBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  demoBox: {
    marginTop: 22,
    padding: 14,
    backgroundColor: '#f1f5f9',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderStyle: 'dashed',
  },
  demoTitle: { fontSize: 12, fontWeight: '700', color: '#475569', marginBottom: 8 },
  demoLine: { fontSize: 12, color: '#64748b', marginBottom: 4 },
  demoBold: { fontWeight: '700', color: '#1e293b' },
});
