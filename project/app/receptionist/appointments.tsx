import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Stack, useFocusEffect } from 'expo-router';
import { useEffect, useMemo, useState, useCallback } from 'react';
import { Calendar, Clock, Plus, LayoutGrid, List } from 'lucide-react-native';
import type { Appointment, AppointmentExpense, PaymentStatus } from '@/types/medical';
import { apiFetch } from '@/services/api';
import { localDateString, normalizeTime24, CLINIC_TIME_SLOTS } from '@/utils/date';
import { PatientAutocomplete } from '@/components/PatientAutocomplete';
import { AppointmentDatePicker } from '@/components/AppointmentDatePicker';
import { TimeSlotPicker } from '@/components/TimeSlotPicker';
import { DoctorField } from '@/components/DoctorField';
import { PLACEHOLDER_COLOR, PH } from '@/constants/forms';

type ViewMode = 'list' | 'calendar';
type StatusFilter = 'all' | 'scheduled' | 'completed' | 'cancelled';

const statusStyle: Record<string, { bg: string; color: string }> = {
  scheduled: { bg: '#f1f5f9', color: '#475569' },
  completed: { bg: '#dcfce7', color: '#15803d' },
  cancelled: { bg: '#fee2e2', color: '#b91c1c' },
  pending: { bg: '#fef3c7', color: '#b45309' },
};

function derivePaymentStatus(fee: number, paid: number): PaymentStatus {
  if (paid <= 0) return 'pending';
  if (paid >= fee - 0.01) return 'paid';
  return 'partial';
}

