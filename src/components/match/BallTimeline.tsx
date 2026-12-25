import { useMemo, useState } from 'react';
import type { CommentaryBall } from '../../types';
import { cn, getBallOutcomeStyle } from '../../utils/formatters';
import { EmptyState } from '../common/StateFeedback';

interface BallTimelineProps {
  commentary: CommentaryBall[];
}

interface OverGroup {
  overNumber: string;
  balls: CommentaryBall[];
  totalRuns: number;
  wickets: number;
}

export function BallTimeline({ commentary }: BallTimelineProps) {
  const [filter, setFilter] = useState<'all' | 'highlights'>('all');

  const filtered = useMemo(() => {
    if (filter === 'all') return commentary;
    return commentary.filter(
      (ball) =>
        ball.isKeyMoment ||
        ball.outcome === '4' ||
        ball.outcome === '6' ||
        ball.outcome === 'W',
    );
  }, [commentary, filter]);

  const overGroups = useMemo<OverGroup[]>(() => {
    const map = new Map<string, CommentaryBall[]>();
    for (const ball of filtered) {
      const overNum = ball.over.split('.')[0] ?? ball.over;
      const existing = map.get(overNum) ?? [];
      existing.push(ball);
      map.set(overNum, existing);
    }
    return Array.from(map.entries()).map(([overNumber, balls]) => ({
      overNumber,
      balls,
      totalRuns: balls.reduce((sum, b) => sum + b.runs, 0),
      wickets: balls.filter((b) => b.outcome === 'W').length,
    }));
  }, [filtered]);

  return (
    <section aria-label="Ball-by-ball commentary" className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-kb-border pb-3">
        <div>
          <h2 className="text-xl font-bold text-kb-text tracking-tight">Commentary</h2>
          <p className="text-xs text-kb-muted mt-0.5">
            Simulated delivery feed · Grouped by over
          </p>
        </div>

        <div role="tablist" aria-label="Commentary filter" className="inline-flex items-center gap-4">
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'all'}
            onClick={() => setFilter('all')}
            className={cn(
              'font-mono text-[11px] uppercase tracking-[0.08em] py-1 border-b-2 transition-colors whitespace-nowrap shrink-0',
              filter === 'all'
                ? 'text-kb-text border-kb-accent font-semibold'
                : 'text-kb-muted border-transparent hover:text-kb-text',
            )}
          >
            All balls
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'highlights'}
            onClick={() => setFilter('highlights')}
            className={cn(
              'font-mono text-[11px] uppercase tracking-[0.08em] py-1 border-b-2 transition-colors whitespace-nowrap shrink-0',
              filter === 'highlights'
                ? 'text-kb-text border-kb-accent font-semibold'
                : 'text-kb-muted border-transparent hover:text-kb-text',
            )}
          >
            Key events
          </button>
        </div>
      </div>

      {overGroups.length === 0 ? (
        <EmptyState
          title="No key events in this segment"
          description="Return to all deliveries to follow every ball in this demonstration sequence."
          action={
            <button
              type="button"
              onClick={() => setFilter('all')}
              className="px-4 py-2 text-xs font-semibold rounded-sm bg-kb-accent text-white hover:bg-kb-accent-hover"
            >
              Show all balls
            </button>
          }
        />
      ) : (
        <div className="space-y-8">
          {overGroups.map((group) => (
            <div key={group.overNumber} className="space-y-0">
              <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 bg-kb-elevated/70 border-y border-kb-border">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-kb-text">
                  Over {group.overNumber}
                </span>
                <div className="flex items-center gap-3 font-mono text-[11px] text-kb-muted tabular-score">
                  <span>{group.totalRuns} runs</span>
                  {group.wickets > 0 ? (
                    <span className="text-kb-live font-semibold">{group.wickets} wkt</span>
                  ) : null}
                  <span aria-hidden="true">|</span>
                  <div className="flex items-center gap-1">
                    {group.balls.map((b) => (
                      <span key={b.id} className="text-[11px] font-semibold text-kb-text">
                        {b.outcome}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="divide-y divide-kb-border-subtle">
                {group.balls.map((ball) => (
                  <article
                    key={ball.id}
                    className="py-4 px-1 sm:px-3 flex gap-3.5 sm:gap-5 items-start hover:bg-kb-elevated/45 transition-colors"
                  >
                    <div className="flex items-center gap-2.5 sm:gap-3 shrink-0 w-[76px] sm:w-[84px]">
                      <span className="font-mono text-xs text-kb-muted tabular-score w-9 text-right">
                        {ball.over}
                      </span>
                      <span
                        className={cn(
                          'w-7 h-7 rounded-sm border flex items-center justify-center font-mono text-xs font-bold tabular-score shrink-0',
                          getBallOutcomeStyle(ball.outcome),
                        )}
                      >
                        {ball.outcome}
                      </span>
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-kb-text">
                          {ball.bowler}{' '}
                          <span className="font-normal text-kb-muted">to</span>{' '}
                          {ball.batter}
                        </span>
                        <span className="font-mono text-[11px] text-kb-muted tabular-score">
                          {ball.speedKmh ? `${ball.speedKmh} km/h · ` : ''}
                          {ball.timestamp}
                        </span>
                      </div>
                      <p className="text-[14px] text-kb-body leading-relaxed max-w-[72ch]">
                        {ball.description}
                      </p>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
