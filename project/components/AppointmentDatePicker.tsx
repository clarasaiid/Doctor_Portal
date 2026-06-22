import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ChevronLeft, ChevronRight, Calendar } from 'lucide-react-native';
import { localDateString, parseLocalDate } from '@/utils/date';

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

type Props = {
  value: string;
  onChange: (iso: string) => void;
  minDate?: string;
};

function monthGrid(year: number, month: number) {
  const first = new Date(year, month, 1);
  const startPad = first.getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (number | null)[] = [];
  for (let i = 0; i < startPad; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

export function AppointmentDatePicker({ value, onChange, minDate }: Props) {
  const selected = parseLocalDate(value) ?? new Date();
  const todayIso = localDateString();
  const min = minDate ?? todayIso;

  const [viewYear, setViewYear] = useState(selected.getFullYear());
  const [viewMonth, setViewMonth] = useState(selected.getMonth());

  const cells = useMemo(() => monthGrid(viewYear, viewMonth), [viewYear, viewMonth]);

  const shiftMonth = (delta: number) => {
    const d = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
  };

  const pickDay = (day: number) => {
    const iso = localDateString(new Date(viewYear, viewMonth, day));
    if (iso < min) return;
    onChange(iso);
  };

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Calendar size={13} color="#2563eb" />
        <Text style={styles.headerLabel}>Date</Text>
        {value ? <Text style={styles.headerValue}>{value}</Text> : null}
      </View>

      <View style={styles.nav}>
        <Pressable onPress={() => shiftMonth(-1)} style={styles.navBtn} hitSlop={6}>
          <ChevronLeft size={14} color="#475569" />
        </Pressable>
        <Text style={styles.monthTitle}>
          {MONTHS[viewMonth].slice(0, 3)} {viewYear}
        </Text>
        <Pressable onPress={() => shiftMonth(1)} style={styles.navBtn} hitSlop={6}>
          <ChevronRight size={14} color="#475569" />
        </Pressable>
      </View>

      <View style={styles.weekRow}>
        {WEEKDAYS.map((w, i) => (
          <Text key={`${w}-${i}`} style={styles.weekday}>
            {w}
          </Text>
        ))}
      </View>

      <View style={styles.grid}>
        {cells.map((day, i) => {
          if (day === null) return <View key={`e-${i}`} style={styles.cell} />;
          const iso = localDateString(new Date(viewYear, viewMonth, day));
          const isSelected = iso === value;
          const isToday = iso === todayIso;
          const isDisabled = iso < min;
          return (
            <Pressable
              key={iso}
              style={[
                styles.cell,
                isSelected && styles.cellSelected,
                isToday && !isSelected && styles.cellToday,
                isDisabled && styles.cellDisabled,
              ]}
              onPress={() => pickDay(day)}
              disabled={isDisabled}
            >
              <Text
                style={[
                  styles.dayText,
                  isSelected && styles.dayTextSelected,
                  isDisabled && styles.dayTextDisabled,
                ]}
              >
                {day}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    alignSelf: 'flex-start',
    maxWidth: 240,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 10,
    padding: 8,
    marginBottom: 10,
    backgroundColor: '#fff',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  headerLabel: { fontSize: 10, fontWeight: '700', color: '#64748b', flex: 1 },
  headerValue: { fontSize: 10, fontWeight: '700', color: '#2563eb' },
  nav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  navBtn: {
    width: 22,
    height: 22,
    borderRadius: 6,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthTitle: { fontSize: 11, fontWeight: '700', color: '#0f172a' },
  weekRow: { flexDirection: 'row', marginBottom: 2 },
  weekday: {
    width: 30,
    textAlign: 'center',
    fontSize: 9,
    fontWeight: '700',
    color: '#94a3b8',
    paddingVertical: 2,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', width: 210 },
  cell: {
    width: 30,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 6,
  },
  cellSelected: { backgroundColor: '#2563eb' },
  cellToday: { borderWidth: 1, borderColor: '#93c5fd' },
  cellDisabled: { opacity: 0.35 },
  dayText: { fontSize: 11, fontWeight: '600', color: '#334155' },
  dayTextSelected: { color: '#fff' },
  dayTextDisabled: { color: '#cbd5e1' },
});
