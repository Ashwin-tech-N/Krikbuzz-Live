import { describe, expect, it } from 'vitest';
import { mapBackendMatchToSummary } from './matchService';

describe('matchService backend response mapping', () => {
  it('maps BackendMatchItem into a valid MatchSummary array item', () => {
    const summary = mapBackendMatchToSummary(
      {
        id: 'demo',
        name: 'IND vs AUS · Live Demo T20',
        team_a: 'IND',
        team_b: 'AUS',
        status: 'live',
        current_innings: 1,
        innings_scores: [
          {
            innings: 1,
            total_runs: 42,
            wickets: 1,
            legal_balls: 20,
            overs: '3.2',
            run_rate: 12.6,
          },
        ],
      },
      0,
    );

    expect(summary.id).toBe('demo');
    expect(summary.isFeatured).toBe(true);
    expect(summary.home.shortName).toBe('IND');
    expect(summary.home.score).toBe(42);
    expect(summary.home.wickets).toBe(1);
    expect(summary.home.overs).toBe('3.2');
    expect(summary.away.shortName).toBe('AUS');
  });
});
