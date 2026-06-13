import createContextHook from '@nkzw/create-context-hook';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';
import { router } from 'expo-router';
import { useUser } from '@/contexts/user-context';
import { DEMO_ACCOUNTS, matchesDemoAccount } from '@/constants/demo-auth';
import type { UserRole } from '@/types/medical';

const STORAGE_KEY = '@doctor_system_auth_v1';

type Session = {
  role: UserRole;
  userId: string;
  userName: string;
  identifier: string;
};

export const [AuthProvider, useAuth] = createContextHook(() => {
  const { setRole, setUserId, setUserName, setIdentifier } = useUser();
  const [isReady, setIsReady] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  const applySession = useCallback(
    (s: Session) => {
      setRole(s.role);
      setUserId(s.userId);
      setUserName(s.userName);
      setIdentifier(s.identifier ?? '');
      setIsAuthenticated(true);
    },
    [setRole, setUserId, setUserName, setIdentifier]
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw && !cancelled) {
          const s = JSON.parse(raw) as Session;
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
    async (identifier: string, password: string, role: UserRole) => {
      const check = matchesDemoAccount(identifier, password, role);
      if (!check.ok) {
        return { ok: false as const, error: check.error || 'Login failed' };
      }
      const acc = DEMO_ACCOUNTS[role];
      const session: Session = {
        role,
        userId: acc.userId,
        userName: acc.userName,
        identifier: identifier.trim(),
      };
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(session));
      applySession(session);
      if (role === 'receptionist') {
        router.replace('/receptionist');
      } else {
        router.replace('/(tabs)');
      }
      return { ok: true as const };
    },
    [applySession]
  );

  const logout = useCallback(async () => {
    await AsyncStorage.removeItem(STORAGE_KEY);
    setIsAuthenticated(false);
    setRole('doctor');
    setUserId('d1');
    setUserName('Dr. Ahmed Hassan');
    setIdentifier('');
    router.replace('/login');
  }, [setRole, setUserId, setUserName, setIdentifier]);

  return {
    isReady,
    isAuthenticated,
    login,
    logout,
  };
});
