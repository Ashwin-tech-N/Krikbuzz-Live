import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Loader2, Send, Trash2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { extractApiErrorMessage } from '../services/apiClient';
import { matchService, type BackendChatItem } from '../services/matchService';
import { matchWsClient } from '../services/wsClient';
import { cn } from '../utils/formatters';
import { LiveStatusIndicator } from '../components/common/LiveStatusIndicator';
import { EmptyState, ErrorState, SkeletonBlock } from '../components/common/StateFeedback';

const MATCH_ID = 'demo';

export function FanChatPage() {
  const { user } = useAuth();
  const [messages, setMessages] = useState<BackendChatItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isError, setIsError] = useState(false);
  const [sending, setSending] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  const loadHistory = useCallback(async () => {
    setIsLoading(true);
    setIsError(false);
    try {
      const res = await matchService.getMatchChat(MATCH_ID, 50);
      setMessages(res.messages);
    } catch {
      setIsError(true);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  useEffect(() => {
    const disconnect = matchWsClient.connect(MATCH_ID, (event) => {
      if (event.type === 'chat_message') {
        const incoming = event.message;
        setMessages((prev) => {
          if (prev.some((m) => m.id === incoming.id)) return prev;
          return [
            ...prev,
            {
              id: incoming.id,
              match_id: incoming.match_id,
              sender: incoming.sender,
              text: incoming.text,
              moderation_status: 'approved',
              created_at: incoming.created_at,
            },
          ];
        });
      } else if (event.type === 'chat_message_deleted') {
        setMessages((prev) => prev.filter((m) => m.id !== event.message_id));
      }
    });
    return disconnect;
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;

    setSending(true);
    setErrorBanner(null);
    try {
      const saved = await matchService.postMatchChat(MATCH_ID, text);
      setMessages((prev) => (prev.some((m) => m.id === saved.id) ? prev : [...prev, saved]));
      setDraft('');
    } catch (err) {
      setErrorBanner(
        extractApiErrorMessage(err, 'Unable to send message. Please try again.'),
      );
    } finally {
      setSending(false);
    }
  };

  const handleDelete = async (messageId: number) => {
    setDeletingId(messageId);
    setErrorBanner(null);
    try {
      await matchService.deleteMatchChat(MATCH_ID, messageId);
      setMessages((prev) => prev.filter((m) => m.id !== messageId));
    } catch (err) {
      setErrorBanner(
        extractApiErrorMessage(err, 'Unable to delete message. Please try again.'),
      );
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="w-full bg-kb-bg">
      <div className="w-full bg-kb-secondary border-b border-kb-border">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-3">
              <LiveStatusIndicator label="MATCH ROOM" />
              <span className="text-kb-border" aria-hidden="true">|</span>
              <span className="kb-kicker">Real-time moderated stream</span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-kb-text">
              Fan chat
            </h1>
          </div>
          <p className="text-xs text-kb-muted max-w-sm">
            Messages are persisted in PostgreSQL, rate-limited (5 per 10s), and broadcast over WebSockets.
          </p>
        </div>
      </div>

      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-6">
        <section aria-label="Fan chat thread" className="flex flex-col">
          <div className="flex-1 divide-y divide-kb-border-subtle min-h-[360px] max-h-[58dvh] overflow-y-auto pr-1">
            {isLoading ? (
              <div className="space-y-4">
                <SkeletonBlock className="h-14 w-full" />
                <SkeletonBlock className="h-14 w-full" />
                <SkeletonBlock className="h-14 w-full" />
              </div>
            ) : isError ? (
              <ErrorState onRetry={() => void loadHistory()} />
            ) : messages.length === 0 ? (
              <EmptyState
                title="No messages yet"
                description="Start the discussion below with your take on the current over."
              />
            ) : (
              messages.map((msg) => {
                const isSelf = user?.name === msg.sender;
                const canDelete = isSelf || user?.role === 'admin';
                return (
                  <article
                    key={msg.id}
                    className={cn(
                      'py-4 first:pt-1 space-y-1.5',
                      isSelf && 'bg-kb-accent/[0.06] px-3 -mx-3',
                    )}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-kb-text">{msg.sender}</span>
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-[11px] text-kb-muted tabular-score">
                          {new Date(msg.created_at).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        {canDelete ? (
                          <button
                            type="button"
                            disabled={deletingId === msg.id}
                            onClick={() => void handleDelete(msg.id)}
                            aria-label="Delete message"
                            title="Delete message"
                            className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-kb-muted hover:text-kb-live disabled:opacity-40 transition-colors"
                          >
                            {deletingId === msg.id ? (
                              <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                            ) : (
                              <Trash2 className="w-3 h-3" aria-hidden="true" />
                            )}
                            <span>Delete</span>
                          </button>
                        ) : null}
                      </div>
                    </div>
                    <p className="text-[14px] text-kb-body leading-relaxed max-w-[75ch] break-words">
                      {msg.text}
                    </p>
                  </article>
                );
              })
            )}
            <div ref={endRef} />
          </div>

          {errorBanner ? (
            <div
              role="alert"
              className="mt-4 border-y border-kb-live/45 bg-kb-live/10 px-3.5 py-2.5 text-xs font-medium text-kb-live"
            >
              {errorBanner}
            </div>
          ) : null}

          <form
            onSubmit={handleSubmit}
            className="mt-5 pt-4 border-t border-kb-border flex items-center gap-2.5"
          >
            <label htmlFor="fan-chat-input" className="sr-only">
              Write a message to the match room
            </label>
            <input
              id="fan-chat-input"
              type="text"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="Write a reaction to the latest delivery..."
              maxLength={500}
              className="flex-1 min-w-0 min-h-[44px] px-3.5 rounded-sm border border-kb-border bg-kb-surface text-sm text-kb-text placeholder:text-kb-muted focus:outline-none focus:border-kb-accent"
            />
            <button
              type="submit"
              disabled={!draft.trim() || sending}
              aria-label="Send message"
              className="min-h-[44px] px-5 rounded-sm bg-kb-accent text-white text-xs font-semibold uppercase tracking-[0.06em] inline-flex items-center gap-2 hover:bg-kb-accent-hover disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
            >
              {sending ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">Send</span>
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
