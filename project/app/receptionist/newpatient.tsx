import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Stack, router } from 'expo-router';
import { useState } from 'react';
import { ArrowLeft } from 'lucide-react-native';
import type { Patient } from '@/types/medical';
import { apiFetch } from '@/services/api';
import { localDateString } from '@/utils/date';
import { PLACEHOLDER_COLOR, PH } from '@/constants/forms';

export default function NewPatientScreen() {
  const [saving, setSaving] = useState(false);
  const [formName, setFormName] = useState('');
  const [formAge, setFormAge] = useState('');
  const [formGender, setFormGender] = useState<'Male' | 'Female' | 'Other'>('Male');
  const [formPhone, setFormPhone] = useState('');
  const [formEmail, setFormEmail] = useState('');

  const submitNewPatient = async () => {
    if (!formName.trim()) {
      Alert.alert('Name', 'Enter the patient name.');
      return;
    }
    if (!formPhone.trim()) {
      Alert.alert('Phone', 'Enter a phone number.');
      return;
    }
    setSaving(true);
    try {
      const created = await apiFetch<Patient>('/patients/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: `p-${Date.now()}`,
          name: formName.trim(),
          age: parseInt(formAge, 10) || 0,
          gender: formGender,
          phone: formPhone.trim(),
          email: formEmail.trim() || `${Date.now()}@patient.local`,
          status: 'stable',
          lastVisit: localDateString(),
          chronicDiseases: [],
          allergies: [],
          currentMedications: [],
          pastMedicalHistory: [],
        }),
      });
      Alert.alert('Registered', `${created.name} is ready to book.`, [
        { text: 'Book appointment', onPress: () => router.replace('/receptionist/appointments') },
        { text: 'Back to patients', onPress: () => router.replace('/receptionist/patients') },
      ]);
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'Could not register patient');
    } finally {
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <ArrowLeft size={20} color="#334155" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>New patient</Text>
          <Text style={styles.sub}>Register a patient for the clinic</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <Text style={styles.inputLabel}>Full name</Text>
          <TextInput
            style={styles.input}
            value={formName}
            onChangeText={setFormName}
            placeholder={PH.patientName}
            placeholderTextColor={PLACEHOLDER_COLOR}
          />
          <Text style={styles.inputLabel}>Age</Text>
          <TextInput
            style={styles.input}
            value={formAge}
            onChangeText={setFormAge}
            keyboardType="number-pad"
            placeholder={PH.age}
            placeholderTextColor={PLACEHOLDER_COLOR}
          />
          <Text style={styles.inputLabel}>Gender</Text>
          <View style={styles.chipRow}>
            {(['Male', 'Female', 'Other'] as const).map((g) => (
              <TouchableOpacity
                key={g}
                style={[styles.chip, formGender === g && styles.chipOn]}
                onPress={() => setFormGender(g)}
              >
                <Text style={[styles.chipText, formGender === g && styles.chipTextOn]}>{g}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={styles.inputLabel}>Phone</Text>
          <TextInput
            style={styles.input}
            value={formPhone}
            onChangeText={setFormPhone}
            keyboardType="phone-pad"
            placeholder={PH.phone}
            placeholderTextColor={PLACEHOLDER_COLOR}
          />
          <Text style={styles.inputLabel}>Email (optional)</Text>
          <TextInput
            style={styles.input}
            value={formEmail}
            onChangeText={setFormEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            placeholder={PH.emailOptional}
            placeholderTextColor={PLACEHOLDER_COLOR}
          />
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <TouchableOpacity style={styles.cancelBtn} onPress={() => router.back()}>
          <Text style={styles.cancelBtnText}>Cancel</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.saveBtn} onPress={submitNewPatient} disabled={saving}>
          {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveBtnText}>Save patient</Text>}
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#eff6ff' },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 20, fontWeight: '800', color: '#0f172a' },
  sub: { fontSize: 12, color: '#64748b', marginTop: 2 },
  scroll: { padding: 16, paddingBottom: 24 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  inputLabel: { fontSize: 12, fontWeight: '600', color: '#64748b', marginBottom: 6, marginTop: 8 },
  input: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0f172a',
    backgroundColor: '#f8fafc',
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  chipOn: { backgroundColor: '#2563eb', borderColor: '#2563eb' },
  chipText: { fontSize: 12, fontWeight: '600', color: '#64748b' },
  chipTextOn: { color: '#fff' },
  footer: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    backgroundColor: '#fff',
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    alignItems: 'center',
  },
  cancelBtnText: { color: '#64748b', fontWeight: '700', fontSize: 14 },
  saveBtn: {
    flex: 1,
    backgroundColor: '#2563eb',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  saveBtnText: { color: '#fff', fontWeight: '700', fontSize: 14 },
});
