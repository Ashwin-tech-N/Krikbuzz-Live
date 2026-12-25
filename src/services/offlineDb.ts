import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { BackendInningsScore, BackendMatchItem } from './matchService';
import type { WsBallEvent } from './wsClient';

export const OFFLINE_DB_NAME = 'krikbuzz_offline_db';
export const OFFLINE_DB_VERSION = 1;

export interface CachedBallRecord {
  id: number;
  match_id: string;
  innings: number;
  seq: number;
  over_number: number;
  ball_number: number;
  batter: string;
  bowler: string;
  runs_batter: number;
  extras: number;
  total_runs: number;
  wicket: boolean;
  wicket_type: string | null;
  extra_type: string | null;
  commentary: string;
  ai_commentary?: string | null;
  created_at: string;
}

export interface CachedMatchRecord extends BackendMatchItem {
  target?: number | null;
  runs_required?: number | null;
  balls_remaining?: number | null;
  lastSeq: number;
  lastSyncedAt: string;
}

interface SyncMetaRecord {
  key: string;
  lastSyncedAt: string;
  lastMatchId: string;
}

interface KrikbuzzOfflineSchema extends DBSchema {
  matches: {
    key: string;
    value: CachedMatchRecord;
  };
  balls: {
    key: [string, number];
    value: CachedBallRecord;
    indexes: { by_match: string };
  };
  sync_meta: {
    key: string;
    value: SyncMetaRecord;
  };
}

let dbPromise: Promise<IDBPDatabase<KrikbuzzOfflineSchema>> | null = null;

export function getOfflineDb(): Promise<IDBPDatabase<KrikbuzzOfflineSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<KrikbuzzOfflineSchema>(OFFLINE_DB_NAME, OFFLINE_DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('matches')) {
          db.createObjectStore('matches', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('balls')) {
          const ballStore = db.createObjectStore('balls', {
            keyPath: ['match_id', 'seq'],
          });
          ballStore.createIndex('by_match', 'match_id', { unique: false });
        }
        if (!db.objectStoreNames.contains('sync_meta')) {
          db.createObjectStore('sync_meta', { keyPath: 'key' });
        }
      },
    });
  }
  return dbPromise;
}

