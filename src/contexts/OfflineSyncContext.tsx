import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { apiClient, getStoredToken } from '../services/apiClient';
import { matchService } from '../services/matchService';
import {
  applyWebSocketBall,
  getCachedBalls,
  getCachedMatch,
  getLastSyncTimestamp,
  saveBalls,
  saveMatchState,
  type CachedBallRecord,
  type CachedMatchRecord,
} from '../services/offlineDb';
import { matchWsClient } from '../services/wsClient';

interface OfflineSyncContextValue {
  isOnline: boolean;
  isSyncing: boolean;
  lastSyncedAt: string | null;
  syncError: string | null;
  cachedMatch: CachedMatchRecord | null;
  cachedBalls: CachedBallRecord[];
  syncNow: (matchId?: string) => Promise<boolean>;
}

const OfflineSyncContext = createContext<OfflineSyncContextValue | null>(null);

export function OfflineSyncProvider({ children }: { children: ReactNode }) {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [cachedMatch, setCachedMatch] = useState<CachedMatchRecord | null>(null);
  const [cachedBalls, setCachedBalls] = useState<CachedBallRecord[]>([]);

  const hydrateFromIndexedDb = useCallback(async (matchId = 'demo') => {
    try {
      const [match, balls, ts] = await Promise.all([
        getCachedMatch(matchId),
        getCachedBalls(matchId),
        getLastSyncTimestamp(),
      ]);
      if (match) setCachedMatch(match);
      if (balls.length > 0) setCachedBalls(balls);
      if (ts) setLastSyncedAt(ts);
    } catch {
      // IndexedDB unavailable
    }
  }, []);

  const syncNow = useCallback(
    async (matchId = 'demo'): Promise<boolean> => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setIsOnline(false);
        setSyncError('Device is offline. Showing last saved match data.');
        return false;
      }

      setIsSyncing(true);
      setSyncError(null);

      try {
        // Verify actual backend reachability (browser online != backend available)
        await apiClient.get('/health', {
          baseURL: (import.meta.env.VITE_API_BASE_URL?.trim() || 'http://localhost:8001/api').replace(
            /\/api\/?$/,
            '',
          ),
          timeout: 4000,
        });

        const token = getStoredToken();
        if (!token) {
          setIsOnline(true);
          return true;
        }

        const matches = await matchService.getLiveMatches();
        const nowIso = new Date().toISOString();
        for (const m of matches) {
          await saveMatchState(m, nowIso);
        }

        const existingMatch = await getCachedMatch(matchId);
        const sinceSeq = existingMatch?.lastSeq ?? 0;
        const balls = await matchService.getMatchBallsSince(matchId, sinceSeq);
        if (balls.length > 0) {
          await saveBalls(matchId, balls, nowIso);
        }

        await hydrateFromIndexedDb(matchId);
        setLastSyncedAt(nowIso);
        setIsOnline(true);
        return true;
      } catch {
        setIsOnline(false);
        setSyncError('Backend unreachable. Displaying cached offline scorecard.');
        await hydrateFromIndexedDb(matchId);
        return false;
      } finally {
        setIsSyncing(false);
      }
    },
    [hydrateFromIndexedDb],
  );

  // Hydrate cached data immediately on mount, then attempt sync
  useEffect(() => {
    void hydrateFromIndexedDb('demo').then(() => {
      void syncNow('demo');
    });
  }, [hydrateFromIndexedDb, syncNow]);

  // Listen to browser online/offline transitions
  useEffect(() => {
    const handleOffline = () => {
      setIsOnline(false);
      setSyncError('Connection lost. Viewing cached offline data.');
    };
    const handleOnline = () => {
      void syncNow('demo');
    };
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, [syncNow]);

  // Keep IndexedDB synchronized whenever live WebSocket ball events arrive
  useEffect(() => {
    const disconnect = matchWsClient.connect('demo', (event) => {
      if (event.type === 'ball') {
        void applyWebSocketBall(event).then(() => hydrateFromIndexedDb('demo'));
      }
    });
    return disconnect;
  }, [hydrateFromIndexedDb]);

  const value = useMemo(
    () => ({
      isOnline,
      isSyncing,
      lastSyncedAt,
      syncError,
      cachedMatch,
      cachedBalls,
      syncNow,
    }),
    [isOnline, isSyncing, lastSyncedAt, syncError, cachedMatch, cachedBalls, syncNow],
  );

  return (
    <OfflineSyncContext.Provider value={value}>
      {children}
    </OfflineSyncContext.Provider>
  );
}

export function useOfflineSync(): OfflineSyncContextValue {
  const ctx = useContext(OfflineSyncContext);
  if (!ctx) {
    throw new Error('useOfflineSync must be used inside OfflineSyncProvider');
  }
  return ctx;
}
