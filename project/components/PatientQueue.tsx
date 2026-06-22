import { StyleSheet, Text, View, ScrollView, TouchableOpacity } from 'react-native';
import { router } from 'expo-router';
import type { Appointment, Patient } from '@/types/medical';
import {
  queueStatus,
  checkInLabel,
  badgeStyle,
  findActiveInRoomId,
  isInRoom,
} from '@/utils/queue';
import { formatTime12h } from '@/utils/date';
import { cp } from '@/constants/carepulse-theme';

function visitLabel(appt: Appointment): string {
  if (appt.type === 'surgery') return 'Pre-Op Consult';
  if (appt.type === 'follow-up') return 'Follow-up';
  if (appt.type === 'new') return 'Initial Exam';
  return 'Routine Check';
}

function QueueRow({
  appt,
  queueNumber,
  isActive,
}: {
  appt: Appointment;
  queueNumber: number;
  isActive: boolean;
}) {
  const status = queueStatus(appt);
  const badge = badgeStyle(status);
  const cancelled = status === 'cancelled';
  const completed = status === 'completed';
  const label = visitLabel(appt);

  return (
    <TouchableOpacity
      style={[
        styles.row,
        isActive && styles.rowActive,
        completed && styles.rowCompleted,
        cancelled && styles.rowCancelled,
      ]}
      onPress={() => router.push(`/patient/${appt.patientId}`)}
      activeOpacity={0.7}
    >
      <View style={[styles.queueNum, isActive && styles.queueNumActive]}>
        <Text style={[styles.queueNumText, isActive && styles.queueNumTextActive]}>
          {queueNumber}
        </Text>
      </View>
      <View style={styles.rowMain}>
        <Text style={[styles.name, cancelled && styles.nameCancelled]} numberOfLines={1}>
          {appt.patientName}
        </Text>
        <Text style={styles.sub} numberOfLines={1}>
          {label} · {formatTime12h(appt.time)}
        </Text>
      </View>
      <View style={[styles.pill, { backgroundColor: badge.bg }]}>
        <Text style={[styles.pillText, { color: badge.color }]}>{checkInLabel(status)}</Text>
      </View>
    </TouchableOpacity>
  );
}

interface PatientQueueProps {
  appointments: Appointment[];
  patients: Patient[];
}

export default function PatientQueue({ appointments, patients: _patients }: PatientQueueProps) {
  const activeId = findActiveInRoomId(appointments);

  return (
    <View style={styles.wrap}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator
        nestedScrollEnabled
        bounces={false}
      >
        {appointments.length === 0 ? (
          <Text style={styles.empty}>No patients in queue today</Text>
        ) : (
          appointments.map((appt, index) => (
            <QueueRow
              key={appt.id}
              appt={appt}
              queueNumber={index + 1}
              isActive={appt.id === activeId || isInRoom(queueStatus(appt))}
            />
          ))
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, minHeight: 0 },
  scroll: { flex: 1 },
  list: { paddingVertical: 4, flexGrow: 1 },
  empty: { fontSize: 12, color: cp.onSurfaceVariant, textAlign: 'center', paddingVertical: 20 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderLeftWidth: 4,
    borderLeftColor: 'transparent',
  },
  rowActive: {
    borderLeftColor: cp.primary,
    backgroundColor: 'rgba(0, 74, 198, 0.05)',
  },
  rowCompleted: { opacity: 0.7 },
  rowCancelled: { opacity: 0.55 },
  queueNum: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: cp.surfaceContainer,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  queueNumActive: {
    backgroundColor: cp.primaryContainer,
  },
  queueNumText: {
    fontSize: 11,
    fontWeight: '800',
    color: cp.onSurfaceVariant,
  },
  queueNumTextActive: {
    color: cp.onPrimary,
  },
  rowMain: { flex: 1, minWidth: 0 },
  name: { fontSize: 14, fontWeight: '600', color: cp.onSurface },
  nameCancelled: { textDecorationLine: 'line-through', color: cp.onSurfaceVariant },
  sub: { fontSize: 11, color: cp.onSurfaceVariant, marginTop: 2 },
  pill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    flexShrink: 0,
  },
  pillText: { fontSize: 10, fontWeight: '500' },
});
