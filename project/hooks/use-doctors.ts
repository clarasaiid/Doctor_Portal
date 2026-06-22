import { useCallback, useEffect, useState } from 'react';
import type { StaffMember } from '@/types/medical';
import { apiFetch } from '@/services/api';

export function useDoctors() {
  const [doctors, setDoctors] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(() => {
    setLoading(true);
    return apiFetch<StaffMember[]>('/staff/doctors')
      .then(setDoctors)
      .catch(() => setDoctors([]))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const soleDoctor = doctors.length === 1 ? doctors[0] : null;

  return { doctors, soleDoctor, loading, reload };
}
