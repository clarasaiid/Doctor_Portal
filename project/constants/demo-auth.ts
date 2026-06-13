/**
 * Demo login (replace with real API auth later).
 * Password for both demo accounts: clinic123
 */
export const DEMO_PASSWORD = 'clinic123';

export const DEMO_ACCOUNTS = {
  doctor: {
    identifiers: ['doctor@clinic.com', 'dr.ahmed', 'ahmed'],
    userId: 'd1',
    userName: 'Dr. Ahmed Hassan',
  },
  receptionist: {
    identifiers: ['reception@clinic.com', 'reception', 'frontdesk', 'sara'],
    userId: 'r1',
    userName: 'Sara El-Masry',
  },
} as const;

export function normalizeId(s: string) {
  return s.trim().toLowerCase();
}

export function matchesDemoAccount(
  identifier: string,
  password: string,
  role: 'doctor' | 'receptionist'
): { ok: boolean; error?: string } {
  if (password !== DEMO_PASSWORD) {
    return { ok: false, error: 'Invalid password. Demo password is: clinic123' };
  }
  const acc = DEMO_ACCOUNTS[role];
  const id = normalizeId(identifier);
  const hit = acc.identifiers.some((x) => id === x || id.includes(x) || x.includes(id));
  if (!hit) {
    return {
      ok: false,
      error: `This account does not match ${role} login. Try: ${acc.identifiers[0]}`,
    };
  }
  return { ok: true };
}
