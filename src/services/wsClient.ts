import { getStoredToken } from './apiClient';

export interface WsBallEvent {
  type: 'ball';
  seq: number;
  match_id: string;
  innings: number;
  over_number: number;
  ball_number: number;
  runs_batter: number;
  extras: number;
  total_runs: number;
  wicket: boolean;
}

export interface WsPredictionLockedEvent {
  type: 'prediction_locked';
  match_id: string;
  innings: number;
  over_number: number;
}

export interface WsPredictionEvaluatedEvent {
  type: 'prediction_evaluated';
  match_id: string;
  innings: number;
  over_number: number;
  actual_runs: number;
  actual_bucket: string;
  evaluated_count: number;
}

export interface WsLeaderboardUpdatedEvent {
  type: 'leaderboard_updated';
  match_id: string;
  leaderboard: Array<{
    rank: number;
    user_name: string;
    total_points: number;
    total_predictions: number;
    correct_predictions: number;
  }>;
}

export interface WsChatMessageEvent {
  type: 'chat_message';
  message: {
    id: number;
    match_id: string;
    sender: string;
    text: string;
    created_at: string;
  };
}

export interface WsChatMessageDeletedEvent {
  type: 'chat_message_deleted';
  match_id: string;
  message_id: number;
}

export interface WsPredictionSubmittedEvent {
  type: 'prediction_submitted';
  match_id: string;
  innings: number;
  over_number: number;
}

export type MatchSocketEvent =
  | WsBallEvent
  | WsPredictionSubmittedEvent
  | WsPredictionLockedEvent
  | WsPredictionEvaluatedEvent
  | WsLeaderboardUpdatedEvent
  | WsChatMessageEvent
  | WsChatMessageDeletedEvent;

function resolveWsBaseUrl(): string {
  const explicit = import.meta.env.VITE_WS_BASE_URL?.trim();
  if (explicit) return explicit.replace(/\/+$/, '');

  const apiUrl =
    import.meta.env.VITE_API_BASE_URL?.trim() || 'http://localhost:8001/api';
  try {
    const parsed = new URL(apiUrl);
    const protocol = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${protocol}//${parsed.host}`;
  } catch {
    return 'ws://localhost:8001';
  }
}

/**
 * WebSocket client with automatic exponential-backoff reconnection and
 * `since={seq}` missed-ball recovery matching the FastAPI `/ws` endpoint.
 */
export class MatchWebSocketClient {
  private readonly baseUrl: string;

  constructor(baseUrl = resolveWsBaseUrl()) {
    this.baseUrl = baseUrl;
  }

  connect(
    matchId: string,
    onEvent: (event: MatchSocketEvent) => void,
    options?: {
      initialSeq?: number;
      onStatusChange?: (status: 'connecting' | 'open' | 'reconnecting' | 'closed') => void;
    },
  ): () => void {
    let closedByClient = false;
    let socket: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let lastSeq = options?.initialSeq ?? 0;
    let attempt = 0;

    const openSocket = () => {
      if (closedByClient) return;
      const token = getStoredToken();
      if (!token) {
        options?.onStatusChange?.('closed');
        return;
      }

      options?.onStatusChange?.(attempt === 0 ? 'connecting' : 'reconnecting');
      const url = `${this.baseUrl}/ws?matchId=${encodeURIComponent(matchId)}&since=${lastSeq}&token=${encodeURIComponent(token)}`;
      socket = new WebSocket(url);

      socket.onopen = () => {
        attempt = 0;
        options?.onStatusChange?.('open');
      };

      socket.onmessage = (message) => {
        try {
          const parsed = JSON.parse(message.data) as MatchSocketEvent;
          if (parsed.type === 'ball' && typeof parsed.seq === 'number') {
            lastSeq = Math.max(lastSeq, parsed.seq);
          }
          onEvent(parsed);
        } catch {
          // Ignore malformed payloads
        }
      };

      socket.onclose = () => {
        if (closedByClient) {
          options?.onStatusChange?.('closed');
          return;
        }
        attempt += 1;
        const delayMs = Math.min(10000, 1000 * 2 ** Math.min(attempt - 1, 3));
        options?.onStatusChange?.('reconnecting');
        reconnectTimer = window.setTimeout(openSocket, delayMs);
      };
    };

    openSocket();

    return () => {
      closedByClient = true;
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
      }
      socket?.close();
    };
  }
}

export const matchWsClient = new MatchWebSocketClient();
