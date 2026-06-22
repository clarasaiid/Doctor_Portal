import createContextHook from '@nkzw/create-context-hook';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname } from 'expo-router';
import type { PatientMessage, PatientThreadSummary, StaffMessage, UserRole } from '@/types/medical';
import { apiFetch } from '@/services/api';
import { messagesSocket, type WsServerEvent } from '@/services/messages-ws';
import { fetchStaffPeer } from '@/constants/messaging';
import { useUser } from '@/contexts/user-context';

function sortByTime<T extends { createdAt?: string }>(items: T[]) {
  return [...items].sort((a, b) => {
    const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return ta - tb;
  });
}

export const [MessagesProvider, useMessages] = createContextHook(() => {
  const { userId, userName, role } = useUser();
  const pathname = usePathname();
  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;

  const [staffMessages, setStaffMessages] = useState<StaffMessage[]>([]);
  const [patientThreads, setPatientThreads] = useState<PatientThreadSummary[]>([]);
  const [patientMessages, setPatientMessages] = useState<PatientMessage[]>([]);
  const [activePatientId, setActivePatientId] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [loadingStaff, setLoadingStaff] = useState(false);
  const [peer, setPeer] = useState({ id: '', name: '' });

  useEffect(() => {
    if (!role) return;
    let cancelled = false;
    fetchStaffPeer(role as UserRole).then((p) => {
      if (!cancelled) setPeer(p);
    });
    return () => {
      cancelled = true;
    };
  }, [role]);

  const fetchStaffMessages = useCallback(async () => {
    if (!peer.id) {
      setStaffMessages([]);
      return [];
    }
    try {
      const data = await apiFetch<StaffMessage[]>(
        `/messages/staff/?user_id=${encodeURIComponent(userId)}&peer_id=${encodeURIComponent(peer.id)}`
      );
      setStaffMessages(sortByTime(data));
      return data;
    } catch {
      setStaffMessages([]);
      return [];
    }
  }, [userId, peer.id]);

  const loadStaffHistory = useCallback(async () => {
    setLoadingStaff(true);
    try {
      await fetchStaffMessages();
      await apiFetch(
        `/messages/staff/read?user_id=${encodeURIComponent(userId)}&peer_id=${encodeURIComponent(peer.id)}`,
        { method: 'PATCH' }
      );
      setUnreadStaff(0);
    } finally {
      setLoadingStaff(false);
    }
  }, [userId, peer.id, fetchStaffMessages]);

  const loadPatientThreads = useCallback(async () => {
    if (role !== 'doctor') return;
    try {
      const data = await apiFetch<PatientThreadSummary[]>(
        `/messages/patient/threads?doctor_id=${encodeURIComponent(userId)}`
      );
      setPatientThreads(data);
    } catch {
      setPatientThreads([]);
    }
  }, [role, userId]);

  const loadPatientMessages = useCallback(
    async (patientId: string) => {
      if (role !== 'doctor') return;
      try {
        const data = await apiFetch<PatientMessage[]>(
          `/messages/patient/?doctor_id=${encodeURIComponent(userId)}&patient_id=${encodeURIComponent(patientId)}`
        );
        setPatientMessages(sortByTime(data));
        await apiFetch(
          `/messages/patient/read?doctor_id=${encodeURIComponent(userId)}&patient_id=${encodeURIComponent(patientId)}`,
          { method: 'PATCH' }
        );
        setPatientThreads((prev) =>
          prev.map((t) => (t.patientId === patientId ? { ...t, unreadCount: 0 } : t))
        );
      } catch {
        setPatientMessages([]);
      }
    },
    [role, userId]
  );

  const refreshUnreadCounts = useCallback(async () => {
    try {
      const staff = await apiFetch<{ count: number }>(
        `/messages/staff/unread-count?user_id=${encodeURIComponent(userId)}`
      );
      setUnreadStaff(staff.count);
      if (role === 'doctor') {
        const pat = await apiFetch<{ count: number }>(
          `/messages/patient/unread-count?doctor_id=${encodeURIComponent(userId)}`
        );
        setUnreadPatient(pat.count);
      }
    } catch {
      setUnreadStaff(0);
      setUnreadPatient(0);
    }
  }, [userId, role]);

  const [unreadStaff, setUnreadStaff] = useState(0);
  const [unreadPatient, setUnreadPatient] = useState(0);
  const activePatientIdRef = useRef<string | null>(null);
  activePatientIdRef.current = activePatientId;

  const markStaffConversationRead = useCallback(async () => {
    if (!messagesSocket.send({ type: 'mark_staff_read', peerId: peer.id })) {
      await apiFetch(
        `/messages/staff/read?user_id=${encodeURIComponent(userId)}&peer_id=${encodeURIComponent(peer.id)}`,
        { method: 'PATCH' }
      ).catch(() => null);
    }
    setUnreadStaff(0);
  }, [peer.id, userId]);

  useEffect(() => {
    if (!userId) return;
    messagesSocket.connect(userId);
    const unsub = messagesSocket.subscribe((event: WsServerEvent) => {
      if (event.type === 'connected') {
        setConnected(true);
        return;
      }
      if (event.type === 'staff_message') {
        const msg = event.message as StaffMessage;
        setStaffMessages((prev) => {
          if (prev.some((m) => m.id === msg.id)) return prev;
          return sortByTime([...prev, msg]);
        });
        if (msg.recipientId === userId && !pathnameRef.current.includes('/messages')) {
          setUnreadStaff((c) => c + 1);
        }
        return;
      }
      if (event.type === 'staff_read') {
        if (event.userId === userId) {
          setStaffMessages((prev) =>
            prev.map((m) =>
              m.senderId === event.peerId && m.recipientId === userId ? { ...m, read: true } : m
            )
          );
          setUnreadStaff(0);
        }
        return;
      }
      if (event.type === 'patient_message') {
        const msg = event.message as PatientMessage;
        if (msg.doctorId !== userId) return;
        setPatientMessages((prev) => {
          if (msg.patientId !== activePatientIdRef.current) return prev;
          if (prev.some((m) => m.id === msg.id)) return prev;
          return sortByTime([...prev, msg]);
        });
        setPatientThreads((prev) => {
          const existing = prev.find((t) => t.patientId === msg.patientId);
          const onThread = msg.patientId === activePatientIdRef.current;
          if (existing) {
            return prev.map((t) =>
              t.patientId === msg.patientId
                ? {
                    ...t,
                    lastMessage: msg.body,
                    lastAt: msg.createdAt,
                    unreadCount: onThread ? 0 : t.unreadCount + (msg.senderRole === 'patient' ? 1 : 0),
                  }
                : t
            );
          }
          return [
            {
              patientId: msg.patientId,
              patientName: msg.patientName,
              lastMessage: msg.body,
              lastAt: msg.createdAt,
              unreadCount: msg.senderRole === 'patient' ? 1 : 0,
            },
            ...prev,
          ];
        });
        if (msg.senderRole === 'patient' && msg.patientId !== activePatientIdRef.current) {
          setUnreadPatient((c) => c + 1);
        }
      }
      if (event.type === 'patient_read') {
        setPatientThreads((prev) =>
          prev.map((t) => (t.patientId === event.patientId ? { ...t, unreadCount: 0 } : t))
        );
      }
    });
    return () => {
      unsub();
      messagesSocket.disconnect();
      setConnected(false);
    };
  }, [userId]);

  useEffect(() => {
    loadStaffHistory();
    loadPatientThreads();
    refreshUnreadCounts();
    if (pathname.includes('/messages')) {
      markStaffConversationRead();
    }
  }, [pathname, loadStaffHistory, loadPatientThreads, refreshUnreadCounts, markStaffConversationRead]);

  useEffect(() => {
    if (activePatientId) loadPatientMessages(activePatientId);
  }, [activePatientId, loadPatientMessages]);

  // Poll for new staff messages when WebSocket is down
  useEffect(() => {
    if (connected || !pathname.includes('/messages')) return;
    const timer = setInterval(() => {
      fetchStaffMessages();
    }, 4000);
    return () => clearInterval(timer);
  }, [connected, pathname, fetchStaffMessages]);

  const sendStaffMessage = useCallback(
    async (body: string) => {
      const text = body.trim();
      if (!text) return;
      try {
        const saved = await apiFetch<StaffMessage>('/messages/staff/', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            senderId: userId,
            senderName: userName,
            recipientId: peer.id,
            recipientName: peer.name,
            body: text,
          }),
        });
        setStaffMessages((prev) => {
          if (prev.some((m) => m.id === saved.id)) return prev;
          return sortByTime([...prev, saved]);
        });
      } catch (e) {
        console.error('Failed to send staff message:', e);
      }
    },
    [userId, userName, peer.id, peer.name]
  );

  const sendPatientMessage = useCallback(
    async (patientId: string, patientName: string, body: string) => {
      const text = body.trim();
      if (!text || role !== 'doctor') return;
      try {
        const saved = await apiFetch<PatientMessage>('/messages/patient/', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            patientId,
            patientName,
            doctorId: userId,
            senderRole: 'doctor',
            body: text,
          }),
        });
        setPatientMessages((prev) => {
          if (prev.some((m) => m.id === saved.id)) return prev;
          return sortByTime([...prev, saved]);
        });
        setPatientThreads((prev) => {
          const existing = prev.find((t) => t.patientId === patientId);
          if (existing) {
            return prev.map((t) =>
              t.patientId === patientId
                ? { ...t, lastMessage: saved.body, lastAt: saved.createdAt }
                : t
            );
          }
          return [
            {
              patientId,
              patientName,
              lastMessage: saved.body,
              lastAt: saved.createdAt,
              unreadCount: 0,
            },
            ...prev,
          ];
        });
      } catch (e) {
        console.error('Failed to send patient message:', e);
      }
    },
    [role, userId]
  );

  const openPatientThread = useCallback((patientId: string) => {
    setActivePatientId(patientId);
  }, []);

  return {
    role,
    userId,
    userName,
    peer,
    connected,
    staffMessages,
    patientThreads,
    patientMessages,
    activePatientId,
    openPatientThread,
    sendStaffMessage,
    sendPatientMessage,
    markStaffConversationRead,
    loadStaffHistory,
    loadingStaff,
    unreadStaff,
    unreadPatient,
    refreshUnreadCounts,
  };
});
