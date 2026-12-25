import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, ChevronRight } from 'lucide-react';
import {
  DEMO_MATCH_DETAILS,
  DEMO_PLAYER_SPOTLIGHTS,
  HERO_STADIUM_IMAGE,
  MELBOURNE_BANNER_IMAGE,
} from '../data/matches';
import { useMatches } from '../hooks/useMatches';
import {
  cn,
  formatOvers,
  formatRunRate,
  formatScore,
  getBallOutcomeStyle,
} from '../utils/formatters';
import { LiveStatusIndicator } from '../components/common/LiveStatusIndicator';
import { SafeImage } from '../components/common/SafeImage';
import { ErrorState, SkeletonBlock } from '../components/common/StateFeedback';
import { TeamCrest } from '../components/common/TeamCrest';

type FormatTab = 'ALL' | 'T20I' | 'ODI' | 'W-T20I';

export function HomePage() {
  const { data: rawMatches, isLoading, isError, refetch } = useMatches();
  const [formatFilter, setFormatFilter] = useState<FormatTab>('ALL');

  const matches = useMemo(
    () => (Array.isArray(rawMatches) ? rawMatches : []),
    [rawMatches],
  );

  const featured = useMemo(
    () => matches.find((m) => m.isFeatured) ?? matches[0],
    [matches],
  );

  const featuredDetail = featured ? DEMO_MATCH_DETAILS[featured.id] : undefined;

  const secondaryLive = useMemo(
    () =>
      (matches ?? []).filter(
        (m) =>
          m.status === 'live' &&
          m.id !== featured?.id &&
          (formatFilter === 'ALL' || m.format === formatFilter),
      ),
    [matches, featured?.id, formatFilter],
  );

  const results = useMemo(
    () =>
      (matches ?? []).filter(
        (m) => m.status === 'completed' && (formatFilter === 'ALL' || m.format === formatFilter),
      ),
    [matches, formatFilter],
  );

  const upcoming = useMemo(
    () =>
      (matches ?? []).filter(
        (m) => m.status === 'upcoming' && (formatFilter === 'ALL' || m.format === formatFilter),
      ),
    [matches, formatFilter],
  );

  const marqueeUpcoming = useMemo(
    () => (matches ?? []).find((m) => m.status === 'upcoming'),
    [matches],
  );

  if (isError) {
    return (
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-14">
        <ErrorState
          title="Live match feed unavailable"
          description="Unable to load current fixtures. Retry to restore the broadcast desk."
          onRetry={() => refetch()}
        />
      </div>
    );
  }

  return (
    <div className="w-full bg-kb-bg">
      {/* Compact Broadcast Ticker Strip */}
      <div className="w-full bg-kb-elevated/60 dark:bg-kb-secondary border-b border-kb-border">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 h-10 flex items-center justify-between gap-4 overflow-x-auto">
          <div className="flex items-center gap-6 shrink-0 text-xs">
            <span className="kb-kicker text-kb-text shrink-0">Match Desk</span>
            {(matches ?? []).slice(0, 4).map((item) => (
              <Link
                key={item.id}
                to={item.status === 'live' ? `/match/${item.id}` : '/match/ind-aus-3rd-t20'}
                className="inline-flex items-center gap-2 text-kb-muted hover:text-kb-text transition-colors whitespace-nowrap shrink-0 tabular-score"
              >
                {item.status === 'live' ? (
                  <span className="w-1.5 h-1.5 bg-kb-live shrink-0" aria-hidden="true" />
                ) : null}
                <span className="font-semibold text-kb-text">
                  {item.home.shortName} v {item.away.shortName}
                </span>
                {item.away.score !== undefined ? (
                  <span className="font-mono text-[11px]">
                    {formatScore(item.away.score, item.away.wickets)} ({item.away.overs})
                  </span>
                ) : item.home.score !== undefined ? (
                  <span className="font-mono text-[11px]">
                    {formatScore(item.home.score, item.home.wickets)} ({item.home.overs})
                  </span>
                ) : (
                  <span className="font-mono text-[11px]">{item.format}</span>
                )}
              </Link>
            ))}
          </div>
          <span className="hidden xl:inline font-mono text-[10px] uppercase tracking-[0.08em] text-kb-muted shrink-0">
            Demo Feed
          </span>
        </div>
      </div>

      {/* Full-Bleed Featured Live Match Stage */}
      <section aria-label="Featured live broadcast" className="relative w-full border-b border-kb-border bg-kb-secondary overflow-hidden">
        <SafeImage
          src={HERO_STADIUM_IMAGE}
          alt="Floodlit international cricket stadium pitch view"
          className="absolute inset-y-0 right-0 w-full lg:w-[72%] h-full object-cover opacity-25 sm:opacity-35 dark:opacity-38 dark:sm:opacity-58"
          fallbackLabel=""
        />
        <div aria-hidden="true" className="absolute inset-0 kb-hero-scrim-x" />
        <div aria-hidden="true" className="absolute inset-0 kb-hero-scrim-y" />

        <div className="relative z-10 max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-8 sm:py-11 lg:py-14">
          {isLoading || !featured ? (
            <SkeletonBlock className="h-[280px] w-full" />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
              <div className="lg:col-span-8 space-y-6 min-w-0">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <LiveStatusIndicator label="LIVE" />
                  <span className="text-kb-border" aria-hidden="true">|</span>
                  <span className="kb-kicker text-kb-text">{featured.series}</span>
                  <span className="hidden sm:inline text-kb-border" aria-hidden="true">|</span>
                  <span className="kb-kicker">
                    {featured.venue}, {featured.city}
                  </span>
                </div>

                <div className="space-y-4">
                  <div className="flex items-center gap-3 text-kb-muted tabular-score">
                    <TeamCrest code={featured.home.shortName} accentHex={featured.home.accentHex} size="sm" />
                    <span className="text-sm font-semibold tracking-wide uppercase">
                      {featured.home.name}
                    </span>
                    <span className="font-display text-xl sm:text-2xl font-bold text-kb-muted">
                      {formatScore(featured.home.score, featured.home.wickets)}
                    </span>
                    <span className="font-mono text-xs text-kb-muted">
                      ({featured.home.overs})
                    </span>
                  </div>

                  <div className="flex flex-wrap items-baseline gap-x-5 gap-y-2 tabular-score">
                    <div className="flex items-center gap-3 sm:gap-4">
                      <TeamCrest code={featured.away.shortName} accentHex={featured.away.accentHex} size="lg" />
                      <span className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-tight text-kb-text">
                        {featured.away.name}
                      </span>
                    </div>
                    <div className="flex items-baseline gap-3">
                      <span className="font-display text-5xl sm:text-6xl lg:text-[76px] font-extrabold leading-none tracking-[-0.03em] text-kb-text kb-score-update">
                        {formatScore(featured.away.score, featured.away.wickets)}
                      </span>
                      <span className="font-mono text-base sm:text-lg text-kb-muted">
                        {formatOvers(featured.away.overs)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="space-y-3 pt-1">
                  <h1 className="font-display text-xl sm:text-2xl lg:text-[28px] font-bold text-kb-text tracking-[-0.015em]">
                    {featured.statusNote}
                  </h1>

                  <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs tabular-score">
                    <div>
                      <span className="kb-kicker mr-2">CRR</span>
                      <span className="font-mono text-sm font-semibold text-kb-text">
                        {formatRunRate(featured.away.runRate)}
                      </span>
                    </div>
                    <div>
                      <span className="kb-kicker mr-2">RRR</span>
                      <span className="font-mono text-sm font-semibold text-kb-accent-text">
                        {featuredDetail?.requiredRunRate?.toFixed(2) ?? '—'}
                      </span>
                    </div>
                    <div>
                      <span className="kb-kicker mr-2">Target</span>
                      <span className="font-mono text-sm font-semibold text-kb-text">
                        {featured.away.target ?? '—'}
                      </span>
                    </div>
                    <div>
                      <span className="kb-kicker mr-2">Last 5 ov</span>
                      <span className="font-mono text-sm font-semibold text-kb-text">
                        {featuredDetail?.lastFiveOvers ?? '—'}
                      </span>
                    </div>
                  </div>
                </div>

                {featuredDetail ? (
                  <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-kb-border">
                    <span className="kb-kicker shrink-0">Recent balls</span>
                    <div className="flex items-center gap-1.5 overflow-x-auto">
                      {featuredDetail.recentBalls.map((ball, i) => (
                        <span
                          key={`${ball}-${i}`}
                          className={cn(
                            'w-7 h-7 rounded-sm border flex items-center justify-center font-mono text-xs font-semibold tabular-score shrink-0',
                            getBallOutcomeStyle(ball),
                          )}
                        >
                          {ball}
                        </span>
                      ))}
                    </div>
                  </div>
                ) : null}

                <div className="flex flex-wrap items-center gap-5 pt-1">
                  <Link
                    to={`/match/${featured.id}`}
                    className="min-h-[44px] inline-flex items-center justify-center gap-2 px-6 rounded-sm bg-kb-accent text-xs font-semibold uppercase tracking-[0.06em] text-white hover:bg-kb-accent-hover transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kb-accent focus-visible:ring-offset-2 focus-visible:ring-offset-kb-secondary"
                  >
                    Open Match Centre
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </Link>
                  <Link
                    to="/predictions"
                    className="min-h-[44px] inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.06em] text-kb-text hover:text-kb-accent transition-colors whitespace-nowrap"
                  >
                    Predict Over 17
                    <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </div>

              {featuredDetail ? (
                <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-kb-border pt-6 lg:pt-0 lg:pl-8 space-y-6">
                  <div className="space-y-3">
                    <p className="kb-kicker">At the crease</p>
                    <div className="divide-y divide-kb-border-subtle">
                      {featuredDetail.battingCard.slice(0, 2).map((batter) => (
                        <div key={batter.id} className="py-2.5 first:pt-0 flex items-baseline justify-between gap-3 tabular-score">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-kb-text truncate">
                              {batter.name}
                              {batter.isOnStrike ? <span className="text-kb-accent ml-1">*</span> : null}
                            </p>
                            <p className="text-[11px] font-mono text-kb-muted">
                              {batter.fours}×4 · {batter.sixes}×6 · SR {batter.strikeRate.toFixed(0)}
                            </p>
                          </div>
                          <p className="font-display text-xl font-bold text-kb-text shrink-0">
                            {batter.runs}
                            <span className="text-xs font-mono font-normal text-kb-muted ml-1">
                              ({batter.balls})
                            </span>
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="pt-4 border-t border-kb-border flex items-baseline justify-between gap-3 tabular-score">
                    <div>
                      <p className="kb-kicker">Current bowler</p>
                      <p className="text-sm font-semibold text-kb-text mt-1">
                        {featuredDetail.bowlingCard[0]?.name}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-display text-lg font-bold text-kb-text">
                        {featuredDetail.bowlingCard[0]?.wickets}/{featuredDetail.bowlingCard[0]?.runs}
                      </p>
                      <p className="text-[11px] font-mono text-kb-muted">
                        {featuredDetail.bowlingCard[0]?.overs} ov · Econ {featuredDetail.bowlingCard[0]?.economy.toFixed(1)}
                      </p>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-kb-border space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-mono tabular-score">
                      <span className="text-kb-text font-semibold">IND {featuredDetail.winProbability.away}%</span>
                      <span className="kb-kicker">Win forecast</span>
                      <span className="text-kb-muted">AUS {featuredDetail.winProbability.home}%</span>
                    </div>
                    <div className="h-1.5 w-full bg-kb-elevated flex overflow-hidden" aria-hidden="true">
                      <div className="h-full bg-kb-accent" style={{ width: `${featuredDetail.winProbability.away}%` }} />
                      <div className="h-full bg-kb-muted/45" style={{ width: `${featuredDetail.winProbability.home}%` }} />
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </div>
      </section>

      {/* Main Editorial Workspace */}
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-10 sm:py-14 space-y-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          <div className="lg:col-span-8 space-y-12 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-kb-border pb-4">
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-kb-text">
                Match schedule
              </h2>
              <div role="tablist" aria-label="Filter schedule by format" className="flex items-center gap-4 overflow-x-auto">
                {(['ALL', 'T20I', 'ODI', 'W-T20I'] as FormatTab[]).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    role="tab"
                    aria-selected={formatFilter === tab}
                    onClick={() => setFormatFilter(tab)}
                    className={cn(
                      'font-mono text-[11px] uppercase tracking-[0.08em] py-1 transition-colors whitespace-nowrap shrink-0 border-b-2',
                      formatFilter === tab
                        ? 'text-kb-text border-kb-accent font-semibold'
                        : 'text-kb-muted border-transparent hover:text-kb-text',
                    )}
                  >
                    {tab === 'ALL' ? 'All formats' : tab}
                  </button>
                ))}
              </div>
            </div>

            {secondaryLive.length > 0 ? (
              <section aria-label="Also live now" className="space-y-3">
                <p className="kb-kicker">Also live</p>
                <div className="border-t border-b border-kb-border divide-y divide-kb-border bg-kb-surface">
                  {secondaryLive.map((match) => (
                    <Link
                      key={match.id}
                      to={`/match/${match.id}`}
                      className="group px-4 sm:px-5 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-kb-elevated/70 transition-colors"
                    >
                      <div className="space-y-2 min-w-0">
                        <div className="flex items-center gap-2.5 text-xs">
                          <LiveStatusIndicator label="LIVE" />
                          <span className="text-kb-border" aria-hidden="true">|</span>
                          <span className="font-mono text-[11px] uppercase text-kb-muted">{match.format}</span>
                          <span className="text-kb-border" aria-hidden="true">|</span>
                          <span className="text-xs text-kb-muted truncate">{match.venue}, {match.city}</span>
                        </div>
                        <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1 tabular-score">
                          <span className="font-display text-lg sm:text-xl font-bold text-kb-text">
                            {match.home.name} {formatScore(match.home.score, match.home.wickets)}
                            {match.home.overs ? (
                              <span className="ml-1.5 text-xs font-mono font-normal text-kb-muted">
                                ({match.home.overs})
                              </span>
                            ) : null}
                          </span>
                          <span className="text-xs text-kb-muted uppercase font-mono">vs</span>
                          <span className="font-display text-lg font-semibold text-kb-muted">
                            {match.away.name}
                          </span>
                        </div>
                        <p className="text-xs text-kb-muted">{match.statusNote}</p>
                      </div>
                      <ArrowUpRight
                        className="w-5 h-5 text-kb-muted group-hover:text-kb-accent transition-colors shrink-0"
                        aria-hidden="true"
                      />
                    </Link>
                  ))}
                </div>
              </section>
            ) : null}

            <section aria-label="Recent results" className="space-y-3">
              <div className="flex items-baseline justify-between gap-2">
                <p className="kb-kicker">Recent results</p>
                <span className="text-[11px] font-mono text-kb-muted">{results.length} completed</span>
              </div>

              {results.length === 0 ? (
                <p className="py-6 text-sm text-kb-muted border-y border-kb-border">
                  No completed {formatFilter} results in the demo slate.
                </p>
              ) : (
                <div className="overflow-x-auto border-y border-kb-border bg-kb-surface">
                  <table className="w-full min-w-[540px] text-left border-collapse">
                    <thead>
                      <tr className="border-b border-kb-border bg-kb-elevated/60 text-[10px] font-mono uppercase tracking-[0.08em] text-kb-muted">
                        <th scope="col" className="py-3 px-4">Match</th>
                        <th scope="col" className="py-3 px-4 text-right">Scoreline</th>
                        <th scope="col" className="py-3 px-4 text-right">Result</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-kb-border-subtle text-sm">
                      {results.map((match) => (
                        <tr key={match.id} className="hover:bg-kb-elevated/55 transition-colors">
                          <td className="py-4 px-4">
                            <Link to="/match/ind-aus-3rd-t20" className="group block">
                              <p className="font-semibold text-kb-text group-hover:text-kb-accent transition-colors">
                                {match.home.name} vs {match.away.name}
                              </p>
                              <p className="text-xs text-kb-muted mt-0.5">
                                {match.format} · {match.venue}, {match.city}
                              </p>
                            </Link>
                          </td>
                          <td className="py-4 px-4 text-right font-mono text-xs tabular-score text-kb-text whitespace-nowrap">
                            <div>
                              {match.home.shortName} {formatScore(match.home.score, match.home.wickets)}{' '}
                              <span className="text-kb-muted">({match.home.overs})</span>
                            </div>
                            <div className="mt-0.5">
                              {match.away.shortName} {formatScore(match.away.score, match.away.wickets)}{' '}
                              <span className="text-kb-muted">({match.away.overs})</span>
                            </div>
                          </td>
                          <td className="py-4 px-4 text-right text-xs font-semibold text-kb-success-text max-w-[200px]">
                            {match.statusNote}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section aria-label="Upcoming fixtures" className="space-y-3">
              <div className="flex items-baseline justify-between gap-2">
                <p className="kb-kicker">Upcoming fixtures</p>
                <Link to="/predictions" className="text-xs font-semibold text-kb-accent-text hover:text-kb-accent">
                  Predictions hub
                </Link>
              </div>

              {upcoming.length === 0 ? (
                <p className="py-6 text-sm text-kb-muted border-y border-kb-border">
                  No upcoming {formatFilter} fixtures scheduled in the demo slate.
                </p>
              ) : (
                <div className="border-y border-kb-border divide-y divide-kb-border-subtle bg-kb-surface">
                  {upcoming.map((match) => (
                    <div
                      key={match.id}
                      className="py-4 px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-6 hover:bg-kb-elevated/55 transition-colors"
                    >
                      <div className="flex items-center gap-4 sm:gap-6 min-w-0">
                        <div className="w-24 shrink-0">
                          <p className="font-mono text-xs font-semibold text-kb-text tabular-score">
                            {match.startTimeLabel.split('·')[0].trim()}
                          </p>
                          <p className="font-mono text-[10px] uppercase tracking-wider text-kb-muted mt-0.5">
                            {match.format}
                          </p>
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-kb-text truncate">
                            {match.home.name} vs {match.away.name}
                          </p>
                          <p className="text-xs text-kb-muted truncate mt-0.5">
                            {match.series} · {match.venue}, {match.city}
                          </p>
                        </div>
                      </div>
                      <Link
                        to="/predictions"
                        className="text-xs font-semibold text-kb-accent-text hover:text-kb-accent whitespace-nowrap shrink-0 self-start sm:self-center"
                      >
                        Preview
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          <aside className="lg:col-span-4 lg:border-l lg:border-kb-border lg:pl-8 space-y-10">
            <section aria-label="Match analyst briefings" className="space-y-4">
              <div className="flex items-baseline justify-between border-b border-kb-border pb-3">
                <h2 className="text-lg font-bold text-kb-text">Match insights</h2>
                <span className="kb-kicker">Demo desk</span>
              </div>

              <div className="divide-y divide-kb-border-subtle">
                {(featuredDetail?.aiCommentary ?? []).map((note) => (
                  <article key={note.id} className="py-4 first:pt-1 space-y-1.5">
                    <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-kb-accent-text">
                      {note.overRange} · {note.tacticalTag}
                    </p>
                    <h3 className="text-sm font-semibold text-kb-text leading-snug">
                      {note.headline}
                    </h3>
                    <p className="text-xs text-kb-muted leading-relaxed">
                      {note.summary}
                    </p>
                  </article>
                ))}
              </div>

              <Link
                to="/ask"
                className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.06em] text-kb-accent-text hover:text-kb-accent pt-1"
              >
                Query the Match Desk
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </section>

            <section aria-label="Next-over prediction callout" className="border-t border-kb-border pt-8 space-y-4">
              <div>
                <p className="kb-kicker text-kb-success-text">Open now · Over 17</p>
                <h2 className="text-lg font-bold text-kb-text mt-1">
                  Call the next over
                </h2>
                <p className="text-xs text-kb-muted mt-1 leading-relaxed">
                  Select 0–5, 6–10, or 11+ runs before the first ball of Over 17 is bowled.
                </p>
              </div>

              <div className="grid grid-cols-3 border border-kb-border divide-x divide-kb-border bg-kb-surface">
                {[
                  { label: '0–5', pts: '30 pts' },
                  { label: '6–10', pts: '25 pts' },
                  { label: '11+', pts: '45 pts' },
                ].map((opt) => (
                  <Link
                    key={opt.label}
                    to="/predictions"
                    className="py-3.5 px-2 text-center hover:bg-kb-elevated transition-colors"
                  >
                    <p className="font-display text-lg font-extrabold text-kb-text tabular-score">
                      {opt.label}
                    </p>
                    <p className="font-mono text-[10px] text-kb-muted mt-0.5 tabular-score">
                      {opt.pts}
                    </p>
                  </Link>
                ))}
              </div>
            </section>
          </aside>
        </div>

        {/* Asymmetric Player Spotlight */}
        <section aria-label="Players in focus" className="border-t border-kb-border pt-12 space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="kb-kicker">Broadcast spotlight</p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-kb-text mt-1">
                Players shaping tonight’s play
              </h2>
            </div>
            <Link
              to="/leaderboard"
              className="text-xs font-semibold uppercase tracking-[0.06em] text-kb-muted hover:text-kb-text transition-colors"
            >
              Prediction leaderboard →
            </Link>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-12">
            {DEMO_PLAYER_SPOTLIGHTS.map((player) => (
              <Link
                key={player.id}
                to={`/match/${player.matchId}`}
                className="group grid grid-cols-1 sm:grid-cols-12 gap-6 items-stretch border-b border-kb-border pb-8 lg:border-b-0 lg:pb-0"
              >
                <div className="sm:col-span-5 relative aspect-[4/5] sm:aspect-auto sm:min-h-[260px] overflow-hidden bg-kb-elevated border border-kb-border">
                  <SafeImage
                    src={player.imageUrl}
                    alt={`${player.name}, ${player.role}`}
                    className="absolute inset-0 w-full h-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.03]"
                    fallbackLabel={player.name}
                  />
                </div>
                <div className="sm:col-span-7 flex flex-col justify-between py-1 space-y-5">
                  <div className="space-y-2">
                    <p className="kb-kicker">
                      {player.teamCode} · {player.role}
                    </p>
                    <h3 className="text-2xl font-bold text-kb-text group-hover:text-kb-accent transition-colors">
                      {player.name}
                    </h3>
                    <p className="text-sm text-kb-muted leading-relaxed">
                      {player.contextNote}
                    </p>
                  </div>

                  <div className="pt-4 border-t border-kb-border flex items-end justify-between gap-4 tabular-score">
                    <div>
                      <p className="font-display text-4xl font-extrabold text-kb-text leading-none">
                        {player.statPrimary}
                      </p>
                      <p className="kb-kicker mt-1.5">{player.statPrimaryLabel}</p>
                    </div>
                    <div className="text-right font-mono text-xs text-kb-muted space-y-0.5">
                      <p className="text-kb-text font-medium">{player.statSecondary}</p>
                      <p>{player.statTertiary}</p>
                    </div>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* Full-Width Marquee Fixture Preview Band (intentionally dark-scrimmed photography in both themes) */}
        {marqueeUpcoming ? (
          <section
            aria-label="Next marquee fixture"
            className="relative overflow-hidden border border-kb-border bg-[#0D121C]"
          >
            <SafeImage
              src={MELBOURNE_BANNER_IMAGE}
              alt="Evening view of grand international cricket ground"
              className="absolute inset-0 w-full h-full object-cover opacity-72"
              fallbackLabel=""
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-r from-[#080B12]/88 via-[#080B12]/58 to-[#080B12]/28"
            />
            <div className="relative z-10 px-6 sm:px-10 py-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="space-y-2 max-w-xl">
                <p className="font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-[#CBD5E3]">
                  Next marquee fixture · {marqueeUpcoming.format}
                </p>
                <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#F5F7FA]">
                  {marqueeUpcoming.home.name} vs {marqueeUpcoming.away.name}
                </h2>
                <p className="text-sm text-[#CBD5E3]">
                  {marqueeUpcoming.series} · {marqueeUpcoming.venue}, {marqueeUpcoming.city} · {marqueeUpcoming.startTimeLabel}
                </p>
              </div>
              <Link
                to="/predictions"
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-6 rounded-sm border border-[#F5F7FA]/40 bg-[#080B12]/70 text-xs font-semibold uppercase tracking-[0.06em] text-[#F5F7FA] hover:border-[#397EFF] hover:bg-[#080B12]/90 transition-colors whitespace-nowrap shrink-0 self-start md:self-center"
              >
                Open preview
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}