export default function ReceptionistAppointments() {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [query, setQuery] = useState('');

  const [modalVisible, setModalVisible] = useState(false);
  const [modalMode, setModalMode] = useState<'new' | 'edit'>('new');
  const [editing, setEditing] = useState<Appointment | null>(null);
  const [expenses, setExpenses] = useState<AppointmentExpense[]>([]);
  const [saving, setSaving] = useState(false);

  const [formPatientId, setFormPatientId] = useState('');
  const [formPatientName, setFormPatientName] = useState('');
  const [formDate, setFormDate] = useState('');
  const [formTime, setFormTime] = useState('10:00');
  const [formType, setFormType] = useState<'new' | 'follow-up' | 'surgery'>('follow-up');
  const [formDoctorId, setFormDoctorId] = useState('');
  const [formFee, setFormFee] = useState('');
  const [formPaid, setFormPaid] = useState('');
  const [expenseDesc, setExpenseDesc] = useState('');
  const [expenseAmount, setExpenseAmount] = useState('');

  const reload = useCallback(() => {
    setLoading(true);
    apiFetch<Appointment[]>('/appointments/')
      .then(setAppointments)
      .catch(() => setAppointments([]))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload])
  );

  const takenTimesForForm = useMemo(() => {
    if (!formDate) return new Set<string>();
    return new Set(
      appointments
        .filter(
          (a) =>
            a.date === formDate &&
            a.status !== 'cancelled' &&
            a.doctorId === formDoctorId
        )
        .map((a) => normalizeTime24(a.time))
    );
  }, [appointments, formDate, formDoctorId]);

  useEffect(() => {
    if (modalMode !== 'new' || !modalVisible || !formDate) return;
    if (!takenTimesForForm.has(normalizeTime24(formTime))) return;
    const next = CLINIC_TIME_SLOTS.find((s) => !takenTimesForForm.has(s));
    if (next) setFormTime(next);
  }, [formDate, formDoctorId, modalMode, modalVisible, takenTimesForForm, formTime]);

  const openNew = () => {
    const d = new Date();
    setModalMode('new');
    setEditing(null);
    setExpenses([]);
    setFormPatientId('');
    setFormPatientName('');
    setFormDate(localDateString(d));
    setFormTime('10:00');
    setFormType('follow-up');
    setFormDoctorId('d1');
    setFormFee('');
    setFormPaid('');
    setExpenseDesc('');
    setExpenseAmount('');
    setModalVisible(true);
  };

  const openEdit = async (a: Appointment) => {
    setModalMode('edit');
    setEditing(a);
    setFormPatientId(a.patientId);
    setFormDate(a.date);
    setFormTime(a.time);
    setFormType(a.type);
    setFormDoctorId(a.doctorId);
    setFormFee(String(a.consultationFee ?? 0));
    setFormPaid(String(a.amountPaid ?? 0));
    setExpenseDesc('');
    setExpenseAmount('');
    setModalVisible(true);
    try {
      const ex = await apiFetch<AppointmentExpense[]>(`/appointments/${encodeURIComponent(a.id)}/expenses`);
      setExpenses(ex);
    } catch {
      setExpenses([]);
    }
  };

  const submitForm = async () => {
    const fee = parseFloat(formFee) || 0;
    const paid = parseFloat(formPaid) || 0;
    const ps = derivePaymentStatus(fee, paid);

    if (modalMode === 'new') {
      if (!formPatientId) {
        Alert.alert('Patient', 'Search and select a patient from the list.');
        return;
      }
      if (!formDate.trim()) {
        Alert.alert('Date', 'Pick an appointment date on the calendar.');
        return;
      }
      if (!formDoctorId) {
        Alert.alert('Doctor', 'Select a doctor for this appointment.');
        return;
      }
      if (takenTimesForForm.has(normalizeTime24(formTime))) {
        Alert.alert('Time', 'This time slot is already booked. Pick another.');
        return;
      }
      setSaving(true);
      try {
        await apiFetch<Appointment>('/appointments/', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: `a-${Date.now()}`,
            patientId: formPatientId,
            patientName: formPatientName,
            date: formDate.trim(),
            time: formTime.trim(),
            type: formType,
            status: 'scheduled',
            checkInStatus: 'waiting',
            doctorId: formDoctorId,
            consultationFee: fee,
            amountPaid: paid,
            paymentStatus: ps,
            currency: 'EGP',
          }),
        });
        setModalVisible(false);
        reload();
      } catch (e) {
        Alert.alert('Error', e instanceof Error ? e.message : 'Could not create');
      } finally {
        setSaving(false);
      }
      return;
    }

    if (!editing) return;
    setSaving(true);
    try {
      await apiFetch(`/appointments/${encodeURIComponent(editing.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          consultationFee: fee,
          amountPaid: paid,
          paymentStatus: ps,
          currency: 'EGP',
        }),
      });
      setModalVisible(false);
      reload();
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'Could not update');
    } finally {
      setSaving(false);
    }
  };

  const addExpense = async () => {
    if (!editing) return;
    const amt = parseFloat(expenseAmount);
    if (!expenseDesc.trim() || !amt || amt <= 0) {
      Alert.alert('Expense', 'Enter description and a positive amount.');
      return;
    }
    setSaving(true);
    try {
      const ex = await apiFetch<AppointmentExpense>(`/appointments/${encodeURIComponent(editing.id)}/expenses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          description: expenseDesc.trim(),
          amount: amt,
          category: 'other',
        }),
      });
      setExpenses((prev) => [...prev, ex]);
      setExpenseDesc('');
      setExpenseAmount('');
      reload();
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'Could not add expense');
    } finally {
      setSaving(false);
    }
  };

  const filtered = useMemo(() => {
    let list = [...appointments].sort((a, b) => {
      const c = a.date.localeCompare(b.date);
      return c !== 0 ? c : a.time.localeCompare(b.time);
    });
    if (statusFilter !== 'all') {
      list = list.filter((a) => a.status === statusFilter);
    }
    if (query.trim()) {
      const q = query.toLowerCase();
      list = list.filter(
        (a) =>
          a.patientName.toLowerCase().includes(q) ||
          a.id.toLowerCase().includes(q) ||
          a.date.includes(q)
      );
    }
    return list;
  }, [appointments, statusFilter, query]);

  const grouped = useMemo(() => {
    const g: Record<string, Appointment[]> = {};
    filtered.forEach((a) => {
      if (!g[a.date]) g[a.date] = [];
      g[a.date].push(a);
    });
    return g;
  }, [filtered]);

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.title}>Appointments</Text>
        <Text style={styles.sub}>Create, reschedule, and track status & fees</Text>

        <View style={styles.toolbar}>
          <View style={styles.searchBar}>
            <TextInput
              style={styles.searchInput}
              placeholder={PH.searchAppointments}
              placeholderTextColor={PLACEHOLDER_COLOR}
              value={query}
              onChangeText={setQuery}
            />
          </View>
          <View style={styles.viewToggle}>
            <TouchableOpacity
              style={[styles.viewBtn, viewMode === 'list' && styles.viewBtnOn]}
              onPress={() => setViewMode('list')}
            >
              <List size={18} color={viewMode === 'list' ? '#fff' : '#64748b'} />
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.viewBtn, viewMode === 'calendar' && styles.viewBtnOn]}
              onPress={() => setViewMode('calendar')}
            >
              <LayoutGrid size={18} color={viewMode === 'calendar' ? '#fff' : '#64748b'} />
            </TouchableOpacity>
          </View>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
          {(['all', 'scheduled', 'completed', 'cancelled'] as StatusFilter[]).map((f) => (
            <TouchableOpacity
              key={f}
              style={[styles.filterChip, statusFilter === f && styles.filterChipOn]}
              onPress={() => setStatusFilter(f)}
            >
              <Text style={[styles.filterText, statusFilter === f && styles.filterTextOn]}>
                {f.charAt(0).toUpperCase() + f.slice(1)}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <TouchableOpacity style={styles.fab} activeOpacity={0.9} onPress={openNew}>
          <Plus size={22} color="#fff" />
          <Text style={styles.fabText}>New appointment</Text>
        </TouchableOpacity>

        {loading ? (
          <Text style={styles.muted}>Loading…</Text>
        ) : viewMode === 'calendar' ? (
          <View style={styles.card}>
            <View style={styles.calHeader}>
              <Calendar size={20} color="#3b82f6" />
              <Text style={styles.cardTitle}>Calendar view</Text>
            </View>
            <Text style={styles.muted}>Grouped by date — same as list, visual calendar coming later.</Text>
            {Object.keys(grouped).length === 0 ? (
              <Text style={styles.empty}>No appointments</Text>
            ) : (
              Object.entries(grouped).map(([date, apts]) => (
                <View key={date} style={styles.dateBlock}>
                  <Text style={styles.dateLabel}>{date}</Text>
                  {apts.map((a) => (
                    <AppointmentRow key={a.id} a={a} onEdit={() => openEdit(a)} />
                  ))}
                </View>
              ))
            )}
          </View>
        ) : (
          <View style={styles.card}>
            {filtered.length === 0 ? (
              <Text style={styles.empty}>No appointments match filters</Text>
            ) : (
              filtered.map((a) => <AppointmentRow key={a.id} a={a} onEdit={() => openEdit(a)} />)
            )}
          </View>
        )}
      </ScrollView>

      <Modal visible={modalVisible} animationType="slide" transparent onRequestClose={() => setModalVisible(false)}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalOverlay}
        >
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{modalMode === 'new' ? 'New appointment' : 'Edit payment'}</Text>
            <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" style={{ maxHeight: 420 }}>
              {modalMode === 'new' && (
                <Text style={styles.modalHint}>Select patient, then date/time, doctor, and consultation fee.</Text>
              )}
              {modalMode === 'new' && (
                <>
                  <Text style={styles.inputLabel}>Patient</Text>
                  <PatientAutocomplete
                    value={formPatientName}
                    patientId={formPatientId}
                    onSelect={(p) => {
                      setFormPatientId(p.id);
                      setFormPatientName(p.name);
                    }}
                    onClear={() => {
                      setFormPatientId('');
                      setFormPatientName('');
                    }}
                  />
                </>
              )}
              <AppointmentDatePicker value={formDate} onChange={setFormDate} />
              {modalMode === 'new' && (
                <DoctorField value={formDoctorId} onChange={setFormDoctorId} />
              )}
              <TimeSlotPicker
                value={formTime}
                onChange={setFormTime}
                takenTimes={modalMode === 'new' ? takenTimesForForm : undefined}
              />
              {modalMode === 'new' && (
                <>
                  <Text style={styles.inputLabel}>Visit type</Text>
                  <View style={styles.typeRow}>
                    {(['new', 'follow-up', 'surgery'] as const).map((t) => (
                      <TouchableOpacity
                        key={t}
                        style={[styles.typeChip, formType === t && styles.typeChipOn]}
                        onPress={() => setFormType(t)}
                      >
                        <Text style={[styles.typeChipText, formType === t && styles.typeChipTextOn]}>{t}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </>
              )}
              <Text style={styles.inputLabel}>Consultation fee ({'EGP'})</Text>
              <TextInput
                style={styles.input}
                keyboardType="decimal-pad"
                value={formFee}
                onChangeText={setFormFee}
                placeholder={PH.consultationFee}
                placeholderTextColor={PLACEHOLDER_COLOR}
              />
              <Text style={styles.inputLabel}>Amount paid</Text>
              <TextInput
                style={styles.input}
                keyboardType="decimal-pad"
                value={formPaid}
                onChangeText={setFormPaid}
                placeholder={PH.amountPaid}
                placeholderTextColor={PLACEHOLDER_COLOR}
              />
              {modalMode === 'edit' && editing && (
                <>
                  <Text style={[styles.inputLabel, { marginTop: 12 }]}>Extra charges (labs, procedures)</Text>
                  {expenses.map((ex) => (
                    <View key={ex.id} style={styles.expRow}>
                      <Text style={styles.expDesc}>{ex.description}</Text>
                      <Text style={styles.expAmt}>{ex.amount.toFixed(0)}</Text>
                    </View>
                  ))}
                  <TextInput
                    style={styles.input}
                    value={expenseDesc}
                    onChangeText={setExpenseDesc}
                    placeholder={PH.expenseDesc}
                    placeholderTextColor={PLACEHOLDER_COLOR}
                  />
                  <TextInput
                    style={styles.input}
                    keyboardType="decimal-pad"
                    value={expenseAmount}
                    onChangeText={setExpenseAmount}
                    placeholder={PH.expenseAmount}
                    placeholderTextColor={PLACEHOLDER_COLOR}
                  />
                  <TouchableOpacity style={styles.secondaryBtn} onPress={addExpense} disabled={saving}>
                    <Text style={styles.secondaryBtnText}>Add expense</Text>
                  </TouchableOpacity>
                </>
              )}
            </ScrollView>
            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setModalVisible(false)}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.saveBtn} onPress={submitForm} disabled={saving}>
                {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveBtnText}>Save</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

function AppointmentRow({ a, onEdit }: { a: Appointment; onEdit: () => void }) {
  const st = statusStyle[a.status] || statusStyle.scheduled;
  const fee = a.consultationFee ?? 0;
  const paid = a.amountPaid ?? 0;
  const cur = a.currency ?? 'EGP';
  return (
    <View style={styles.apptRow}>
      <View style={styles.apptLeft}>
        <View style={styles.timePill}>
          <Clock size={14} color="#3b82f6" />
          <Text style={styles.timeText}>{a.time}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.patientName}>{a.patientName}</Text>
          <Text style={styles.apptMeta}>
            {a.date} · {a.type} · Fee {fee.toFixed(0)} {cur} · Paid {paid.toFixed(0)} · {a.paymentStatus ?? 'pending'}
          </Text>
        </View>
      </View>
      <View style={[styles.statusPill, { backgroundColor: st.bg }]}>
        <Text style={[styles.statusText, { color: st.color }]}>{a.status}</Text>
      </View>
      <View style={styles.rowActions}>
        <TouchableOpacity onPress={onEdit}>
          <Text style={styles.miniAction}>Edit / pay</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#eff6ff' },
  scroll: { padding: 16, paddingBottom: 48 },
  title: { fontSize: 20, fontWeight: '800', color: '#0f172a' },
  sub: { fontSize: 13, color: '#64748b', marginBottom: 14 },
  toolbar: { flexDirection: 'row', gap: 10, marginBottom: 12, alignItems: 'center' },
  searchBar: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    paddingHorizontal: 12,
  },
  searchInput: { paddingVertical: 10, fontSize: 13, color: '#0f172a' },
  viewToggle: { flexDirection: 'row', backgroundColor: '#f1f5f9', borderRadius: 10, padding: 4 },
  viewBtn: { padding: 8, borderRadius: 8 },
  viewBtnOn: { backgroundColor: '#2563eb' },
  filters: { gap: 8, paddingBottom: 12 },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  filterChipOn: { backgroundColor: '#2563eb', borderColor: '#2563eb' },
  filterText: { fontSize: 12, fontWeight: '600', color: '#64748b' },
  filterTextOn: { color: '#fff' },
  fab: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#2563eb',
    paddingVertical: 12,
    borderRadius: 12,
    marginBottom: 14,
  },
  fabText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  calHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  cardTitle: { fontSize: 14, fontWeight: '700', color: '#3b82f6' },
  muted: { fontSize: 12, color: '#94a3b8', marginBottom: 8 },
  empty: { textAlign: 'center', color: '#94a3b8', padding: 24 },
  dateBlock: { marginTop: 12 },
  dateLabel: { fontSize: 12, fontWeight: '700', color: '#64748b', marginBottom: 8 },
  apptRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  apptLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 200 },
  timePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#eff6ff',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  timeText: { fontSize: 12, fontWeight: '700', color: '#1e40af' },
  patientName: { fontSize: 13, fontWeight: '600', color: '#0f172a' },
  apptMeta: { fontSize: 11, color: '#94a3b8' },
  statusPill: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  statusText: { fontSize: 10, fontWeight: '700' },
  rowActions: { flexDirection: 'row', gap: 10 },
  miniAction: { fontSize: 11, fontWeight: '600', color: '#2563eb' },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.45)',
    justifyContent: 'center',
    padding: 16,
  },
  modalCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    maxHeight: '90%',
  },
  modalTitle: { fontSize: 17, fontWeight: '800', color: '#0f172a', marginBottom: 8 },
  modalHint: { fontSize: 12, color: '#64748b', marginBottom: 10 },
  inputLabel: { fontSize: 11, fontWeight: '700', color: '#64748b', marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    marginBottom: 10,
    color: '#0f172a',
  },
  pickerBlock: { marginBottom: 10, maxHeight: 120 },
  typeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  typeChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#f1f5f9',
  },
  typeChipOn: { backgroundColor: '#2563eb' },
  typeChipText: { fontSize: 11, fontWeight: '600', color: '#64748b' },
  typeChipTextOn: { color: '#fff' },
  expRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 2 },
  expDesc: { fontSize: 12, color: '#475569' },
  expAmt: { fontSize: 12, fontWeight: '700', color: '#0f172a' },
  modalActions: { flexDirection: 'row', gap: 12, marginTop: 12,
    justifyContent: 'flex-end' },
  cancelBtn: { paddingVertical: 12, paddingHorizontal: 16 },
  cancelBtnText: { color: '#64748b', fontWeight: '600' },
  saveBtn: {
    backgroundColor: '#2563eb',
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 10,
    minWidth: 100,
    alignItems: 'center',
  },
  saveBtnText: { color: '#fff', fontWeight: '700' },
  secondaryBtn: {
    alignSelf: 'flex-start',
    backgroundColor: '#f1f5f9',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    marginBottom: 8,
  },
  secondaryBtnText: { color: '#2563eb', fontWeight: '700', fontSize: 12 },
});
