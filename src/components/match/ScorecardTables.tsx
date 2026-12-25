import type { BattingEntry, BowlingEntry } from '../../types';
import { cn } from '../../utils/formatters';

interface ScorecardTablesProps {
  batting: BattingEntry[];
  bowling: BowlingEntry[];
  fallOfWickets: Array<{ score: string; player: string; over: string }>;
  battingTeamName: string;
  bowlingTeamName: string;
}

export function ScorecardTables({
  batting,
  bowling,
  fallOfWickets,
  battingTeamName,
  bowlingTeamName,
}: ScorecardTablesProps) {
  return (
    <div className="space-y-12">
      <section aria-label="Batting scorecard" className="space-y-4">
        <div className="flex items-baseline justify-between gap-3 border-b border-kb-border pb-3">
          <h2 className="text-xl font-bold text-kb-text tracking-tight">
            {battingTeamName} batting
          </h2>
          <span className="kb-kicker">Current innings</span>
        </div>

        <div className="overflow-x-auto border-b border-kb-border bg-kb-surface">
          <table className="w-full min-w-[540px] text-left border-collapse">
            <thead>
              <tr className="border-b border-kb-border bg-kb-elevated/70 font-mono text-[10px] uppercase tracking-[0.08em] text-kb-muted">
                <th scope="col" className="py-3 px-3">Batter</th>
                <th scope="col" className="py-3 px-3 text-right">R</th>
                <th scope="col" className="py-3 px-3 text-right">B</th>
                <th scope="col" className="py-3 px-3 text-right">4s</th>
                <th scope="col" className="py-3 px-3 text-right">6s</th>
                <th scope="col" className="py-3 px-3 text-right">SR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-kb-border-subtle text-sm">
              {batting.map((player) => (
                <tr
                  key={player.id}
                  className={cn(
                    'transition-colors hover:bg-kb-elevated/60',
                    player.isNotOut && 'bg-kb-accent/[0.04]',
                  )}
                >
                  <td className="py-3.5 px-3">
                    <div className="font-semibold text-kb-text flex items-center gap-1.5">
                      <span>{player.name}</span>
                      {player.isOnStrike ? (
                        <span className="text-kb-accent font-mono text-xs" aria-label="On strike">*</span>
                      ) : null}
                    </div>
                    <div className="text-xs text-kb-muted mt-0.5">{player.dismissal}</div>
                  </td>
                  <td className="py-3.5 px-3 text-right font-display text-base font-bold text-kb-text tabular-score">
                    {player.runs}
                  </td>
                  <td className="py-3.5 px-3 text-right font-mono text-xs text-kb-muted tabular-score">
                    {player.balls}
                  </td>
                  <td className="py-3.5 px-3 text-right font-mono text-xs text-kb-muted tabular-score">
                    {player.fours}
                  </td>
                  <td className="py-3.5 px-3 text-right font-mono text-xs text-kb-muted tabular-score">
                    {player.sixes}
                  </td>
                  <td className="py-3.5 px-3 text-right font-mono text-xs text-kb-text tabular-score">
                    {player.strikeRate.toFixed(1)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {fallOfWickets.length > 0 ? (
          <div className="space-y-2 pt-1">
            <p className="kb-kicker">Fall of wickets</p>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-kb-muted tabular-score">
              {fallOfWickets.map((fow) => (
                <span key={fow.score}>
                  <span className="font-mono font-semibold text-kb-text">{fow.score}</span>{' '}
                  {fow.player}{' '}
                  <span className="font-mono text-kb-muted">({fow.over} ov)</span>
                </span>
              ))}
            </div>
          </div>
        ) : null}
      </section>

      <section aria-label="Bowling figures" className="space-y-4">
        <div className="flex items-baseline justify-between gap-3 border-b border-kb-border pb-3">
          <h2 className="text-xl font-bold text-kb-text tracking-tight">
            {bowlingTeamName} bowling
          </h2>
          <span className="kb-kicker">Spell figures</span>
        </div>

        <div className="overflow-x-auto border-b border-kb-border bg-kb-surface">
          <table className="w-full min-w-[540px] text-left border-collapse">
            <thead>
              <tr className="border-b border-kb-border bg-kb-elevated/70 font-mono text-[10px] uppercase tracking-[0.08em] text-kb-muted">
                <th scope="col" className="py-3 px-3">Bowler</th>
                <th scope="col" className="py-3 px-3 text-right">O</th>
                <th scope="col" className="py-3 px-3 text-right">M</th>
                <th scope="col" className="py-3 px-3 text-right">R</th>
                <th scope="col" className="py-3 px-3 text-right">W</th>
                <th scope="col" className="py-3 px-3 text-right">Econ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-kb-border-subtle text-sm">
              {bowling.map((bowler) => (
                <tr
                  key={bowler.id}
                  className={cn(
                    'transition-colors hover:bg-kb-elevated/60',
                    bowler.isCurrent && 'bg-kb-accent/[0.04]',
                  )}
                >
                  <td className="py-3.5 px-3">
                    <div className="font-semibold text-kb-text flex items-center gap-2">
                      <span>{bowler.name}</span>
                      {bowler.isCurrent ? (
                        <span className="font-mono text-[10px] uppercase tracking-wider text-kb-accent-text">
                          Bowling
                        </span>
                      ) : null}
                    </div>
                    <div className="text-xs text-kb-muted mt-0.5">{bowler.style}</div>
                  </td>
                  <td className="py-3.5 px-3 text-right font-mono text-xs text-kb-text tabular-score">
                    {bowler.overs}
                  </td>
                  <td className="py-3.5 px-3 text-right font-mono text-xs text-kb-muted tabular-score">
                    {bowler.maidens}
                  </td>
                  <td className="py-3.5 px-3 text-right font-mono text-xs text-kb-muted tabular-score">
                    {bowler.runs}
                  </td>
                  <td className="py-3.5 px-3 text-right font-display text-base font-bold text-kb-text tabular-score">
                    {bowler.wickets}
                  </td>
                  <td className="py-3.5 px-3 text-right font-mono text-xs text-kb-text tabular-score">
                    {bowler.economy.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
