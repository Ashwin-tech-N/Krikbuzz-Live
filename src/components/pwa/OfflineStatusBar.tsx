import { RefreshCw, Wifi, WifiOff } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { useOfflineSync } from '../../contexts/OfflineSyncContext';
import { cn } from '../../utils/formatters';

export function OfflineStatusBar() {
  const { isOnline, isSyncing, lastSyncedAt, syncError, syncNow } = useOfflineSync();
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  const formattedSync = lastSyncedAt
    ? new Date(lastSyncedAt).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : 'Not synced yet';

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'w-full border-b text-[11px] font-mono transition-colors',
        isOnline
          ? 'bg-kb-secondary/80 border-kb-border text-kb-muted'
          : 'bg-kb-live/10 border-kb-live/40 text-kb-text',
      )}
    >
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-1.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <span
            className={cn(
              'inline-flex items-center gap-1.5 font-semibold uppercase tracking-[0.08em]',
              isOnline ? 'text-kb-success-text' : 'text-kb-live',
            )}
          >
            {isOnline ? (
              <Wifi className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            {isOnline ? 'Online' : 'Offline · Cached Data'}
          </span>

          <span className="text-kb-border" aria-hidden="true">|</span>
          <span>Last synced: {formattedSync}</span>

          {!isOnline && syncError ? (
            <>
              <span className="hidden sm:inline text-kb-border" aria-hidden="true">|</span>
              <span className="hidden sm:inline text-kb-muted">{syncError}</span>
            </>
          ) : null}
        </div>

        <div className="flex items-center gap-3">
          <Link
            to="/offline"
            className="uppercase tracking-[0.06em] text-kb-accent-text hover:text-kb-accent underline-offset-2 hover:underline"
          >
            Cached scorecard
          </Link>

          <button
            type="button"
            disabled={isSyncing}
            onClick={() => void syncNow('demo')}
            className="inline-flex items-center gap-1 uppercase tracking-[0.06em] text-kb-text hover:text-kb-accent disabled:opacity-50"
          >
            <RefreshCw
              className={cn('w-3 h-3', isSyncing && 'animate-spin')}
              aria-hidden="true"
            />
            {isSyncing ? 'Syncing...' : 'Retry sync'}
          </button>

          {needRefresh ? (
            <button
              type="button"
              onClick={() => {
                setNeedRefresh(false);
                void updateServiceWorker(true);
              }}
              className="px-2 py-0.5 rounded-sm bg-kb-accent text-white uppercase tracking-[0.06em]"
            >
              Update app
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
