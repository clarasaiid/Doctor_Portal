import type { StaffMember, UserRole } from '@/types/medical';
import { apiFetch } from '@/services/api';

const FALLBACK = {
  doctor: { id: '', name: 'Reception' },
  receptionist: { id: '', name: 'Doctor' },
} as const;

export async function fetchStaffPeer(role: UserRole): Promise<{ id: string; name: string }> {
  const targetRole = role === 'doctor' ? 'receptionist' : 'doctor';
  try {
    const list = await apiFetch<StaffMember[]>(`/staff/?role=${targetRole}`);
    if (list.length > 0) {
      return { id: list[0].id, name: list[0].name };
    }
  } catch {
    /* use fallback */
  }
  return FALLBACK[role];
}
