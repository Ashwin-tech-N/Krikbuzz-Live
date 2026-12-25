import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Search, X } from 'lucide-react';
import { DEMO_MATCH_SUMMARIES, DEMO_PLAYER_SPOTLIGHTS } from '../../data/matches';
import { formatScore } from '../../utils/formatters';
import { LiveStatusIndicator } from '../common/LiveStatusIndicator';
import { TeamCrest } from '../common/TeamCrest';

interface MatchSearchDialogProps {
  open: boolean;
  onClose: () => void;
}

export function MatchSearchDialog({ open, onClose }: MatchSearchDialogProps) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    const t = setTimeout(() => inputRef.current?.focus(), 20);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  const matchedFixtures = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return DEMO_MATCH_SUMMARIES;
    return DEMO_MATCH_SUMMARIES.filter(
      (m) =>
        m.home.name.toLowerCase().includes(q) ||
        m.away.name.toLowerCase().includes(q) ||
        m.home.code.toLowerCase().includes(q) ||
        m.away.code.toLowerCase().includes(q) ||
        m.series.toLowerCase().includes(q) ||
        m.venue.toLowerCase().includes(q) ||
        m.city.toLowerCase().includes(q),
    );
  }, [query]);

  const matchedPlayers = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return DEMO_PLAYER_SPOTLIGHTS;
    return DEMO_PLAYER_SPOTLIGHTS.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.role.toLowerCase().includes(q) ||
        p.teamCode.toLowerCase().includes(q),
    );
  }, [query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[8vh] sm:pt-[12vh] px-4"
      role="dialog"
      aria-modal="true"
      aria-label="Search matches and players"
    >
      <button
        type="button"
        aria-label="Close search overlay"
        onClick={onClose}
        className="fixed inset-0 backdrop-blur-sm"
        style={{ backgroundColor: 'var(--kb-backdrop)' }}
      />

      <div className="relative z-10 w-full max-w-2xl bg-kb-surface border border-kb-border rounded-md shadow-2xl overflow-hidden">
        <div className="flex items-center gap-3 px-4 border-b border-kb-border">
          <Search className="w-4 h-4 text-kb-muted shrink-0" aria-hidden="true" />
          <label htmlFor="kb-match-search" className="sr-only">
            Search matches, series, venues, or players
          </label>
          <input
            ref={inputRef}
            id="kb-match-search"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search teams, series, venues, or players..."
            className="w-full h-13 bg-transparent text-sm text-kb-text placeholder:text-kb-muted focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="w-9 h-9 -mr-1 flex items-center justify-center text-kb-muted hover:text-kb-text"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto divide-y divide-kb-border">
          <div className="p-2">
            <p className="px-3 py-2 kb-kicker">Matches ({matchedFixtures.length})</p>
            {matchedFixtures.length === 0 ? (
              <p className="px-3 py-4 text-xs text-kb-muted">No fixtures match “{query}”.</p>
            ) : (
              matchedFixtures.map((match) => (
                <Link
                  key={match.id}
                  to={match.status === 'live' ? `/match/${match.id}` : '/match/ind-aus-3rd-t20'}
                  onClick={onClose}
                  className="flex items-center justify-between gap-4 px-3 py-2.5 rounded-sm hover:bg-kb-elevated transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex items-center -space-x-1.5 shrink-0">
                      <TeamCrest code={match.home.shortName} accentHex={match.home.accentHex} size="sm" />
                      <TeamCrest code={match.away.shortName} accentHex={match.away.accentHex} size="sm" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-kb-text truncate">
                        {match.home.name} vs {match.away.name}
                      </p>
                      <p className="text-xs text-kb-muted truncate">
                        {match.format} · {match.venue}, {match.city}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0 tabular-score">
                    {match.status === 'live' ? (
                      <LiveStatusIndicator />
                    ) : (
                      <span className="font-mono text-[11px] uppercase tracking-wider text-kb-muted">
                        {match.status === 'upcoming' ? 'Soon' : 'Final'}
                      </span>
                    )}
                    {match.away.score !== undefined ? (
                      <span className="font-display text-sm font-bold text-kb-text">
                        {formatScore(match.away.score, match.away.wickets)}
                      </span>
                    ) : null}
                  </div>
                </Link>
              ))
            )}
          </div>

          {matchedPlayers.length > 0 ? (
            <div className="p-2">
              <p className="px-3 py-2 kb-kicker">Featured players</p>
              {matchedPlayers.map((player) => (
                <Link
                  key={player.id}
                  to={`/match/${player.matchId}`}
                  onClick={onClose}
                  className="flex items-center justify-between gap-4 px-3 py-2.5 rounded-sm hover:bg-kb-elevated transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-kb-text truncate">{player.name}</p>
                    <p className="text-xs text-kb-muted">
                      {player.teamCode} · {player.role}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 text-xs font-mono text-kb-text tabular-score">
                    <span>{player.statPrimary}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-kb-muted" aria-hidden="true" />
                  </div>
                </Link>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
