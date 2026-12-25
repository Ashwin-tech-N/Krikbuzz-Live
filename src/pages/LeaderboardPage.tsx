import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { matchService, type BackendLeaderboardRow } from '../services/matchService';
import { matchWsClient } from '../services/wsClient';
import { cn } from '../utils/formatters';
import { EmptyState, ErrorState, SkeletonBlock } from '../components/common/StateFeedback';

const MATCH_ID = 'demo';

export function LeaderboardPage() {
  const { user } = useAuth();
  const [entries, setEntries] = useState<BackendLeaderboardRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isError, setIsError] = useState(false);

  const loadLeaderboard = useCallback(async () => {
    setIsLoading(true);
    setIsError(false);
    try {
      const data = await matchService.getMatchLeaderboard(MATCH_ID);
      setEntries(data);
    } catch {
      setIsError(true);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLeaderboard();
  }, [loadLeaderboard]);

  useEffect(() => {
    const disconnect = matchWsClient.connect(MATCH_ID, (event) => {
      if (event.type === 'leaderboard_updated') {
        setEntries(event.leaderboard);
      }
    });
    return disconnect;
  }, []);

  const currentUserEntry = user
    ? entries.find((entry) => entry.user_name === user.name)
    : undefined;

  return (
    <div className="w-full bg-kb-bg">
      <div className="w-full bg-kb-secondary border-b border-kb-border">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-7 flex flex-col sm:flex-row sm:items-end justify-between gap-5">
          <div className="space-y-2">
            <p className="kb-kicker">Prediction standings · Live match rankings</p>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-kb-text">
              Leaderboard
            </h1>
          </div>
        </div>
      </div>

      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-10 space-y-10">
        {isLoading ? (
          <SkeletonBlock className="h-96 w-full" />
        ) : isError ? (
          <ErrorState onRetry={() => void loadLeaderboard()} />
        ) : entries.length === 0 ? (
          <EmptyState
            title="No standings yet"
            description="Submit predictions for upcoming overs to appear on the live match leaderboard."
          />
        ) : (
          <>
            <section
              aria-label="Top three standings"
              className="grid grid-cols-1 md:grid-cols-3 border-y border-kb-border divide-y md:divide-y-0 md:divide-x divide-kb-border bg-kb-surface"
            >
              {entries.slice(0, 3).map((entry) => {
                const accuracy =
                  entry.total_predictions > 0
                    ? (entry.correct_predictions / entry.total_predictions) * 100
                    : 0;
                return (
                  <div
                    key={`${entry.rank}-${entry.user_name}`}
                    className="py-6 px-5 md:px-7 flex flex-col justify-between gap-5"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <p className="kb-kicker">Rank #{entry.rank}</p>
                        <h2 className="text-xl font-bold text-kb-text mt-1 truncate">
                          {entry.user_name}
                        </h2>
                      </div>
                      <span
                        className={cn(
                          'font-display text-4xl font-extrabold leading-none tabular-score shrink-0',
                          entry.rank === 1 ? 'text-kb-accent' : 'text-kb-muted/70',
                        )}
                      >
                        {String(entry.rank).padStart(2, '0')}
                      </span>
                    </div>

                    <div className="flex items-baseline gap-8 pt-4 border-t border-kb-border-subtle tabular-score">
                      <div>
                        <p className="kb-kicker">Points</p>
                        <p className="font-display text-2xl font-bold text-kb-text mt-0.5">
                          {entry.total_points.toLocaleString()}
                        </p>
                      </div>
                      <div>
                        <p className="kb-kicker">Accuracy</p>
                        <p className="font-display text-2xl font-bold text-kb-success-text mt-0.5">
                          {accuracy.toFixed(1)}%
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </section>

            {currentUserEntry ? (
              <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 bg-kb-accent/[0.08] border border-kb-accent/40 tabular-score">
                <div className="flex items-baseline gap-4">
                  <span className="font-display text-2xl font-extrabold text-kb-accent-text">
                    {String(currentUserEntry.rank).padStart(2, '0')}
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-kb-text">
                      Your position · {currentUserEntry.user_name}
                    </p>
                    <p className="text-xs text-kb-muted">
                      {currentUserEntry.total_predictions} picks · {currentUserEntry.correct_predictions} exact
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-6 font-mono text-xs">
                  <span className="text-kb-text font-semibold">
                    {currentUserEntry.total_points.toLocaleString()} pts
                  </span>
                </div>
              </div>
            ) : null}

            <section aria-label="Full rankings table" className="overflow-x-auto border-b border-kb-border bg-kb-surface">
              <table className="w-full min-w-[540px] text-left border-collapse">
                <thead>
                  <tr className="border-b border-kb-border bg-kb-elevated/70 font-mono text-[10px] uppercase tracking-[0.08em] text-kb-muted">
                    <th scope="col" className="py-3.5 px-4 w-16">Rank</th>
                    <th scope="col" className="py-3.5 px-4">Predictor</th>
                    <th scope="col" className="py-3.5 px-4 text-right">Points</th>
                    <th scope="col" className="py-3.5 px-4 text-right">Exact</th>
                    <th scope="col" className="py-3.5 px-4 text-right">Picks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-kb-border-subtle text-sm tabular-score">
                  {entries.map((entry) => {
                    const isSelf = user?.name === entry.user_name;
                    return (
                      <tr
                        key={`${entry.rank}-${entry.user_name}`}
                        className={cn(
                          'transition-colors hover:bg-kb-elevated/55',
                          isSelf && 'bg-kb-accent/[0.06]',
                        )}
                      >
                        <td className="py-4 px-4 font-mono text-sm font-semibold text-kb-muted">
                          {String(entry.rank).padStart(2, '0')}
                        </td>
                        <td className="py-4 px-4">
                          <p className="font-semibold text-kb-text">{entry.user_name}</p>
                        </td>
                        <td className="py-4 px-4 text-right font-display text-base font-bold text-kb-text">
                          {entry.total_points.toLocaleString()}
                        </td>
                        <td className="py-4 px-4 text-right font-mono text-xs text-kb-success-text font-medium">
                          {entry.correct_predictions}
                        </td>
                        <td className="py-4 px-4 text-right font-mono text-xs text-kb-muted">
                          {entry.total_predictions}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
