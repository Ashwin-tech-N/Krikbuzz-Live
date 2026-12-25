import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  applyWebSocketBall,
  getCachedBalls,
  getCachedMatch,
  getLastSyncTimestamp,
  resetOfflineDbForTests,
  saveBalls,
  saveMatchState,
} from './offlineDb';

describe('Offline IndexedDB Scorecard Storage', () => {
  beforeEach(async () => {
    await resetOfflineDbForTests();
  });

  it('persists match state, scoreboard, chase metrics, and last sync timestamp', async () => {
    const syncTime = '2026-12-24T17:20:00.000Z';
    await saveMatchState(
      {
        id: 'demo',
        name: 'IND vs AUS · Live Demo T20',
        team_a: 'IND',
        team_b: 'AUS',
        status: 'live',
        current_innings: 2,
        innings_scores: [
          {
            innings: 1,
            total_runs: 150,
            wickets: 6,
            legal_balls: 120,
            overs: '20.0',
            run_rate: 7.5,
          },
          {
            innings: 2,
            total_runs: 112,
            wickets: 3,
            legal_balls: 98,
            overs: '16.2',
            run_rate: 6.86,
          },
        ],
      },
      syncTime,
    );

    const cached = await getCachedMatch('demo');
    expect(cached).not.toBeNull();
    expect(cached?.target).toBe(151);
    expect(cached?.runs_required).toBe(39);
    expect(cached?.balls_remaining).toBe(22);
    expect(cached?.lastSyncedAt).toBe(syncTime);
    expect(await getLastSyncTimestamp()).toBe(syncTime);
  });

  it('deduplicates deliveries by [match_id, seq] on reconnect/replay', async () => {
    await saveMatchState({
      id: 'demo',
      name: 'IND vs AUS',
      team_a: 'IND',
      team_b: 'AUS',
      status: 'live',
      current_innings: 1,
      innings_scores: [
        {
          innings: 1,
          total_runs: 0,
          wickets: 0,
          legal_balls: 0,
          overs: '0.0',
          run_rate: 0,
        },
      ],
    });

    const ball1 = {
      id: 1,
      match_id: 'demo',
      innings: 1,
      seq: 1,
      over_number: 0,
      ball_number: 1,
      batter: 'R. Sharma',
      bowler: 'M. Starc',
      runs_batter: 4,
      extras: 0,
      total_runs: 4,
      wicket: false,
      wicket_type: null,
      extra_type: null,
      commentary: 'FOUR!',
      created_at: '2026-12-24T17:20:01.000Z',
    };
    const ball2 = { ...ball1, id: 2, seq: 2, ball_number: 2, runs_batter: 6, total_runs: 6 };

    await saveBalls('demo', [ball1, ball2]);
    // Re-insert overlapping seq=2 and new seq=3 (missed-ball recovery)
    const ball3 = { ...ball1, id: 3, seq: 3, ball_number: 3, runs_batter: 1, total_runs: 1 };
    const maxSeq = await saveBalls('demo', [ball2, ball3]);

    expect(maxSeq).toBe(3);
    const allBalls = await getCachedBalls('demo');
    expect(allBalls.map((b) => b.seq)).toEqual([1, 2, 3]);

    const match = await getCachedMatch('demo');
    expect(match?.lastSeq).toBe(3);
  });

  it('updates cached scoreboard and balls when WebSocket ball events arrive', async () => {
    await saveMatchState({
      id: 'demo',
      name: 'IND vs AUS',
      team_a: 'IND',
      team_b: 'AUS',
      status: 'live',
      current_innings: 1,
      innings_scores: [
        {
          innings: 1,
          total_runs: 0,
          wickets: 0,
          legal_balls: 0,
          overs: '0.0',
          run_rate: 0,
        },
      ],
    });

    await applyWebSocketBall({
      type: 'ball',
      seq: 1,
      match_id: 'demo',
      innings: 1,
      over_number: 0,
      ball_number: 1,
      runs_batter: 4,
      extras: 0,
      total_runs: 4,
      wicket: false,
    });
    // Duplicate WS event for seq=1 must be ignored
    await applyWebSocketBall({
      type: 'ball',
      seq: 1,
      match_id: 'demo',
      innings: 1,
      over_number: 0,
      ball_number: 1,
      runs_batter: 4,
      extras: 0,
      total_runs: 4,
      wicket: false,
    });

    const match = await getCachedMatch('demo');
    expect(match?.innings_scores[0].total_runs).toBe(4);
    expect(match?.innings_scores[0].legal_balls).toBe(1);
    expect(match?.innings_scores[0].overs).toBe('0.1');
    expect((await getCachedBalls('demo')).length).toBe(1);
  });
});
