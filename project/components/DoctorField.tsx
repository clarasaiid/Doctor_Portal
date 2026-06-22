import { useEffect } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Stethoscope } from 'lucide-react-native';
import { useDoctors } from '@/hooks/use-doctors';

type Props = {
  value: string;
  onChange: (doctorId: string) => void;
};

export function DoctorField({ value, onChange }: Props) {
  const { doctors, soleDoctor, loading } = useDoctors();

  useEffect(() => {
    if (soleDoctor) {
      onChange(soleDoctor.id);
    } else if (doctors.length > 0 && !doctors.some((d) => d.id === value)) {
      onChange(doctors[0].id);
    }
  }, [doctors, soleDoctor, value, onChange]);

  if (loading) {
    return <Text style={styles.muted}>Loading doctors…</Text>;
  }

  if (doctors.length === 0) {
    return (
      <Text style={styles.warn}>No doctors registered yet. Sign up a doctor account first.</Text>
    );
  }

  if (doctors.length === 1) {
    const d = doctors[0];
    return (
      <View style={styles.sole}>
        <Stethoscope size={14} color="#2563eb" />
        <View style={{ flex: 1 }}>
          <Text style={styles.soleLabel}>Doctor</Text>
          <Text style={styles.soleName}>{d.name}</Text>
          {d.specialty ? <Text style={styles.soleMeta}>{d.specialty}</Text> : null}
        </View>
      </View>
    );
  }

  return (
    <>
      <Text style={styles.label}>Doctor</Text>
      <View style={styles.row}>
        {doctors.map((d) => (
          <TouchableOpacity
            key={d.id}
            style={[styles.chip, value === d.id && styles.chipOn]}
            onPress={() => onChange(d.id)}
          >
            <Text style={[styles.chipText, value === d.id && styles.chipTextOn]}>{d.name}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 11, fontWeight: '700', color: '#64748b', marginBottom: 4 },
  muted: { fontSize: 12, color: '#94a3b8', marginBottom: 10 },
  warn: { fontSize: 12, color: '#b45309', marginBottom: 10, fontWeight: '600' },
  sole: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#bfdbfe',
    backgroundColor: '#f8fafc',
    marginBottom: 10,
  },
  soleLabel: { fontSize: 10, fontWeight: '700', color: '#64748b', textTransform: 'uppercase' },
  soleName: { fontSize: 14, fontWeight: '700', color: '#0f172a' },
  soleMeta: { fontSize: 11, color: '#64748b', marginTop: 2 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#f1f5f9',
  },
  chipOn: { backgroundColor: '#2563eb' },
  chipText: { fontSize: 11, fontWeight: '600', color: '#64748b' },
  chipTextOn: { color: '#fff' },
});
