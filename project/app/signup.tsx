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
import { Stack, router } from 'expo-router';
import { Activity, Building2, Lock, Mail, Phone, Stethoscope, UserRound } from 'lucide-react-native';
import { useAuth } from '@/contexts/auth-context';
import type { UserRole } from '@/types/medical';
import { PLACEHOLDER_COLOR, PH } from '@/constants/forms';

export default function SignupScreen() {
  const { signup } = useAuth();
  const [role, setRole] = useState<UserRole>('doctor');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);

  const onSubmit = async () => {
    if (!name.trim()) {
      Alert.alert('Required', 'Enter your full name.');
      return;
    }
    if (!email.trim()) {
      Alert.alert('Required', 'Enter your email.');
      return;
    }
    if (password.length < 6) {
      Alert.alert('Password', 'Use at least 6 characters.');
      return;
    }
    if (password !== confirm) {
      Alert.alert('Password', 'Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const res = await signup({
        role,
        name: name.trim(),
        email: email.trim(),
        password,
        phone: phone.trim() || undefined,
        specialty: role === 'doctor' ? specialty.trim() || undefined : undefined,
      });
      if (!res.ok) {
        Alert.alert('Signup failed', res.error || 'Try again.');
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
          <Text style={styles.title}>Create account</Text>
          <Text style={styles.subtitle}>Register as a doctor or receptionist for your clinic</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.label}>I am a</Text>
          <View style={styles.roleRow}>
            <TouchableOpacity
              style={[styles.roleChip, role === 'doctor' && styles.roleChipActive]}
              onPress={() => setRole('doctor')}
            >
              <Activity size={18} color={role === 'doctor' ? '#fff' : '#64748b'} />
              <Text style={[styles.roleChipText, role === 'doctor' && styles.roleChipTextActive]}>Doctor</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.roleChip, role === 'receptionist' && styles.roleChipActive]}
              onPress={() => setRole('receptionist')}
            >
              <Building2 size={18} color={role === 'receptionist' ? '#fff' : '#64748b'} />
              <Text style={[styles.roleChipText, role === 'receptionist' && styles.roleChipTextActive]}>
                Receptionist
              </Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.label}>Full name</Text>
          <View style={styles.inputWrap}>
            <UserRound size={18} color="#94a3b8" style={styles.inputIcon} />
            <TextInput
              style={styles.input}
              placeholder={PH.signupName}
              placeholderTextColor={PLACEHOLDER_COLOR}
              value={name}
              onChangeText={setName}
            />
          </View>

          <Text style={styles.label}>Email</Text>
          <View style={styles.inputWrap}>
            <Mail size={18} color="#94a3b8" style={styles.inputIcon} />
            <TextInput
              style={styles.input}
              placeholder={PH.loginEmail}
              placeholderTextColor={PLACEHOLDER_COLOR}
              autoCapitalize="none"
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
            />
          </View>

          <Text style={styles.label}>Phone (optional)</Text>
          <View style={styles.inputWrap}>
            <Phone size={18} color="#94a3b8" style={styles.inputIcon} />
            <TextInput
              style={styles.input}
              placeholder={PH.signupPhone}
              placeholderTextColor={PLACEHOLDER_COLOR}
              keyboardType="phone-pad"
              value={phone}
              onChangeText={setPhone}
            />
          </View>

          {role === 'doctor' ? (
            <>
              <Text style={styles.label}>Specialty (optional)</Text>
              <View style={styles.inputWrap}>
                <Stethoscope size={18} color="#94a3b8" style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  placeholder={PH.signupSpecialty}
                  placeholderTextColor={PLACEHOLDER_COLOR}
                  value={specialty}
                  onChangeText={setSpecialty}
                />
              </View>
            </>
          ) : null}

          <Text style={styles.label}>Password</Text>
          <View style={styles.inputWrap}>
            <Lock size={18} color="#94a3b8" style={styles.inputIcon} />
            <TextInput
              style={styles.input}
              placeholder={PH.signupPassword}
              placeholderTextColor={PLACEHOLDER_COLOR}
              secureTextEntry
              value={password}
              onChangeText={setPassword}
            />
          </View>

          <Text style={styles.label}>Confirm password</Text>
          <View style={styles.inputWrap}>
            <Lock size={18} color="#94a3b8" style={styles.inputIcon} />
            <TextInput
              style={styles.input}
              placeholder={PH.signupConfirm}
              placeholderTextColor={PLACEHOLDER_COLOR}
              secureTextEntry
              value={confirm}
              onChangeText={setConfirm}
            />
          </View>

          <TouchableOpacity
            style={[styles.primaryBtn, busy && styles.primaryBtnDisabled]}
            onPress={onSubmit}
            disabled={busy}
          >
            {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryBtnText}>Create account</Text>}
          </TouchableOpacity>

          <TouchableOpacity style={styles.linkBtn} onPress={() => router.replace('/login')}>
            <Text style={styles.linkText}>Already have an account? Sign in</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#eff6ff' },
  scroll: { flexGrow: 1, padding: 24, paddingTop: 48, paddingBottom: 40 },
  hero: { alignItems: 'center', marginBottom: 24 },
  title: { fontSize: 24, fontWeight: '800', color: '#0f172a' },
  subtitle: { fontSize: 14, color: '#64748b', marginTop: 6, textAlign: 'center' },
  card: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 22,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    maxWidth: 480,
    width: '100%',
    alignSelf: 'center',
  },
  label: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748b',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: 8,
    marginTop: 4,
  },
  roleRow: { flexDirection: 'row', gap: 10, marginBottom: 14 },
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
  roleChipActive: { backgroundColor: '#2563eb', borderColor: '#2563eb' },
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
    marginBottom: 12,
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
  linkBtn: { marginTop: 16, alignItems: 'center', paddingVertical: 8 },
  linkText: { color: '#2563eb', fontWeight: '600', fontSize: 14 },
});
