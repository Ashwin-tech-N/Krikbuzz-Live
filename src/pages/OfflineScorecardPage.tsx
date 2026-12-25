import { RefreshCw, WifiOff } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useOfflineSync } from '../contexts/OfflineSyncContext';
import { cn } from '../utils/formatters';
import { EmptyState } from '../components/common/StateFeedback';

export function OfflineScorecardPage() {
  const { isOnline, isSyncing, lastSyncedAt, cachedMatch, cachedBalls, syncNow } =
    useOfflineSync();

  const activeScore = cachedMatch
    ? cachedMatch.innings_scores.find((s) => s.innings === cachedMatch.current_innings) ??
      cachedMatch.innings_scores[0]
    : undefined;

  return (
    <div className="w-full bg-kb-bg">
      <div className="w-full bg-kb-secondary border-b border-kb-border">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-7 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-3">
              <span
                className={cn(
                  'inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.08em]',
                  isOnline ? 'text-kb-accent-text' : 'text-kb-live',
                )}
              >
                <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
                {isOnline ? 'IndexedDB Snapshot' : 'OFFLINE · CACHED DATA (NOT LIVE)'}
              </span>
              <span className="text-kb-border" aria-hidden="true">|</span>
              <span className="kb-kicker">
                Last synced:{' '}
                {lastSyncedAt
                  ? new Date(lastSyncedAt).toLocaleString()
                  : 'Never'}
              </span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-kb-text">
              Offline Scorecard
            </h1>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={isSyncing}
              onClick={() => void syncNow('demo')}
              className="min-h-[40px] inline-flex items-center gap-2 px-4 rounded-sm border border-kb-border bg-kb-surface text-xs font-semibold uppercase tracking-[0.06em] text-kb-text hover:bg-kb-elevated disabled:opacity-50"
            >
              <RefreshCw
                className={cn('w-3.5 h-3.5', isSyncing && 'animate-spin')}
                aria-hidden="true"
              />
              {isSyncing ? 'Syncing...' : 'Sync now'}
            </button>
            <Link
              to="/"
              className="font-mono text-[11px] uppercase tracking-[0.08em] text-kb-muted hover:text-kb-text"
            >
              Matches →
            </Link>
          </div>
        </div>
      </div>

      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-10 space-y-10">
        {!cachedMatch ? (
          <EmptyState
            title="No cached match available offline"
            description="Open and sync a match while online to store its scorecard and ball-by-ball history in IndexedDB."
          />
        ) : (
          <>
            <section
              aria-label="Cached scoreboard"
              className="border border-kb-border bg-kb-surface p-6 space-y-5"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <div>
                  <p className="kb-kicker">
                    {cachedMatch.team_a} vs {cachedMatch.team_b} · Innings{' '}
                    {cachedMatch.current_innings}
                  </p>
                  <h2 className="text-2xl font-bold text-kb-text mt-1">
                    {cachedMatch.name}
                  </h2>
                </div>
                <span className="font-mono text-xs uppercase tracking-[0.08em] px-2.5 py-1 border border-kb-border text-kb-muted">
                  {isOnline ? 'Synced Snapshot' : 'Cached Offline'}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 pt-4 border-t border-kb-border-subtle tabular-score">
                <div>
                  <p className="kb-kicker">Score</p>
                  <p className="font-display text-3xl font-extrabold text-kb-text mt-1">
                    {activeScore
                      ? `${activeScore.total_runs}/${activeScore.wickets}`
                      : '0/0'}
                  </p>
                </div>
                <div>
                  <p className="kb-kicker">Overs</p>
                  <p className="font-display text-3xl font-extrabold text-kb-text mt-1">
                    {activeScore?.overs ?? '0.0'}
                  </p>
                  <p className="font-mono text-[11px] text-kb-muted">
                    {activeScore?.legal_balls ?? 0} legal balls
                  </p>
                </div>
                <div>
                  <p className="kb-kicker">Run Rate</p>
                  <p className="font-display text-3xl font-extrabold text-kb-accent-text mt-1">
                    {activeScore ? activeScore.run_rate.toFixed(2) : '0.00'}
                  </p>
                </div>
                <div>
                  <p className="kb-kicker">Target / Req</p>
                  <p className="font-display text-xl font-bold text-kb-text mt-1">
                    {cachedMatch.target
                      ? `Tgt ${cachedMatch.target} · Need ${cachedMatch.runs_required ?? 0} (${cachedMatch.balls_remaining ?? 0}b)`
                      : '1st Innings'}
                  </p>
                </div>
              </div>
            </section>

            <section aria-label="Cached ball-by-ball history" className="space-y-4">
              <div className="border-b border-kb-border pb-3 flex items-baseline justify-between">
                <h2 className="text-xl font-bold text-kb-text">
                  Cached Ball-by-Ball History
                </h2>
                <span className="kb-kicker">{cachedBalls.length} deliveries</span>
              </div>

              {cachedBalls.length === 0 ? (
                <EmptyState
                  title="No deliveries cached yet"
                  description="Deliveries will appear here once synced from the match feed."
                />
              ) : (
                <div className="divide-y divide-kb-border-subtle border-y border-kb-border bg-kb-surface">
                  {[...cachedBalls].reverse().map((ball) => (
                    <article
                      key={`${ball.match_id}-${ball.seq}`}
                      className="px-4 py-3.5 flex items-start justify-between gap-4"
                    >
                      <div className="space-y-1 min-w-0">
                        <p className="font-mono text-xs text-kb-muted tabular-score">
                          Inn {ball.innings} · {ball.over_number}.{ball.ball_number} (seq #{ball.seq}) ·{' '}
                          <span className="text-kb-text font-semibold">
                            {ball.bowler} to {ball.batter}
                          </span>
                        </p>
                        <p className="text-sm text-kb-body">
                          {ball.ai_commentary || ball.commentary}
                        </p>
                      </div>
                      <span
                        className={cn(
                          'font-mono text-xs font-bold px-2 py-1 rounded-sm shrink-0 tabular-score',
                          ball.wicket
                            ? 'bg-kb-live/15 text-kb-live'
                            : ball.runs_batter >= 4
                              ? 'bg-kb-accent/15 text-kb-accent-text'
                              : 'bg-kb-elevated text-kb-text',
                        )}
                      >
                        {ball.wicket ? 'W' : `${ball.total_runs}r`}
                      </span>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}
