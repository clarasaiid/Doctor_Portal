import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Clock } from 'lucide-react-native';
import { CLINIC_TIME_SLOTS, formatTime12h, normalizeTime24 } from '@/utils/date';

type Props = {
  value: string;
  onChange: (time24: string) => void;
  takenTimes?: Iterable<string>;
};

export function TimeSlotPicker({ value, onChange, takenTimes }: Props) {
  const display = useMemo(() => formatTime12h(value || '10:00'), [value]);

  const takenSet = useMemo(() => {
    if (!takenTimes) return new Set<string>();
    return new Set([...takenTimes].map(normalizeTime24));
  }, [takenTimes]);

  const allTaken = CLINIC_TIME_SLOTS.every((s) => takenSet.has(s));

  return (
    <View style={styles.wrap}>
      <View style={styles.header}>
        <Clock size={16} color="#2563eb" />
        <Text style={styles.headerLabel}>Appointment time</Text>
        <Text style={styles.headerValue}>{display}</Text>
      </View>
      {allTaken ? (
        <Text style={styles.warn}>All slots booked for this day — pick another date.</Text>
      ) : null}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
        keyboardShouldPersistTaps="handled"
      >
        {CLINIC_TIME_SLOTS.map((slot) => {
          const isTaken = takenSet.has(slot);
          const on = !isTaken && slot === normalizeTime24(value);
          return (
            <Pressable
              key={slot}
              style={[styles.chip, on && styles.chipOn, isTaken && styles.chipDisabled]}
              onPress={() => !isTaken && onChange(slot)}
              disabled={isTaken}
            >
              <Text style={[styles.chipText, on && styles.chipTextOn, isTaken && styles.chipTextDisabled]}>
                {formatTime12h(slot)}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
    backgroundColor: '#fff',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  headerLabel: { fontSize: 12, fontWeight: '700', color: '#64748b', flex: 1 },
  headerValue: { fontSize: 12, fontWeight: '700', color: '#2563eb' },
  warn: { fontSize: 11, color: '#b45309', marginBottom: 8, fontWeight: '600' },
  row: { gap: 8, paddingRight: 4 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  chipOn: { backgroundColor: '#2563eb', borderColor: '#2563eb' },
  chipDisabled: { opacity: 0.35, backgroundColor: '#f8fafc' },
  chipText: { fontSize: 12, fontWeight: '600', color: '#475569' },
  chipTextOn: { color: '#fff' },
  chipTextDisabled: { color: '#cbd5e1' },
});