function formatOvers(legalBalls: number): string {
  return `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;
}

function calcRunRate(totalRuns: number, legalBalls: number): number {
  if (legalBalls <= 0) return 0;
  return Math.round(((totalRuns * 6) / legalBalls) * 100) / 100;
}

function computeChaseMetrics(
  currentInnings: number,
  inningsScores: BackendInningsScore[],
): { target: number | null; runs_required: number | null; balls_remaining: number | null } {
  if (currentInnings < 2) {
    return { target: null, runs_required: null, balls_remaining: null };
  }
  const inn1 = inningsScores.find((s) => s.innings === 1);
  const inn2 = inningsScores.find((s) => s.innings === 2);
  if (!inn1 || !inn2) {
    return { target: null, runs_required: null, balls_remaining: null };
  }
  const target = inn1.total_runs + 1;
  const runs_required = Math.max(0, target - inn2.total_runs);
  const balls_remaining = Math.max(0, 120 - inn2.legal_balls);
  return { target, runs_required, balls_remaining };
}

export async function saveMatchState(
  match: BackendMatchItem,
  syncedAt = new Date().toISOString(),
): Promise<CachedMatchRecord> {
  const db = await getOfflineDb();
  const existing = await db.get('matches', match.id);
  const chase = computeChaseMetrics(match.current_innings, match.innings_scores);

  const record: CachedMatchRecord = {
    ...match,
    ...chase,
    lastSeq: existing?.lastSeq ?? 0,
    lastSyncedAt: syncedAt,
  };

  const tx = db.transaction(['matches', 'sync_meta'], 'readwrite');
  await tx.objectStore('matches').put(record);
  await tx.objectStore('sync_meta').put({
    key: 'global',
    lastSyncedAt: syncedAt,
    lastMatchId: match.id,
  });
  await tx.done;
  return record;
}

export async function saveBalls(
  matchId: string,
  balls: CachedBallRecord[],
  syncedAt = new Date().toISOString(),
): Promise<number> {
  const db = await getOfflineDb();
  const tx = db.transaction(['balls', 'matches', 'sync_meta'], 'readwrite');
  const ballStore = tx.objectStore('balls');
  const matchStore = tx.objectStore('matches');
  const metaStore = tx.objectStore('sync_meta');

  let maxSeq = 0;
  for (const ball of balls) {
    // Keyed by [match_id, seq]: guarantees deduplication across reconnects
    await ballStore.put(ball);
    if (ball.seq > maxSeq) maxSeq = ball.seq;
  }

  const existingMatch = await matchStore.get(matchId);
  if (existingMatch) {
    existingMatch.lastSeq = Math.max(existingMatch.lastSeq, maxSeq);
    existingMatch.lastSyncedAt = syncedAt;
    await matchStore.put(existingMatch);
  }

  await metaStore.put({
    key: 'global',
    lastSyncedAt: syncedAt,
    lastMatchId: matchId,
  });

  await tx.done;
  return maxSeq;
}

export async function applyWebSocketBall(
  event: WsBallEvent,
  syncedAt = new Date().toISOString(),
): Promise<void> {
  const db = await getOfflineDb();
  const tx = db.transaction(['balls', 'matches', 'sync_meta'], 'readwrite');
  const ballStore = tx.objectStore('balls');
  const matchStore = tx.objectStore('matches');
  const metaStore = tx.objectStore('sync_meta');

  const existingBall = await ballStore.get([event.match_id, event.seq]);
  if (!existingBall) {
    const ballRow: CachedBallRecord = {
      id: event.seq,
      match_id: event.match_id,
      innings: event.innings,
      seq: event.seq,
      over_number: event.over_number,
      ball_number: event.ball_number,
      batter: 'Batter',
      bowler: 'Bowler',
      runs_batter: event.runs_batter,
      extras: event.extras,
      total_runs: event.total_runs,
      wicket: event.wicket,
      wicket_type: null,
      extra_type: null,
      commentary: `${event.total_runs} run(s)${event.wicket ? ' - WICKET!' : ''}`,
      created_at: syncedAt,
    };
    await ballStore.put(ballRow);

    const match = await matchStore.get(event.match_id);
    if (match) {
      match.current_innings = event.innings;
      let inn = match.innings_scores.find((s) => s.innings === event.innings);
      if (!inn) {
        inn = {
          innings: event.innings,
          total_runs: 0,
          wickets: 0,
          legal_balls: 0,
          overs: '0.0',
          run_rate: 0,
        };
        match.innings_scores.push(inn);
      }
      inn.total_runs += event.total_runs;
      if (event.wicket) inn.wickets = Math.min(10, inn.wickets + 1);
      // Update legal balls from exact over_number & ball_number when available
      const estimatedLegal = event.over_number * 6 + event.ball_number;
      if (estimatedLegal > inn.legal_balls) {
        inn.legal_balls = estimatedLegal;
      }
      inn.overs = formatOvers(inn.legal_balls);
      inn.run_rate = calcRunRate(inn.total_runs, inn.legal_balls);

      const chase = computeChaseMetrics(match.current_innings, match.innings_scores);
      match.target = chase.target;
      match.runs_required = chase.runs_required;
      match.balls_remaining = chase.balls_remaining;
      match.lastSeq = Math.max(match.lastSeq, event.seq);
      match.lastSyncedAt = syncedAt;
      await matchStore.put(match);
    }
  }

  await metaStore.put({
    key: 'global',
    lastSyncedAt: syncedAt,
    lastMatchId: event.match_id,
  });
  await tx.done;
}

export async function getCachedMatch(matchId: string): Promise<CachedMatchRecord | null> {
  const db = await getOfflineDb();
  return (await db.get('matches', matchId)) ?? null;
}

export async function getAllCachedMatches(): Promise<CachedMatchRecord[]> {
  const db = await getOfflineDb();
  return db.getAll('matches');
}

export async function getCachedBalls(matchId: string): Promise<CachedBallRecord[]> {
  const db = await getOfflineDb();
  const balls = await db.getAllFromIndex('balls', 'by_match', matchId);
  return balls.sort((a, b) => a.seq - b.seq);
}

export async function getLastSyncTimestamp(): Promise<string | null> {
  const db = await getOfflineDb();
  const meta = await db.get('sync_meta', 'global');
  return meta?.lastSyncedAt ?? null;
}

export async function resetOfflineDbForTests(): Promise<void> {
  if (dbPromise) {
    const db = await dbPromise;
    const tx = db.transaction(['matches', 'balls', 'sync_meta'], 'readwrite');
    await tx.objectStore('matches').clear();
    await tx.objectStore('balls').clear();
    await tx.objectStore('sync_meta').clear();
    await tx.done;
  }
}
