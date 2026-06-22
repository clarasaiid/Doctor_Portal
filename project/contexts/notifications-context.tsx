import createContextHook from '@nkzw/create-context-hook';
import { useCallback, useEffect, useState } from 'react';
import { usePathname } from 'expo-router';
import type { Alert, Patient } from '@/types/medical';
import { apiFetch } from '@/services/api';
import { useUser } from '@/contexts/user-context';

export const [NotificationsProvider, useNotifications] = createContextHook(() => {
  const { userId, role } = useUser();
  const pathname = usePathname();
  const [unreadDoctor, setUnreadDoctor] = useState(0);
  const [unreadClinic, setUnreadClinic] = useState(0);

  const refresh = useCallback(async () => {
    try {
      const alerts = await apiFetch<Alert[]>('/alerts/');
      setUnreadClinic(alerts.filter((a) => !a.read).length);

      const patients = await apiFetch<Patient[]>('/patients/');
      const assigned = new Set(
        patients.filter((p) => p.assignedDoctorId === userId).map((p) => p.id)
      );
      setUnreadDoctor(alerts.filter((a) => !a.read && assigned.has(a.patientId)).length);
    } catch {
      setUnreadDoctor(0);
      setUnreadClinic(0);
    }
  }, [userId]);

  useEffect(() => {
    if (role === 'doctor' || role === 'receptionist') {
      refresh();
    }
  }, [refresh, pathname, role]);

  const decrementUnread = useCallback((scope: 'doctor' | 'clinic', by = 1) => {
    if (scope === 'clinic') {
      setUnreadClinic((c) => Math.max(0, c - by));
    } else {
      setUnreadDoctor((c) => Math.max(0, c - by));
    }
  }, []);

  const clearUnread = useCallback((scope: 'doctor' | 'clinic') => {
    if (scope === 'clinic') setUnreadClinic(0);
    else setUnreadDoctor(0);
  }, []);

  return {
    unreadDoctor,
    unreadClinic,
    refresh,
    decrementUnread,
    clearUnread,
  };
});
