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
  MatchSummary,
  PredictionRecord,
} from '../types';
import { apiClient, IS_LIVE_API_ENABLED } from './apiClient';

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

export const matchService = {
  async getMatches(): Promise<MatchSummary[]> {
    if (IS_LIVE_API_ENABLED) {
      const { data } = await apiClient.get<MatchSummary[]>('/matches');
      return data;
    }
    await delay(120);
    return DEMO_MATCH_SUMMARIES;
  },

  async getMatchDetail(matchId: string): Promise<MatchDetail | null> {
    if (IS_LIVE_API_ENABLED) {
      const { data } = await apiClient.get<MatchDetail>(`/matches/${matchId}`);
      return data;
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
