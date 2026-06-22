import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { FileText, Pill, Save } from 'lucide-react-native';
import { DetailModal } from '@/components/DetailModal';
import { useAuth } from '@/contexts/auth-context';
import { apiFetch } from '@/services/api';
import type { Patient, Prescription } from '@/types/medical';
import { drugQueryFromPrescription, searchDrugs } from '@/utils/drug-search';
import { printPrescription } from '@/utils/prescription-pdf';

type PrescriptionModalProps = {
  visible: boolean;
  onClose: () => void;
  patient: Patient;
  userName: string;
  userId: string | null;
  initialText?: string;
  onSaved: (saved: Prescription, updatedMedications: string[]) => void;
};

export function PrescriptionModal({
  visible,
  onClose,
  patient,
  userName,
  userId,
  initialText = '',
  onSaved,
}: PrescriptionModalProps) {
  const [prescriptionText, setPrescriptionText] = useState('');
  const [prescriptionError, setPrescriptionError] = useState<string | null>(null);
  const [addedMeds, setAddedMeds] = useState<string[]>([]);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [pendingDosageFor, setPendingDosageFor] = useState<string | null>(null);
  const [dosageInput, setDosageInput] = useState('');
  const [isSavingPrescription, setIsSavingPrescription] = useState(false);

  const suggestionTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dosageInputRef = useRef<TextInput>(null);
  const prescriptionInputRef = useRef<TextInput>(null);
  const { session } = useAuth();

  useEffect(() => {
    if (!visible) {
      setPrescriptionText('');
      setPrescriptionError(null);
      setAddedMeds([]);
      setSuggestions([]);
      setShowSuggestions(false);
      setPendingDosageFor(null);
      setDosageInput('');
      return;
    }

    setPrescriptionError(null);
    setPendingDosageFor(null);
    setDosageInput('');
    setSuggestions([]);
    setShowSuggestions(false);
    setAddedMeds([]);
    setPrescriptionText(initialText);
    const t = setTimeout(() => prescriptionInputRef.current?.focus(), 150);
    return () => clearTimeout(t);
  }, [visible, initialText]);

  useEffect(() => {
    if (pendingDosageFor) {
      const t = setTimeout(() => dosageInputRef.current?.focus(), 100);
      return () => clearTimeout(t);
    }
  }, [pendingDosageFor]);

  useEffect(
    () => () => {
      if (suggestionTimeoutRef.current) clearTimeout(suggestionTimeoutRef.current);
    },
    []
  );

  const currentMedsList = [...patient.currentMedications, ...addedMeds];

  const appendToPrescription = (med: string) => {
    setPrescriptionText((prev) => (prev ? `${prev}\n${med}` : med));
    setAddedMeds((prev) => {
      if (patient.currentMedications.includes(med) || prev.includes(med)) return prev;
      return [...prev, med];
    });
  };

  const handlePrescriptionChange = (text: string) => {
    if (pendingDosageFor) return;
    setPrescriptionText(text);
    setPrescriptionError(null);

    if (suggestionTimeoutRef.current) clearTimeout(suggestionTimeoutRef.current);
    suggestionTimeoutRef.current = setTimeout(() => {
      const q = drugQueryFromPrescription(text);
      if (q.length >= 2) {
        const matches = searchDrugs(q);
        setSuggestions(matches);
        setShowSuggestions(matches.length > 0);
      } else {
        setSuggestions([]);
        setShowSuggestions(false);
      }
      suggestionTimeoutRef.current = null;
    }, 150);
  };

  const selectSuggestion = (name: string) => {
    setPrescriptionText((prev) => {
      const lines = prev.split('\n');
      lines[lines.length - 1] = `${name} `;
      return lines.join('\n');
    });
    setShowSuggestions(false);
    setSuggestions([]);
    setPendingDosageFor(name);
    setDosageInput('');
  };

  const confirmDosageAdd = () => {
    if (!pendingDosageFor) return;
    const name = pendingDosageFor;
    const dosage = dosageInput.trim();
    const fullLine = dosage ? `${name} - ${dosage}` : name;
    setPrescriptionText((prev) => {
      const lines = prev.split('\n');
      lines[lines.length - 1] = fullLine;
      return `${lines.join('\n')}\n`;
    });
    setAddedMeds((prev) => {
      if (patient.currentMedications.includes(fullLine) || prev.includes(fullLine)) return prev;
      return [...prev, fullLine];
    });
    setPendingDosageFor(null);
    setDosageInput('');
  };

  const skipDosage = () => {
    if (!pendingDosageFor) return;
    const name = pendingDosageFor;
    setPrescriptionText((prev) => {
      const lines = prev.split('\n');
      lines[lines.length - 1] = name;
      return `${lines.join('\n')}\n`;
    });
    setAddedMeds((prev) => {
      if (patient.currentMedications.includes(name) || prev.includes(name)) return prev;
      return [...prev, name];
    });
    setPendingDosageFor(null);
    setDosageInput('');
  };

  const handlePrint = async () => {
    await printPrescription({
      patient,
      doctor: {
        name: userName,
        email: session?.identifier,
        phone: session?.phone,
        specialty: session?.specialty,
      },
      bodyText: prescriptionText,
    });
  };

  const savePrescription = async () => {
    const text = prescriptionText.trim();
    if (!text) {
      setPrescriptionError('Add at least one medication line.');
      return;
    }
    try {
      setPrescriptionError(null);
      setIsSavingPrescription(true);
      const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
      const body = {
        doctorId: userId || undefined,
        doctorName: userName,
        bodyText: text,
        medications: lines,
        notes:
          lines.filter((l) => !/take|before|after|daily|times|hours|sleep|food|mg|ml|tablet|capsule/i.test(l))
            .slice(0, 8)
            .join('\n') || undefined,
        instructions:
          lines.filter((l) => /take|before|after|daily|times|hours|sleep|food|mg|ml|tablet|capsule/i.test(l))
            .slice(0, 8)
            .join('\n') || undefined,
      };
      const saved = await apiFetch<Prescription>(`/patients/${encodeURIComponent(patient.id)}/prescriptions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const merged = [...patient.currentMedications];
      for (const med of lines) {
        if (!merged.includes(med)) merged.push(med);
      }
      onSaved(saved, merged);
      onClose();
      Alert.alert('Saved', 'Prescription saved to patient record.');
    } catch (e) {
      console.error(e);
      setPrescriptionError(e instanceof Error ? e.message : 'Failed to save prescription');
    } finally {
      setIsSavingPrescription(false);
    }
  };

  return (
    <DetailModal title="Write Prescription" visible={visible} onClose={onClose}>
      {prescriptionError ? <Text style={styles.prescriptionError}>{prescriptionError}</Text> : null}
      <Text style={styles.label}>Current Medications</Text>
      {currentMedsList.length === 0 ? (
        <Text style={[styles.emptyText, { marginBottom: 12 }]}>
          No medications on file yet — type below or save a prescription to add them.
        </Text>
      ) : (
        <View style={styles.medChipsRow}>
          {currentMedsList.map((med, i) =>
            Platform.OS === 'web' ? (
              <View
                key={`${med}-${i}`}
                style={styles.medChip}
                // @ts-expect-error web drag-and-drop
                draggable
                onDragStart={(e: { dataTransfer?: { setData: (a: string, b: string) => void; effectAllowed: string } }) => {
                  e.dataTransfer?.setData('text/plain', med);
                  if (e.dataTransfer) e.dataTransfer.effectAllowed = 'copy';
                }}
              >
                <TouchableOpacity style={styles.medChipInner} onPress={() => appendToPrescription(med)}>
                  <Pill size={14} color="#3b82f6" />
                  <Text style={styles.medChipText}>{med}</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity key={`${med}-${i}`} style={styles.medChip} onPress={() => appendToPrescription(med)}>
                <Pill size={14} color="#3b82f6" />
                <Text style={styles.medChipText}>{med}</Text>
              </TouchableOpacity>
            )
          )}
        </View>
      )}
      <View
        style={styles.prescriptionDropZone}
        {...(Platform.OS === 'web'
          ? {
              onDragOver: (e: unknown) => {
                (e as { preventDefault: () => void }).preventDefault();
                const ev = e as { dataTransfer?: { dropEffect: string } };
                if (ev.dataTransfer) ev.dataTransfer.dropEffect = 'copy';
              },
              onDrop: (e: unknown) => {
                (e as { preventDefault: () => void }).preventDefault();
                const t = (e as { dataTransfer?: { getData: (t: string) => string } }).dataTransfer?.getData?.('text/plain');
                if (t) appendToPrescription(t);
              },
            }
          : {})}
      >
        {showSuggestions && suggestions.length > 0 && (
          <View style={styles.suggestionsBox}>
            <ScrollView keyboardShouldPersistTaps="handled" nestedScrollEnabled style={styles.suggestionsScroll}>
              {suggestions.map((name) => (
                <TouchableOpacity key={name} style={styles.suggestionItem} onPress={() => selectSuggestion(name)}>
                  <Pill size={14} color="#3b82f6" />
                  <Text style={styles.suggestionText}>{name}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}
        <TextInput
          ref={prescriptionInputRef}
          nativeID="prescription-input"
          style={styles.prescriptionInput}
          placeholder="Type 2+ letters for drug suggestions, or drag from above…"
          placeholderTextColor="#94a3b8"
          multiline
          editable={!pendingDosageFor}
          value={prescriptionText}
          onChangeText={handlePrescriptionChange}
          blurOnSubmit={false}
        />
      </View>

      {pendingDosageFor != null && (
        <View style={styles.dosageBar}>
          <Text style={styles.dosageLabel}>Dosage for {pendingDosageFor} (e.g. 500mg, 10mg twice daily)</Text>
          <View style={styles.dosageRow}>
            <TextInput
              ref={dosageInputRef}
              nativeID="dosage-input"
              style={styles.dosageInput}
              placeholder="Dosage (optional)"
              placeholderTextColor="#94a3b8"
              value={dosageInput}
              onChangeText={setDosageInput}
              onSubmitEditing={confirmDosageAdd}
            />
            <TouchableOpacity style={styles.dosageAddBtn} onPress={confirmDosageAdd}>
              <Text style={styles.dosageAddBtnText}>Add</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.dosageSkipBtn} onPress={skipDosage}>
              <Text style={styles.dosageSkipBtnText}>Skip</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      <TouchableOpacity style={styles.printBtn} onPress={handlePrint}>
        <FileText size={18} color="#fff" />
        <Text style={styles.printBtnText}>Print Prescription</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.savePrescriptionBtn} onPress={savePrescription} disabled={isSavingPrescription}>
        <Save size={18} color="#fff" />
        <Text style={styles.printBtnText}>{isSavingPrescription ? 'Saving…' : 'Save to Patient Record'}</Text>
      </TouchableOpacity>
    </DetailModal>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 12, fontWeight: '700', color: '#64748b', marginBottom: 8, textTransform: 'uppercase' },
  emptyText: { color: '#94a3b8', fontSize: 13 },
  medChipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  medChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#eff6ff',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#bfdbfe',
  },
  medChipInner: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  medChipText: { fontSize: 13, color: '#1e40af', fontWeight: '600' },
  prescriptionDropZone: {
    minHeight: 160,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 10,
    backgroundColor: '#fafafa',
    padding: 12,
  },
  prescriptionInput: {
    fontSize: 14,
    color: '#0f172a',
    padding: 0,
    minHeight: 120,
    textAlignVertical: 'top',
  },
  suggestionsBox: {
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 8,
    backgroundColor: '#fff',
    maxHeight: 200,
    zIndex: 50,
    elevation: 8,
    ...(Platform.OS === 'web' ? { boxShadow: '0 4px 12px rgba(15,23,42,0.12)' } : {}),
  },
  suggestionsScroll: { maxHeight: 200 },
  suggestionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  suggestionText: { fontSize: 14, color: '#334155', fontWeight: '500' },
  prescriptionError: { color: '#b91c1c', fontSize: 12, fontWeight: '600', marginBottom: 10 },
  dosageBar: {
    marginTop: 12,
    padding: 12,
    backgroundColor: '#eff6ff',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#bfdbfe',
  },
  dosageLabel: { fontSize: 12, fontWeight: '600', color: '#1e40af', marginBottom: 8 },
  dosageRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dosageInput: {
    flex: 1,
    fontSize: 14,
    color: '#0f172a',
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  dosageAddBtn: { backgroundColor: '#2563eb', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 8 },
  dosageAddBtnText: { fontSize: 13, fontWeight: '600', color: '#fff' },
  dosageSkipBtn: { backgroundColor: '#f1f5f9', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 8 },
  dosageSkipBtnText: { fontSize: 13, fontWeight: '600', color: '#64748b' },
  printBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#0f172a',
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: 10,
    marginTop: 16,
  },
  savePrescriptionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#16a34a',
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: 10,
    marginTop: 10,
  },
  printBtnText: { fontSize: 15, fontWeight: '600', color: '#fff' },
});
