import { DEMO_MATCH_DETAILS, DEMO_MATCH_SUMMARIES } from '../data/matches';
import {
  DEMO_CHAT_MESSAGES,
  DEMO_LEADERBOARD,
  DEMO_PREDICTION_HISTORY,
} from '../data/community';
import type {
  ChatMessage,
  LeaderboardEntry,
  MatchDetail,
  MatchStatus,
  MatchSummary,
  PredictionRecord,
} from '../types';
import { apiClient, getStoredToken, IS_LIVE_API_ENABLED } from './apiClient';

/** Small artificial delay only when explicitly testing skeleton loaders */
function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export interface BackendInningsScore {
  innings: number;
  total_runs: number;
  wickets: number;
  legal_balls: number;
  overs: string;
  run_rate: number;
}

export interface BackendMatchItem {
  id: string;
  name: string;
  team_a: string;
  team_b: string;
  status: string;
  current_innings: number;
  innings_scores: BackendInningsScore[];
}

export interface BackendPredictionItem {
  id: number;
  user_id: number;
  match_id: string;
  innings: number;
  over_number: number;
  bucket: '0-5' | '6-10' | '11+';
  points: number | null;
  created_at: string;
  evaluated_at: string | null;
}

export interface BackendLeaderboardRow {
  rank: number;
  user_name: string;
  total_points: number;
  total_predictions: number;
  correct_predictions: number;
}

export interface BackendChatItem {
  id: number;
  match_id: string;
  sender: string;
  text: string;
  moderation_status: string;
  created_at: string;
}

export function mapBackendMatchToSummary(
  item: BackendMatchItem,
  index = 0,
): MatchSummary {
  const inn1 = item.innings_scores.find((s) => s.innings === 1);
  const inn2 = item.innings_scores.find((s) => s.innings === 2);
  const activeScore =
    item.innings_scores.find((s) => s.innings === item.current_innings) ?? inn1;

  const status: MatchStatus =
    item.status === 'upcoming' || item.status === 'completed'
      ? item.status
      : 'live';

  return {
    id: item.id,
    format: 'T20I',
    status,
    series: item.name,
    venue: 'Live Broadcast Arena',
    city: 'Match Centre',
    statusNote: activeScore
      ? `Innings ${item.current_innings} · ${activeScore.total_runs}/${activeScore.wickets} (${activeScore.overs} ov) · RR ${activeScore.run_rate.toFixed(2)}`
      : `${item.team_a} vs ${item.team_b} · Live`,
    startTimeLabel: status === 'live' ? 'LIVE NOW' : status.toUpperCase(),
    isFeatured: index === 0,
    home: {
      code: item.team_a,
      name: item.team_a,
      shortName: item.team_a,
      accentHex: '#1D4ED8',
      score: inn1?.total_runs ?? 0,
      wickets: inn1?.wickets ?? 0,
      overs: inn1?.overs ?? '0.0',
      runRate: inn1?.run_rate ?? 0,
    },
    away: {
      code: item.team_b,
      name: item.team_b,
      shortName: item.team_b,
      accentHex: '#0F766E',
      score: inn2?.total_runs ?? inn1?.total_runs ?? 0,
      wickets: inn2?.wickets ?? inn1?.wickets ?? 0,
      overs: inn2?.overs ?? inn1?.overs ?? '0.0',
      runRate: inn2?.run_rate ?? inn1?.run_rate ?? 0,
      target: inn2 && inn1 ? inn1.total_runs + 1 : undefined,
    },
  };
}

