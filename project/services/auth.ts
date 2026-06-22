import AsyncStorage from '@react-native-async-storage/async-storage';
import type { AuthSession, UserRole } from '@/types/medical';
import { apiFetch } from '@/services/api';

const STORAGE_KEY = '@doctor_system_auth_v1';

export async function loginApi(email: string, password: string) {
  try {
    const session = await apiFetch<AuthSession>('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
    });
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    return { ok: true as const, session };
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : 'Login failed' };
  }
}

export async function signupApi(payload: {
  role: UserRole;
  name: string;
  email: string;
  password: string;
  phone?: string;
  specialty?: string;
}) {
  try {
    const session = await apiFetch<AuthSession>('/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...payload,
        email: payload.email.trim().toLowerCase(),
      }),
    });
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    return { ok: true as const, session };
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : 'Signup failed' };
  }
}
