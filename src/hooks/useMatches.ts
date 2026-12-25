import { useQuery } from '@tanstack/react-query';
import { matchService } from '../services/matchService';

export function useMatches() {
  return useQuery({
    queryKey: ['matches'],
    queryFn: () => matchService.getMatches(),
    staleTime: 30_000,
  });
}

export function useMatchDetail(matchId: string) {
  return useQuery({
    queryKey: ['match', matchId],
    queryFn: () => matchService.getMatchDetail(matchId),
    staleTime: 15_000,
    enabled: Boolean(matchId),
  });
}

export function usePredictionHistory() {
  return useQuery({
    queryKey: ['predictions', 'history'],
    queryFn: () => matchService.getPredictionHistory(),
    staleTime: 30_000,
  });
}

export function useLeaderboard() {
  return useQuery({
    queryKey: ['leaderboard'],
    queryFn: () => matchService.getLeaderboard(),
    staleTime: 60_000,
  });
}

export function useChatMessages(roomId: string) {
  return useQuery({
    queryKey: ['chat', roomId],
    queryFn: () => matchService.getChatMessages(roomId),
    staleTime: 10_000,
  });
}
