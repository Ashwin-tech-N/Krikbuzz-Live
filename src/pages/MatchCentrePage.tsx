import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ChevronDown, ChevronLeft, ChevronUp } from 'lucide-react';
import { useMatchDetail, useMatches } from '../hooks/useMatches';
import {
  cn,
  formatOvers,
  formatRunRate,
  formatScore,
  getBallOutcomeStyle,
} from '../utils/formatters';
import { LiveStatusIndicator } from '../components/common/LiveStatusIndicator';
import { ErrorState, LoadingPageSkeleton } from '../components/common/StateFeedback';
import { TeamCrest } from '../components/common/TeamCrest';
import { AiCommentaryPanel } from '../components/match/AiCommentaryPanel';
import { BallTimeline } from '../components/match/BallTimeline';
import { RunWormChart } from '../components/match/RunWormChart';
import { ScorecardTables } from '../components/match/ScorecardTables';

type MatchTab = 'commentary' | 'scorecard' | 'stats' | 'info';

export function MatchCentrePage() {
  const { matchId = 'ind-aus-3rd-t20' } = useParams();
  const { data: match, isLoading, isError, refetch } = useMatchDetail(matchId);
  const { data: allMatches } = useMatches();
  const [activeTab, setActiveTab] = useState<MatchTab>('commentary');
  const [pitchExpanded, setPitchExpanded] = useState(true);

  if (isLoading) return <LoadingPageSkeleton />;
  if (isError || !match) {
    return (
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-14">
        <ErrorState
          title="Match centre unavailable"
          description="Unable to load this fixture’s telemetry. Retry or return to live scores."
          onRetry={() => refetch()}
        />
      </div>
    );
  }

  const liveOptions = allMatches?.filter((m) => m.status === 'live') ?? [];
  const isHomeBatting = match.id === 'indw-ausw-2nd-t20';
  const battingTeam = isHomeBatting ? match.home : match.away;
  const bowlingTeam = isHomeBatting ? match.away : match.home;
  const activeBatters = match.battingCard.filter((b) => b.isNotOut).slice(0, 2);
  const currentBowler = match.bowlingCard.find((b) => b.isCurrent) ?? match.bowlingCard[0];

  return (
    <div className="w-full bg-kb-bg">
      {/* Full-Bleed Broadcast Scoreboard Band */}
      <section aria-label="Broadcast scoreboard" className="w-full bg-kb-secondary border-b border-kb-border">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pt-5 pb-6 sm:py-7 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.08em] text-kb-muted hover:text-kb-text transition-colors"
            >
              <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
              All matches
            </Link>

            {liveOptions.length > 1 ? (
              <div className="flex items-center gap-4 overflow-x-auto max-w-full">
                {liveOptions.map((option) => (
                  <Link
                    key={option.id}
                    to={`/match/${option.id}`}
                    className={cn(
                      'font-mono text-[11px] uppercase tracking-[0.08em] pb-1 border-b-2 whitespace-nowrap shrink-0 transition-colors',
                      option.id === match.id
                        ? 'text-kb-text border-kb-accent font-semibold'
                        : 'text-kb-muted border-transparent hover:text-kb-text',
                    )}
                  >
                    {option.home.shortName} v {option.away.shortName}
                  </Link>
                ))}
              </div>
            ) : null}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-10 items-center">
            <div className="lg:col-span-8 space-y-5 min-w-0">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <LiveStatusIndicator label="LIVE" />
                <span className="text-kb-border" aria-hidden="true">|</span>
                <span className="kb-kicker text-kb-text">{match.currentInningsLabel}</span>
                <span className="hidden sm:inline text-kb-border" aria-hidden="true">|</span>
                <span className="kb-kicker">{match.venue}, {match.city}</span>
                <span className="hidden sm:inline text-kb-border" aria-hidden="true">|</span>
                <span className="kb-kicker">Demo data</span>
              </div>

              <div className="space-y-3 tabular-score">
                <div className="flex items-center justify-between sm:justify-start gap-4 text-kb-muted">
                  <div className="flex items-center gap-3 min-w-0">
                    <TeamCrest code={bowlingTeam.shortName} accentHex={bowlingTeam.accentHex} size="sm" />
                    <span className="text-sm font-semibold uppercase tracking-wide truncate">
                      {bowlingTeam.name}
                    </span>
                  </div>
                  <div className="flex items-baseline gap-2 shrink-0">
                    <span className="font-display text-xl sm:text-2xl font-bold text-kb-muted">
                      {formatScore(bowlingTeam.score, bowlingTeam.wickets)}
                    </span>
                    {bowlingTeam.overs ? (
                      <span className="font-mono text-xs text-kb-muted">
                        ({bowlingTeam.overs})
                      </span>
                    ) : null}
                  </div>
                </div>

                <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <TeamCrest code={battingTeam.shortName} accentHex={battingTeam.accentHex} size="lg" />
                    <span className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-tight text-kb-text">
                      {battingTeam.name}
                    </span>
                  </div>
                  <div className="flex items-baseline gap-3">
                    <span className="font-display text-5xl sm:text-6xl font-extrabold leading-none tracking-[-0.03em] text-kb-text kb-score-update">
                      {formatScore(battingTeam.score, battingTeam.wickets)}
                    </span>
                    <span className="font-mono text-base sm:text-lg text-kb-muted">
                      {formatOvers(battingTeam.overs)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-1">
                <h1 className="font-display text-lg sm:text-xl font-bold text-kb-text">
                  {match.statusNote}
                </h1>
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs font-mono tabular-score">
                  <span>
                    <span className="text-kb-muted mr-1.5">CRR</span>
                    <span className="text-kb-text font-semibold">{formatRunRate(battingTeam.runRate)}</span>
                  </span>
                  {match.requiredRunRate ? (
                    <span>
                      <span className="text-kb-muted mr-1.5">RRR</span>
                      <span className="text-kb-accent-text font-semibold">{match.requiredRunRate.toFixed(2)}</span>
                    </span>
                  ) : null}
                  <span>
                    <span className="text-kb-muted mr-1.5">L5</span>
                    <span className="text-kb-text font-semibold">{match.lastFiveOvers}</span>
                  </span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-kb-border pt-5 lg:pt-0 lg:pl-8 space-y-4">
              <div className="space-y-2">
                <p className="kb-kicker">Partnership · {match.partnership.runs} ({match.partnership.balls})</p>
                <div className="divide-y divide-kb-border-subtle">
                  {activeBatters.map((b) => (
                    <div key={b.id} className="py-1.5 flex items-baseline justify-between text-xs tabular-score">
                      <span className="font-semibold text-kb-text">
                        {b.name}
                        {b.isOnStrike ? <span className="text-kb-accent ml-0.5">*</span> : null}
                      </span>
                      <span className="font-mono text-kb-text">
                        {b.runs} <span className="text-kb-muted">({b.balls})</span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {currentBowler ? (
                <div className="pt-3 border-t border-kb-border-subtle flex items-baseline justify-between text-xs tabular-score">
                  <span className="text-kb-muted">
                    Bowler: <strong className="text-kb-text font-semibold">{currentBowler.name}</strong>
                  </span>
                  <span className="font-mono text-kb-text">
                    {currentBowler.wickets}/{currentBowler.runs}{' '}
                    <span className="text-kb-muted">({currentBowler.overs})</span>
                  </span>
                </div>
              ) : null}
            </div>
          </div>
        </div>

        <div className="border-t border-kb-border bg-kb-elevated/55">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-3 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 overflow-x-auto max-w-full">
              <span className="kb-kicker shrink-0">Recent balls</span>
              <div className="flex items-center gap-1.5">
                {match.recentBalls.map((ball, idx) => (
                  <span
                    key={`${ball}-${idx}`}
                    className={cn(
                      'w-6 h-6 rounded-sm border flex items-center justify-center font-mono text-[11px] font-semibold tabular-score shrink-0',
                      getBallOutcomeStyle(ball),
                    )}
                  >
                    {ball}
                  </span>
                ))}
              </div>
            </div>
            <Link
              to="/predictions"
              className="font-mono text-[11px] uppercase tracking-[0.08em] text-kb-accent-text hover:text-kb-accent whitespace-nowrap"
            >
              Predict next over →
            </Link>
          </div>
        </div>
      </section>

      {/* Secondary Underline Navigation Strip */}
      <div className="sticky top-12 md:top-14 z-30 bg-kb-bg/95 backdrop-blur-md border-b border-kb-border">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
          <div role="tablist" aria-label="Match centre sections" className="flex items-center gap-6 overflow-x-auto">
            {(
              [
                { id: 'commentary', label: 'Commentary' },
                { id: 'scorecard', label: 'Scorecard' },
                { id: 'stats', label: 'Charts & Stats' },
                { id: 'info', label: 'Match Info' },
              ] as Array<{ id: MatchTab; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  'relative py-3.5 text-xs font-semibold uppercase tracking-[0.08em] font-mono whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none',
                  activeTab === tab.id ? 'text-kb-text' : 'text-kb-muted hover:text-kb-text',
                )}
              >
                {tab.label}
                {activeTab === tab.id ? (
                  <span aria-hidden="true" className="absolute bottom-0 left-0 right-0 h-[2px] bg-kb-accent" />
                ) : null}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-8 sm:py-10">
        {activeTab === 'commentary' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            <div className="lg:col-span-8 min-w-0">
              <BallTimeline commentary={match.commentary} />
            </div>
            <div className="lg:col-span-4 lg:border-l lg:border-kb-border lg:pl-8 lg:sticky lg:top-28 space-y-8">
              <AiCommentaryPanel notes={match.aiCommentary} />
            </div>
          </div>
        ) : null}

        {activeTab === 'scorecard' ? (
          <ScorecardTables
            batting={match.battingCard}
            bowling={match.bowlingCard}
            fallOfWickets={match.fallOfWickets}
            battingTeamName={battingTeam.name}
            bowlingTeamName={bowlingTeam.name}
          />
        ) : null}

        {activeTab === 'stats' ? (
          <div className="space-y-12">
            <RunWormChart
              data={match.overProgress}
              homeLabel={match.home.name}
              awayLabel={match.away.name}
              hasSecondInnings={match.overProgress.some((p) => p.teamB !== undefined)}
            />
            <div className="border-t border-kb-border pt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 tabular-score">
              <div>
                <p className="kb-kicker">Partnership</p>
                <p className="font-display text-3xl font-extrabold text-kb-text mt-1">
                  {match.partnership.runs}
                </p>
                <p className="text-xs text-kb-muted mt-1">from {match.partnership.balls} balls</p>
              </div>
              <div>
                <p className="kb-kicker">Win probability (demo)</p>
                <p className="font-display text-3xl font-extrabold text-kb-accent-text mt-1">
                  {isHomeBatting ? match.winProbability.home : match.winProbability.away}%
                </p>
                <p className="text-xs text-kb-muted mt-1">{battingTeam.name} favored</p>
              </div>
              <div>
                <p className="kb-kicker">Most economical</p>
                <p className="font-display text-3xl font-extrabold text-kb-success-text mt-1">
                  {Math.min(...match.bowlingCard.map((b) => b.economy)).toFixed(2)}
                </p>
                <p className="text-xs text-kb-muted mt-1">
                  {
                    match.bowlingCard.reduce((best, b) =>
                      b.economy < best.economy ? b : best,
                    ).name
                  }
                </p>
              </div>
              <div>
                <p className="kb-kicker">Boundaries hit</p>
                <p className="font-display text-3xl font-extrabold text-kb-text mt-1">
                  {match.battingCard.reduce((s, b) => s + b.fours, 0)} /{' '}
                  {match.battingCard.reduce((s, b) => s + b.sixes, 0)}
                </p>
                <p className="text-xs text-kb-muted mt-1">Fours / Sixes</p>
              </div>
            </div>
          </div>
        ) : null}

        {activeTab === 'info' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
            <div className="lg:col-span-8 divide-y divide-kb-border border-y border-kb-border bg-kb-surface">
              {[
                { label: 'Series', value: match.meta.series },
                { label: 'Fixture', value: match.meta.matchNumber },
                { label: 'Venue', value: `${match.meta.venue}, ${match.meta.city}` },
                { label: 'Date & start', value: `${match.meta.date} · ${match.meta.startTime}` },
                { label: 'Toss', value: match.meta.toss },
                { label: 'Officials', value: match.meta.umpires },
                { label: 'Weather', value: match.meta.weather },
              ].map((row) => (
                <div key={row.label} className="py-4 px-4 grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-6 text-sm">
                  <span className="kb-kicker self-center">{row.label}</span>
                  <span className="sm:col-span-2 text-kb-text">{row.value}</span>
                </div>
              ))}
            </div>

            <div className="lg:col-span-4 lg:border-l lg:border-kb-border lg:pl-8 self-start">
              <button
                type="button"
                onClick={() => setPitchExpanded((prev) => !prev)}
                aria-expanded={pitchExpanded}
                className="w-full py-3 border-b border-kb-border flex items-center justify-between text-left"
              >
                <span className="kb-kicker text-kb-text">Pitch report & conditions</span>
                {pitchExpanded ? (
                  <ChevronUp className="w-4 h-4 text-kb-muted" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-kb-muted" aria-hidden="true" />
                )}
              </button>
              {pitchExpanded ? (
                <p className="py-4 text-sm text-kb-body leading-relaxed">
                  {match.meta.pitchReport}
                </p>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