export const matchService = {
  async getMatches(): Promise<MatchSummary[]> {
    if (IS_LIVE_API_ENABLED && getStoredToken()) {
      try {
        const { data } = await apiClient.get<{ matches?: BackendMatchItem[] } | MatchSummary[]>(
          '/matches',
        );
        if (Array.isArray(data)) {
          return data;
        }
        if (data && Array.isArray(data.matches) && data.matches.length > 0) {
          return data.matches.map((item, idx) => mapBackendMatchToSummary(item, idx));
        }
      } catch {
        // Fall back to local fixtures if unauthenticated or backend unreachable
      }
    }
    await delay(120);
    return DEMO_MATCH_SUMMARIES;
  },

  async getMatchDetail(matchId: string): Promise<MatchDetail | null> {
    if (IS_LIVE_API_ENABLED && getStoredToken()) {
      try {
        const { data } = await apiClient.get<{ matches?: BackendMatchItem[] }>('/matches');
        const found = data.matches?.find((m) => m.id === matchId) ?? data.matches?.[0];
        if (found) {
          const summary = mapBackendMatchToSummary(found, 0);
          const template = DEMO_MATCH_DETAILS['ind-aus-3rd-t20'];
          const { data: ballsRes } = await apiClient.get<{
            balls: import('./offlineDb').CachedBallRecord[];
          }>(`/matches/${found.id}/balls`, { params: { since: 0 } });
          const recent = ballsRes.balls.slice(-12).map((b) =>
            b.wicket
              ? 'W'
              : b.extra_type === 'wide'
                ? 'Wd'
                : b.extra_type === 'no_ball'
                  ? 'Nb'
                  : (String(Math.min(6, b.runs_batter)) as '0' | '1' | '2' | '3' | '4' | '6'),
          );
          return {
            ...template,
            ...summary,
            currentInningsLabel: `Innings ${found.current_innings}`,
            recentBalls: recent.length > 0 ? recent : template.recentBalls,
            commentary: [...ballsRes.balls].reverse().slice(0, 30).map((b) => ({
              id: String(b.id),
              over: `${b.over_number}.${b.ball_number}`,
              bowler: b.bowler,
              batter: b.batter,
              runs: b.total_runs,
              outcome: b.wicket ? 'W' : (String(Math.min(6, b.runs_batter)) as '0' | '1' | '2' | '3' | '4' | '6'),
              description: b.ai_commentary || b.commentary,
              timestamp: new Date(b.created_at).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              }),
              isKeyMoment: b.wicket || b.runs_batter >= 4,
            })),
          };
        }
      } catch {
        // Fall back to demo detail on 401/network error
      }
    }
    await delay(120);
    return DEMO_MATCH_DETAILS[matchId] ?? DEMO_MATCH_DETAILS['ind-aus-3rd-t20'] ?? null;
  },

  async getPredictionHistory(): Promise<PredictionRecord[]> {
    if (IS_LIVE_API_ENABLED) {
      const { data } = await apiClient.get<PredictionRecord[]>('/predictions/me');
      return data;
    }
    await delay(100);
    return DEMO_PREDICTION_HISTORY;
  },

  async getLeaderboard(): Promise<LeaderboardEntry[]> {
    if (IS_LIVE_API_ENABLED) {
      const { data } = await apiClient.get<LeaderboardEntry[]>('/leaderboard');
      return data;
    }
    await delay(100);
    return DEMO_LEADERBOARD;
  },

  async getChatMessages(roomId: string): Promise<ChatMessage[]> {
    if (IS_LIVE_API_ENABLED) {
      const { data } = await apiClient.get<ChatMessage[]>(`/chat/${roomId}`);
      return data;
    }
    await delay(100);
    return DEMO_CHAT_MESSAGES.filter((msg) => msg.roomId === roomId || roomId === 'ind-aus-3rd-t20');
  },

  async getLiveMatches(): Promise<BackendMatchItem[]> {
    const { data } = await apiClient.get<{ matches: BackendMatchItem[] }>('/matches');
    return data.matches;
  },

  async getMatchBallsSince(
    matchId: string,
    sinceSeq = 0,
  ): Promise<import('./offlineDb').CachedBallRecord[]> {
    const { data } = await apiClient.get<{
      balls: import('./offlineDb').CachedBallRecord[];
    }>(`/matches/${matchId}/balls`, { params: { since: sinceSeq } });
    return data.balls;
  },

  async getMyPredictions(matchId: string): Promise<BackendPredictionItem[]> {
    const { data } = await apiClient.get<BackendPredictionItem[]>(
      `/matches/${matchId}/predictions/me`,
    );
    return data;
  },

  async submitPrediction(
    matchId: string,
    payload: { innings: number; over: number; bucket: '0-5' | '6-10' | '11+' },
  ): Promise<BackendPredictionItem> {
    const { data } = await apiClient.post<BackendPredictionItem>(
      `/matches/${matchId}/predictions`,
      payload,
    );
    return data;
  },

  async getMatchLeaderboard(matchId: string): Promise<BackendLeaderboardRow[]> {
    const { data } = await apiClient.get<{
      match_id: string;
      leaderboard: BackendLeaderboardRow[];
    }>(`/matches/${matchId}/leaderboard`);
    return data.leaderboard;
  },

  async getMatchChat(
    matchId: string,
    limit = 30,
    cursor?: number,
  ): Promise<{
    messages: BackendChatItem[];
    next_cursor: number | null;
    has_more: boolean;
  }> {
    const params: Record<string, number> = { limit };
    if (cursor !== undefined) params.cursor = cursor;
    const { data } = await apiClient.get<{
      match_id: string;
      messages: BackendChatItem[];
      next_cursor: number | null;
      has_more: boolean;
    }>(`/matches/${matchId}/chat`, { params });
    return data;
  },

  async postMatchChat(matchId: string, text: string): Promise<BackendChatItem> {
    const { data } = await apiClient.post<BackendChatItem>(
      `/matches/${matchId}/chat`,
      { text },
    );
    return data;
  },

  async deleteMatchChat(matchId: string, messageId: number): Promise<void> {
    await apiClient.delete(`/matches/${matchId}/chat/${messageId}`);
  },

  async triggerSimulator(matchId: string, deliveries = 1): Promise<void> {
    await apiClient.post(`/matches/${matchId}/simulate`, {
      deliveries,
      start_background: false,
    });
  },

  async askMatch(
    matchId: string,
    question: string,
  ): Promise<{ answer: string; source: string }> {
    const { data } = await apiClient.post<{
      answer: string;
      source: string;
    }>(`/matches/${matchId}/ask`, { question });
    return data;
  },
};
