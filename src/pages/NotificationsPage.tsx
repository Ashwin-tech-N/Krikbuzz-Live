import { useCallback, useEffect, useState } from 'react';
import { Bell, BellOff, Loader2, Send } from 'lucide-react';
import { extractApiErrorMessage } from '../services/apiClient';
import {
  notificationService,
  urlBase64ToUint8Array,
  type NotificationStatus,
} from '../services/notificationService';
import { cn } from '../utils/formatters';
import { ErrorState, SkeletonBlock } from '../components/common/StateFeedback';

export function NotificationsPage() {
  const browserSupported = notificationService.isBrowserSupported();
  const [permission, setPermission] = useState<NotificationPermission>(() =>
    browserSupported ? Notification.permission : 'denied',
  );
  const [status, setStatus] = useState<NotificationStatus | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isError, setIsError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'error'; text: string } | null>(
    null,
  );

  const loadStatus = useCallback(async () => {
    setIsLoading(true);
    setIsError(false);
    try {
      const data = await notificationService.getStatus();
      setStatus(data);
    } catch {
      setIsError(true);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const handleEnable = async () => {
    if (!browserSupported) {
      setFeedback({
        type: 'error',
        text: 'Push notifications are not supported in this browser.',
      });
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      // Request permission ONLY on explicit user click
      const nextPermission = await Notification.requestPermission();
      setPermission(nextPermission);
      if (nextPermission !== 'granted') {
        setFeedback({
          type: 'error',
          text: 'Browser notification permission was denied. Enable it in browser site settings.',
        });
        return;
      }

      const registration = await navigator.serviceWorker.ready;
      const vapidKey = await notificationService.getVapidPublicKey();
      let pushSub = await registration.pushManager.getSubscription();
      if (!pushSub) {
        pushSub = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidKey),
        });
      }

      await notificationService.subscribe(pushSub, ['demo']);
      await loadStatus();
      setFeedback({
        type: 'ok',
        text: 'Wicket push notifications enabled for your browser.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: extractApiErrorMessage(err, 'Unable to enable push notifications.'),
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDisable = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      let endpoint: string | undefined;
      if (browserSupported) {
        const registration = await navigator.serviceWorker.ready;
        const pushSub = await registration.pushManager.getSubscription();
        if (pushSub) {
          endpoint = pushSub.endpoint;
          await pushSub.unsubscribe();
        }
      }
      await notificationService.unsubscribe(endpoint);
      await loadStatus();
      setFeedback({
        type: 'ok',
        text: 'Wicket push notifications disabled.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: extractApiErrorMessage(err, 'Unable to disable push notifications.'),
      });
    } finally {
      setBusy(false);
    }
  };

  const handleToggleMatch = async (matchId: string, nextEnabled: boolean) => {
    setFeedback(null);
    try {
      await notificationService.updateMatchPreference(matchId, nextEnabled);
      setStatus((prev) =>
        prev
          ? {
              ...prev,
              preferences: prev.preferences.map((p) =>
                p.match_id === matchId ? { ...p, enabled: nextEnabled } : p,
              ),
            }
          : prev,
      );
    } catch (err) {
      setFeedback({
        type: 'error',
        text: extractApiErrorMessage(err, 'Unable to update match preference.'),
      });
    }
  };

  const handleSendTest = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await notificationService.sendTest();
      setFeedback({
        type: 'ok',
        text: `Test notification dispatched to ${res.sent} subscription(s).`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: extractApiErrorMessage(err, 'Unable to send test notification.'),
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="w-full bg-kb-bg">
      <div className="w-full bg-kb-secondary border-b border-kb-border">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-7 space-y-2">
          <p className="kb-kicker text-kb-accent-text">Web Push · VAPID alerts</p>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-kb-text">
            Wicket notifications
          </h1>
          <p className="text-xs text-kb-muted max-w-xl">
            Receive instant browser push alerts whenever a wicket falls in your selected matches.
          </p>
        </div>
      </div>

      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-10 space-y-8">
        {isLoading ? (
          <SkeletonBlock className="h-64 w-full" />
        ) : isError ? (
          <ErrorState onRetry={() => void loadStatus()} />
        ) : (
          <>
            <section
              aria-label="Notification controls"
              className="border border-kb-border bg-kb-surface p-6 space-y-6"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pb-5 border-b border-kb-border-subtle">
                <div>
                  <p className="kb-kicker">Browser support</p>
                  <p className="text-sm font-semibold text-kb-text mt-1">
                    {browserSupported ? 'Supported' : 'Unsupported in this browser'}
                  </p>
                </div>
                <div>
                  <p className="kb-kicker">Permission status</p>
                  <p className="font-mono text-sm font-semibold uppercase text-kb-text mt-1">
                    {permission}
                  </p>
                </div>
                <div>
                  <p className="kb-kicker">Subscription status</p>
                  <p
                    className={cn(
                      'font-mono text-sm font-semibold uppercase mt-1',
                      status?.enabled ? 'text-kb-success-text' : 'text-kb-muted',
                    )}
                  >
                    {status?.enabled
                      ? `Active (${status.subscription_count})`
                      : 'Not subscribed'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={busy || !browserSupported}
                  onClick={() => void handleEnable()}
                  className="min-h-[42px] inline-flex items-center gap-2 px-5 rounded-sm bg-kb-accent text-xs font-semibold uppercase tracking-[0.06em] text-white hover:bg-kb-accent-hover disabled:opacity-50"
                >
                  {busy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Bell className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  Enable notifications
                </button>

                <button
                  type="button"
                  disabled={busy || !status?.enabled}
                  onClick={() => void handleDisable()}
                  className="min-h-[42px] inline-flex items-center gap-2 px-5 rounded-sm border border-kb-border bg-kb-bg text-xs font-semibold uppercase tracking-[0.06em] text-kb-text hover:bg-kb-elevated disabled:opacity-50"
                >
                  <BellOff className="w-3.5 h-3.5" aria-hidden="true" />
                  Disable notifications
                </button>

                <button
                  type="button"
                  disabled={busy || !status?.enabled}
                  onClick={() => void handleSendTest()}
                  className="min-h-[42px] inline-flex items-center gap-2 px-5 rounded-sm border border-kb-border bg-kb-bg text-xs font-semibold uppercase tracking-[0.06em] text-kb-accent-text hover:bg-kb-elevated disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                  Send test notification
                </button>
              </div>

              {feedback ? (
                <p
                  role={feedback.type === 'error' ? 'alert' : 'status'}
                  className={cn(
                    'text-xs font-medium border-t border-kb-border pt-3',
                    feedback.type === 'error' ? 'text-kb-live' : 'text-kb-success-text',
                  )}
                >
                  {feedback.text}
                </p>
              ) : null}
            </section>

            <section aria-label="Match notification preferences" className="space-y-4">
              <div className="border-b border-kb-border pb-3">
                <h2 className="text-xl font-bold text-kb-text">
                  Match Notification Preferences
                </h2>
              </div>

              <div className="divide-y divide-kb-border-subtle border-y border-kb-border bg-kb-surface">
                {status?.preferences.map((pref) => (
                  <div
                    key={pref.match_id}
                    className="px-5 py-4 flex items-center justify-between gap-4"
                  >
                    <div>
                      <p className="text-sm font-semibold text-kb-text">{pref.match_name}</p>
                      <p className="font-mono text-[11px] text-kb-muted">
                        Match ID: {pref.match_id}
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={pref.enabled}
                      onClick={() => void handleToggleMatch(pref.match_id, !pref.enabled)}
                      className={cn(
                        'min-h-[34px] px-4 rounded-sm font-mono text-[11px] uppercase tracking-[0.06em] border transition-colors',
                        pref.enabled
                          ? 'border-kb-accent bg-kb-accent/15 text-kb-accent-text font-semibold'
                          : 'border-kb-border bg-kb-bg text-kb-muted',
                      )}
                    >
                      {pref.enabled ? 'Enabled' : 'Disabled'}
                    </button>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
