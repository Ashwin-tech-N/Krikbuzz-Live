import { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2, Lock, Play } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { extractApiErrorMessage } from '../services/apiClient';
import {
  matchService,
  type BackendMatchItem,
  type BackendPredictionItem,
} from '../services/matchService';
import { matchWsClient } from '../services/wsClient';
import type { PredictionBucket } from '../types';
import { cn } from '../utils/formatters';
import { LiveStatusIndicator } from '../components/common/LiveStatusIndicator';
import { EmptyState, ErrorState, SkeletonBlock } from '../components/common/StateFeedback';
import { BucketSelector } from '../components/predictions/BucketSelector';

const MATCH_ID = 'demo';

export function PredictionsPage() {
  const { user } = useAuth();
  const [liveMatch, setLiveMatch] = useState<BackendMatchItem | null>(null);
  const [predictions, setPredictions] = useState<BackendPredictionItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isError, setIsError] = useState(false);
  const [selectedBucket, setSelectedBucket] = useState<PredictionBucket | null>('6-10');
  const [submitting, setSubmitting] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setIsError(false);
    try {
      const [matches, myPreds] = await Promise.all([
        matchService.getLiveMatches(),
        matchService.getMyPredictions(MATCH_ID),
      ]);
      setLiveMatch(matches.find((m) => m.id === MATCH_ID) ?? matches[0] ?? null);
      setPredictions(myPreds);
    } catch {
      setIsError(true);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    const disconnect = matchWsClient.connect(MATCH_ID, (event) => {
      if (
        event.type === 'ball' ||
        event.type === 'prediction_locked' ||
        event.type === 'prediction_evaluated'
      ) {
        void Promise.all([
          matchService.getLiveMatches(),
          matchService.getMyPredictions(MATCH_ID),
        ]).then(([matches, myPreds]) => {
          setLiveMatch(matches.find((m) => m.id === MATCH_ID) ?? matches[0] ?? null);
          setPredictions(myPreds);
        });
      }
    });
    return disconnect;
  }, []);

  const currentInnings = liveMatch?.current_innings ?? 1;
  const currentScore =
    liveMatch?.innings_scores.find((s) => s.innings === currentInnings) ??
    liveMatch?.innings_scores[0] ??
    null;

  // Next open over is (completed/current over + 1) so fans predict before it starts
  const currentOver = Math.floor((currentScore?.legal_balls ?? 0) / 6);
  const nextOpenOver = (currentScore?.legal_balls ?? 0) === 0 ? 0 : currentOver + 1;

  const alreadyPredictedThisOver = predictions.some(
    (p) => p.innings === currentInnings && p.over_number === nextOpenOver,
  );

  const totalPoints = useMemo(
    () => predictions.reduce((sum, item) => sum + (item.points ?? 0), 0),
    [predictions],
  );
  const settled = predictions.filter((item) => item.evaluated_at !== null);
  const wonCount = settled.filter((item) => item.points === 10).length;
  const accuracy = settled.length > 0 ? Math.round((wonCount / settled.length) * 100) : 0;

  const handleLockPrediction = async () => {
    if (!selectedBucket) {
      setFeedback({ type: 'error', text: 'Select a run bucket before locking your pick.' });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      const created = await matchService.submitPrediction(MATCH_ID, {
        innings: currentInnings,
        over: nextOpenOver,
        bucket: selectedBucket,
      });
      setPredictions((prev) => [created, ...prev]);
      setFeedback({
        type: 'ok',
        text: `Over ${nextOpenOver + 1} locked at ${selectedBucket} runs.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: extractApiErrorMessage(err, 'Unable to submit prediction.'),
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSimulateBall = async () => {
    setSimulating(true);
    try {
      await matchService.triggerSimulator(MATCH_ID, 1);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: extractApiErrorMessage(err, 'Unable to trigger simulator.'),
      });
    } finally {
      setSimulating(false);
    }
  };

  return (
    <div className="w-full bg-kb-bg">
      <div className="w-full bg-kb-secondary border-b border-kb-border">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-7 flex flex-col md:flex-row md:items-end justify-between gap-5">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-3">
              <LiveStatusIndicator label="LIVE FIXTURE" />
              <span className="text-kb-border" aria-hidden="true">|</span>
              <span className="kb-kicker text-kb-text">
                {liveMatch ? liveMatch.name : 'IND vs AUS · Live Match'}
              </span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-kb-text">
              Over predictions
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-8 tabular-score">
            <div>
              <p className="kb-kicker">Points</p>
              <p className="font-display text-2xl font-extrabold text-kb-text mt-0.5">{totalPoints}</p>
            </div>
            <div>
              <p className="kb-kicker">Accuracy</p>
              <p className="font-display text-2xl font-extrabold text-kb-success-text mt-0.5">{accuracy}%</p>
            </div>
            {user?.role === 'admin' ? (
              <button
                type="button"
                onClick={handleSimulateBall}
                disabled={simulating}
                className="min-h-[36px] inline-flex items-center gap-1.5 px-3.5 rounded-sm border border-kb-border bg-kb-surface text-[11px] font-mono uppercase tracking-[0.06em] text-kb-text hover:bg-kb-elevated disabled:opacity-50"
              >
                {simulating ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />}
                Simulate ball
              </button>
            ) : null}
            <Link
              to="/leaderboard"
              className="font-mono text-[11px] uppercase tracking-[0.08em] text-kb-accent-text hover:text-kb-accent whitespace-nowrap"
            >
              Leaderboard →
            </Link>
          </div>
        </div>
      </div>

      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-10 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        <div className="lg:col-span-8 space-y-12 min-w-0">
          <section aria-label={`Predict Over ${nextOpenOver + 1}`} className="space-y-5">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <div>
                <p className="kb-kicker">Upcoming over · Innings {currentInnings}</p>
                <h2 className="text-2xl font-bold text-kb-text mt-1 tabular-score">
                  Over {nextOpenOver + 1} · {liveMatch?.team_a ?? 'IND'} (
                  {currentScore ? `${currentScore.total_runs}/${currentScore.wickets}` : '0/0'})
                </h2>
              </div>
              <span
                className={cn(
                  'font-mono text-[11px] uppercase tracking-[0.08em] font-semibold',
                  alreadyPredictedThisOver ? 'text-kb-muted' : 'text-kb-success-text',
                )}
              >
                {alreadyPredictedThisOver ? 'Locked' : 'Open for picks'}
              </span>
            </div>

            <BucketSelector
              selected={selectedBucket}
              locked={alreadyPredictedThisOver}
              onSelect={(bucket) => {
                setSelectedBucket(bucket);
                setFeedback(null);
              }}
            />

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
              <p className="text-xs text-kb-muted">
                {selectedBucket ? (
                  <>
                    Selected <strong className="text-kb-text font-semibold">{selectedBucket} runs</strong> · Exact{' '}
                    <span className="font-mono text-kb-success-text tabular-score">+10 pts</span> · Adjacent{' '}
                    <span className="font-mono text-kb-accent-text tabular-score">+3 pts</span>
                  </>
                ) : (
                  'Choose a run bucket above to lock in your pick.'
                )}
              </p>

              <button
                type="button"
                disabled={alreadyPredictedThisOver || submitting || user?.role === 'admin'}
                onClick={handleLockPrediction}
                className="min-h-[42px] inline-flex items-center justify-center gap-2 px-6 rounded-sm bg-kb-accent text-xs font-semibold uppercase tracking-[0.06em] text-white hover:bg-kb-accent-hover disabled:opacity-50 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kb-accent"
              >
                {submitting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                {alreadyPredictedThisOver ? 'Prediction locked' : 'Lock prediction'}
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

          <section aria-label="Prediction history" className="space-y-4">
            <div className="border-b border-kb-border pb-3 flex items-baseline justify-between">
              <h2 className="text-xl font-bold text-kb-text">Prediction ledger</h2>
              <span className="kb-kicker">{predictions.length} entries</span>
            </div>

            {isLoading ? (
              <SkeletonBlock className="h-52 w-full" />
            ) : isError ? (
              <ErrorState onRetry={() => void loadData()} />
            ) : predictions.length === 0 ? (
              <EmptyState
                title="No predictions logged yet"
                description="Lock in your first pick above to begin tracking points and accuracy."
              />
            ) : (
              <div className="overflow-x-auto border-b border-kb-border bg-kb-surface">
                <table className="w-full min-w-[520px] text-left border-collapse">
                  <thead>
                    <tr className="border-b border-kb-border bg-kb-elevated/70 font-mono text-[10px] uppercase tracking-[0.08em] text-kb-muted">
                      <th scope="col" className="py-3 px-3">Over</th>
                      <th scope="col" className="py-3 px-3">Pick</th>
                      <th scope="col" className="py-3 px-3">Status</th>
                      <th scope="col" className="py-3 px-3 text-right">Points</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-kb-border-subtle text-sm tabular-score">
                    {predictions.map((item) => {
                      const isEvaluated = item.evaluated_at !== null;
                      const pts = item.points ?? 0;
                      return (
                        <tr key={item.id} className="hover:bg-kb-elevated/55 transition-colors">
                          <td className="py-3.5 px-3">
                            <p className="font-semibold text-kb-text">
                              Innings {item.innings} · Over {item.over_number + 1}
                            </p>
                          </td>
                          <td className="py-3.5 px-3 font-mono text-xs text-kb-text">
                            {item.bucket} runs
                          </td>
                          <td className="py-3.5 px-3 font-mono text-[11px] uppercase tracking-wider">
                            <span
                              className={cn(
                                isEvaluated && pts === 10 && 'text-kb-success-text font-semibold',
                                isEvaluated && pts === 3 && 'text-kb-accent-text font-semibold',
                                isEvaluated && pts === 0 && 'text-kb-live',
                                !isEvaluated && 'text-kb-muted',
                              )}
                            >
                              {!isEvaluated
                                ? 'Locked'
                                : pts === 10
                                  ? 'Exact'
                                  : pts === 3
                                    ? 'Adjacent'
                                    : 'Missed'}
                            </span>
                          </td>
                          <td
                            className={cn(
                              'py-3.5 px-3 text-right font-mono text-xs font-semibold',
                              pts > 0 ? 'text-kb-success-text' : 'text-kb-muted',
                            )}
                          >
                            {pts > 0 ? `+${pts}` : '0'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        <aside className="lg:col-span-4 lg:border-l lg:border-kb-border lg:pl-8 space-y-6">
          <div className="border-b border-kb-border pb-3">
            <h2 className="text-lg font-bold text-kb-text">Scoring model</h2>
          </div>

          <div className="divide-y divide-kb-border-subtle text-xs tabular-score">
            <div className="py-3 first:pt-0 flex items-center justify-between">
              <span className="font-semibold text-kb-text">Exact bucket</span>
              <span className="font-mono text-kb-success-text">10 pts</span>
            </div>
            <div className="py-3 flex items-center justify-between">
              <span className="font-semibold text-kb-text">Adjacent bucket</span>
              <span className="font-mono text-kb-accent-text">3 pts</span>
            </div>
            <div className="py-3 flex items-center justify-between">
              <span className="font-semibold text-kb-text">Non-adjacent</span>
              <span className="font-mono text-kb-muted">0 pts</span>
            </div>
          </div>

          <p className="text-xs text-kb-muted leading-relaxed">
            Picks close automatically on the backend as soon as the over begins. All extras (wides, no-balls, byes, and leg-byes) count toward the official over total.
          </p>

          <p className="text-xs text-kb-muted pt-4 border-t border-kb-border">
            {wonCount} exact of {settled.length} settled overs.
          </p>
        </aside>
      </div>
    </div>
  );
}
