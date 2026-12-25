export type MatchStatus = 'live' | 'upcoming' | 'completed';
export type MatchFormat = 'T20I' | 'ODI' | 'TEST' | 'W-T20I';

export interface TeamInfo {
  code: string;
  name: string;
  shortName: string;
  accentHex: string;
  score?: number;
  wickets?: number;
  overs?: string;
  runRate?: number;
  target?: number;
}

export interface BattingEntry {
  id: string;
  name: string;
  role: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  dismissal: string;
  isOnStrike?: boolean;
  isNotOut?: boolean;
}

export interface BowlingEntry {
  id: string;
  name: string;
  style: string;
  overs: string;
  maidens: number;
  runs: number;
  wickets: number;
  economy: number;
  dots: number;
  isCurrent?: boolean;
}

export type BallOutcome = '0' | '1' | '2' | '3' | '4' | '6' | 'W' | 'Wd' | 'Nb';

export interface CommentaryBall {
  id: string;
  over: string;
  bowler: string;
  batter: string;
  runs: number;
  outcome: BallOutcome;
  description: string;
  timestamp: string;
  isKeyMoment?: boolean;
  speedKmh?: number;
}

export interface AiCommentaryNote {
  id: string;
  overRange: string;
  headline: string;
  summary: string;
  tacticalTag: string;
  generatedAt: string;
}

export interface OverProgressPoint {
  over: number;
  teamA: number;
  teamB?: number;
  runRate: number;
  wicket?: boolean;
}

export interface MatchInfoMeta {
  series: string;
  matchNumber: string;
  venue: string;
  city: string;
  date: string;
  startTime: string;
  toss: string;
  umpires: string;
  pitchReport: string;
  weather: string;
}

export interface MatchSummary {
  id: string;
  format: MatchFormat;
  status: MatchStatus;
  series: string;
  venue: string;
  city: string;
  statusNote: string;
  home: TeamInfo;
  away: TeamInfo;
  startTimeLabel: string;
  isFeatured?: boolean;
  bannerImage?: string;
}

export interface MatchDetail extends MatchSummary {
  currentInningsLabel: string;
  requiredRunRate?: number;
  partnership: {
    runs: number;
    balls: number;
    batters: string;
  };
  lastFiveOvers: string;
  winProbability: {
    home: number;
    away: number;
  };
  recentBalls: BallOutcome[];
  battingCard: BattingEntry[];
  bowlingCard: BowlingEntry[];
  commentary: CommentaryBall[];
  aiCommentary: AiCommentaryNote[];
  overProgress: OverProgressPoint[];
  meta: MatchInfoMeta;
  fallOfWickets: Array<{ score: string; player: string; over: string }>;
}

export interface PlayerSpotlight {
  id: string;
  name: string;
  teamCode: string;
  role: string;
  formatLabel: string;
  statPrimary: string;
  statPrimaryLabel: string;
  statSecondary: string;
  statTertiary: string;
  contextNote: string;
  imageUrl: string;
  matchId: string;
}

export type PredictionBucket = '0-5' | '6-10' | '11+';

export type PredictionStatus = 'won' | 'lost' | 'pending' | 'locked';

export interface PredictionRecord {
  id: string;
  matchId: string;
  matchLabel: string;
  overNumber: number;
  bucket: PredictionBucket;
  actualRuns?: number;
  pointsEarned: number;
  status: PredictionStatus;
  submittedAt: string;
}

export interface LeaderboardEntry {
  rank: number;
  id: string;
  displayName: string;
  handle: string;
  points: number;
  accuracy: number;
  streak: number;
  totalPredictions: number;
  isCurrentUser?: boolean;
  region: string;
}

export interface ChatMessage {
  id: string;
  roomId: string;
  authorName: string;
  authorHandle: string;
  isCurrentUser?: boolean;
  isModerator?: boolean;
  teamSupport?: string;
  text: string;
  timestamp: string;
  likes: number;
  likedByUser?: boolean;
}

export interface AskMatchMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  status?: 'ok' | 'error' | 'unsupported';
  sources?: string[];
  isDemoResponse?: boolean;
}

export type UserRole = 'fan' | 'admin';

export interface AuthUser {
  id: number | string;
  name: string;
  email: string;
  role: UserRole;
  handle?: string;
  favoriteTeam?: string;
  joinedDate?: string;
}

export interface AuthResponse {
  token: string;
  user: AuthUser;
}
