import type { Appointment } from '@/types/medical';

export function queueStatus(appt: Appointment): string {
  if (appt.status === 'cancelled') return 'cancelled';
  return appt.checkInStatus ?? 'waiting';
}

export function checkInLabel(status?: string | null): string {
  if (!status) return 'Waiting';
  const s = status.toLowerCase();
  if (s === 'waiting') return 'Waiting';
  if (s === 'late') return 'Late';
  if (s === 'checked-in' || s === 'checked in') return 'With doctor';
  if (s === 'in-progress' || s === 'in progress') return 'In progress';
  if (s === 'cancelled') return 'Cancelled';
  if (s === 'completed') return 'Completed';
  return status;
}

export function badgeStyle(status?: string | null): { bg: string; color: string } {
  const s = (status ?? '').toLowerCase();
  if (s === 'late') return { bg: '#fef3c7', color: '#b45309' };
  if (s === 'checked-in' || s === 'checked in' || s === 'in-progress') {
    return { bg: 'rgba(134, 242, 228, 0.35)', color: '#006f66' };
  }
  if (s === 'cancelled') return { bg: '#fee2e2', color: '#ba1a1a' };
  if (s === 'completed') return { bg: 'rgba(0, 74, 198, 0.1)', color: '#004ac6' };
  return { bg: '#e2e8f0', color: '#475569' };
}

export function isInRoom(status: string): boolean {
  const s = status.toLowerCase();
  return s === 'checked-in' || s === 'checked in' || s === 'in-progress';
}

export function findActiveInRoomId(appointments: Appointment[]): string | null {
  for (const a of appointments) {
    if (isInRoom(queueStatus(a))) return a.id;
  }
  return null;
}

export type QueueAction = 'cancelled' | 'late' | 'checked-in';

export function applyQueueActionLocal(
  appointments: Appointment[],
  appointmentId: string,
  action: QueueAction
): Appointment[] {
  return appointments.map((a) => {
    if (a.id === appointmentId) {
      if (action === 'cancelled') {
        return { ...a, status: 'cancelled', checkInStatus: 'cancelled' };
      }
      return { ...a, checkInStatus: action };
    }
    if (action === 'checked-in' && isInRoom(queueStatus(a))) {
      return { ...a, checkInStatus: 'completed' };
    }
    return a;
  });
}

export function sortTodayQueue(appointments: Appointment[], today: string): Appointment[] {
  return appointments
    .filter((a) => a.date === today)
    .sort((a, b) => a.time.localeCompare(b.time));
}
