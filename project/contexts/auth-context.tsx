import createContextHook from '@nkzw/create-context-hook';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';
import { router } from 'expo-router';
import { useUser } from '@/contexts/user-context';
import type { AuthSession, UserRole } from '@/types/medical';
import { loginApi, signupApi } from '@/services/auth';

const STORAGE_KEY = '@doctor_system_auth_v1';

function goToRoleHome(role: UserRole) {
  if (role === 'receptionist') {
    router.replace('/receptionist');
  } else {
    router.replace('/(tabs)');
  }
}

export const [AuthProvider, useAuth] = createContextHook(() => {
  const { setRole, setUserId, setUserName, setIdentifier } = useUser();
  const [isReady, setIsReady] = useState(false);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [pendingHome, setPendingHome] = useState<UserRole | null>(null);

  const applySession = useCallback(
    (s: AuthSession) => {
      setSession(s);
      setRole(s.role);
      setUserId(s.userId);
      setUserName(s.userName);
      setIdentifier(s.identifier ?? '');
    },
    [setRole, setUserId, setUserName, setIdentifier]
  );

  useEffect(() => {
    if (!pendingHome || session?.role !== pendingHome) return;
    goToRoleHome(pendingHome);
    setPendingHome(null);
  }, [pendingHome, session]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw && !cancelled) {
          const s = JSON.parse(raw) as AuthSession;
          if (s?.role && s?.userId && s?.userName) {
            applySession(s);
          }
        }
      } catch (e) {
        console.warn('Auth hydrate failed', e);
      } finally {
        if (!cancelled) setIsReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [applySession]);

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await loginApi(email, password);
      if (!res.ok) return res;
      applySession(res.session);
      setPendingHome(res.session.role);
      return { ok: true as const };
    },
    [applySession]
  );

  const signup = useCallback(
    async (payload: {
      role: UserRole;
      name: string;
      email: string;
      password: string;
      phone?: string;
      specialty?: string;
    }) => {
      const res = await signupApi(payload);
      if (!res.ok) return res;
      applySession(res.session);
      setPendingHome(res.session.role);
      return { ok: true as const };
    },
    [applySession]
  );

  const logout = useCallback(async () => {
    await AsyncStorage.removeItem(STORAGE_KEY);
    setSession(null);
    setPendingHome(null);
    setRole('doctor');
    setUserId('');
    setUserName('');
    setIdentifier('');
    router.replace('/login');
  }, [setRole, setUserId, setUserName, setIdentifier]);

  return {
    isReady,
    isAuthenticated: !!session,
    session,
    login,
    signup,
    logout,
  };
});
