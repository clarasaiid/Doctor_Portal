import { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { PubMedArticle } from '@/types/medical';

const STORAGE_KEY = '@diabetes_read_publications_v1';

export function useReadPublications() {
  const [readIds, setReadIds] = useState<Set<string>>(new Set());
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (!cancelled && raw) {
          setReadIds(new Set(JSON.parse(raw) as string[]));
        }
      } catch (e) {
        console.warn('Failed to load read publications', e);
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const isRead = useCallback((pmid: string) => readIds.has(pmid), [readIds]);

  const markRead = useCallback(async (pmid: string) => {
    setReadIds((prev) => {
      if (prev.has(pmid)) return prev;
      const next = new Set(prev);
      next.add(pmid);
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify([...next])).catch(() => null);
      return next;
    });
  }, []);

  const unreadCount = useCallback(
    (articles: PubMedArticle[]) => articles.filter((a) => !readIds.has(a.pmid)).length,
    [readIds]
  );

  return { isRead, markRead, unreadCount, ready };
}
