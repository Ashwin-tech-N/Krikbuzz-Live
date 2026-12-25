import type {
  AskMatchMessage,
  ChatMessage,
  LeaderboardEntry,
  PredictionRecord,
} from '../types';

export const DEMO_PREDICTION_HISTORY: PredictionRecord[] = [
  {
    id: 'pred-1',
    matchId: 'ind-aus-3rd-t20',
    matchLabel: 'AUS vs IND · 3rd T20I',
    overNumber: 16,
    bucket: '11+',
    actualRuns: 10,
    pointsEarned: 0,
    status: 'lost',
    submittedAt: '10m ago',
  },
  {
    id: 'pred-2',
    matchId: 'ind-aus-3rd-t20',
    matchLabel: 'AUS vs IND · 3rd T20I',
    overNumber: 15,
    bucket: '11+',
    actualRuns: 13,
    pointsEarned: 45,
    status: 'won',
    submittedAt: '16m ago',
  },
  {
    id: 'pred-3',
    matchId: 'ind-aus-3rd-t20',
    matchLabel: 'AUS vs IND · 3rd T20I',
    overNumber: 14,
    bucket: '6-10',
    actualRuns: 11,
    pointsEarned: 0,
    status: 'lost',
    submittedAt: '22m ago',
  },
  {
    id: 'pred-4',
    matchId: 'ind-aus-3rd-t20',
    matchLabel: 'AUS vs IND · 3rd T20I',
    overNumber: 13,
    bucket: '6-10',
    actualRuns: 9,
    pointsEarned: 25,
    status: 'won',
    submittedAt: '27m ago',
  },
  {
    id: 'pred-5',
    matchId: 'ind-aus-3rd-t20',
    matchLabel: 'AUS vs IND · 3rd T20I',
    overNumber: 12,
    bucket: '0-5',
    actualRuns: 4,
    pointsEarned: 30,
    status: 'won',
    submittedAt: '33m ago',
  },
];

export const DEMO_LEADERBOARD: LeaderboardEntry[] = [
  {
    rank: 1,
    id: 'u-1',
    displayName: 'Vikram Menon',
    handle: '@vikram_cricket',
    points: 1840,
    accuracy: 71.4,
    streak: 6,
    totalPredictions: 63,
    region: 'Bengaluru',
  },
  {
    rank: 2,
    id: 'u-2',
    displayName: 'Hannah Gallagher',
    handle: '@hannahmcg',
    points: 1795,
    accuracy: 68.9,
    streak: 4,
    totalPredictions: 61,
    region: 'Melbourne',
  },
  {
    rank: 3,
    id: 'u-3',
    displayName: 'Aarav Kulkarni',
    handle: '@aarav_reads',
    points: 1720,
    accuracy: 66.2,
    streak: 5,
    totalPredictions: 65,
    region: 'Pune',
  },
  {
    rank: 4,
    id: 'u-4',
    displayName: 'Sana Tariq',
    handle: '@sanatariq',
    points: 1655,
    accuracy: 64.0,
    streak: 2,
    totalPredictions: 58,
    region: 'Lahore',
  },
  {
    rank: 5,
    id: 'u-5',
    displayName: 'Daniel Brooks',
    handle: '@dbrooks_york',
    points: 1610,
    accuracy: 62.5,
    streak: 3,
    totalPredictions: 56,
    region: 'Leeds',
  },
  {
    rank: 6,
    id: 'u-6',
    displayName: 'Meera Iyer',
    handle: '@meerastats',
    points: 1580,
    accuracy: 63.3,
    streak: 1,
    totalPredictions: 52,
    region: 'Chennai',
  },
  {
    rank: 7,
    id: 'u-7',
    displayName: 'Kieran Patel',
    handle: '@kieranp_live',
    points: 1525,
    accuracy: 60.0,
    streak: 0,
    totalPredictions: 55,
    region: 'London',
  },
  {
    rank: 8,
    id: 'u-8',
    displayName: 'You (Demo Guest)',
    handle: '@match_reader',
    points: 1490,
    accuracy: 61.8,
    streak: 3,
    totalPredictions: 50,
    isCurrentUser: true,
    region: 'Global',
  },
  {
    rank: 9,
    id: 'u-9',
    displayName: 'Toby Walsh',
    handle: '@tobyw_nz',
    points: 1435,
    accuracy: 58.6,
    streak: 2,
    totalPredictions: 48,
    region: 'Wellington',
  },
  {
    rank: 10,
    id: 'u-10',
    displayName: 'Nisha Rao',
    handle: '@nisharao_cric',
    points: 1390,
    accuracy: 56.9,
    streak: 1,
    totalPredictions: 51,
    region: 'Hyderabad',
  },
];

export const DEMO_CHAT_MESSAGES: ChatMessage[] = [
  {
    id: 'm-1',
    roomId: 'ind-aus-3rd-t20',
    authorName: 'Vikram Menon',
    authorHandle: '@vikram_cricket',
    teamSupport: 'IND',
    text: 'That 15th over from Abbott completely swung the chase. Verma is picking the slower length so early tonight.',
    timestamp: '20:42',
    likes: 14,
  },
  {
    id: 'm-2',
    roomId: 'ind-aus-3rd-t20',
    authorName: 'Hannah Gallagher',
    authorHandle: '@hannahmcg',
    teamSupport: 'AUS',
    text: 'Australia really needed one more over from Nathan Ellis at the death. Finishing him at over 14 leaves them thin.',
    timestamp: '20:43',
    likes: 9,
  },
  {
    id: 'm-3',
    roomId: 'ind-aus-3rd-t20',
    authorName: 'Match Desk',
    authorHandle: '@krikbuzz_desk',
    isModerator: true,
    text: 'Over 17 predictions are now open. Lock in 0–5, 6–10, or 11+ before the first delivery is bowled.',
    timestamp: '20:44',
    likes: 6,
  },
  {
    id: 'm-4',
    roomId: 'ind-aus-3rd-t20',
    authorName: 'Aarav Kulkarni',
    authorHandle: '@aarav_reads',
    teamSupport: 'IND',
    text: '38 off 22 with 6 wickets in hand looks comfortable on paper, though Meredith hitting 144 km/h hard length is still tricky at the G.',
    timestamp: '20:45',
    likes: 11,
  },
  {
    id: 'm-5',
    roomId: 'ind-aus-3rd-t20',
    authorName: 'Sana Tariq',
    authorHandle: '@sanatariq',
    teamSupport: 'IND',
    text: 'Two quiet balls from Meredith and the required rate jumps straight past 11. Smart single from Verma to rotate strike.',
    timestamp: '20:46',
    likes: 7,
  },
];

export const SUGGESTED_MATCH_QUESTIONS: string[] = [
  'What is the current required run rate and chase equation?',
  'Which bowler has been most economical so far?',
  'How has the Verma and Patel partnership shifted momentum?',
  'Who are the remaining bowlers Australia can use at the death?',
];

export const INITIAL_ASK_MATCH_MESSAGES: AskMatchMessage[] = [
  {
    id: 'ask-init',
    role: 'assistant',
    content:
      'Welcome to Ask the Match. I am running in demonstration mode using the loaded scorecard for AUS vs IND (3rd T20I, Demo Fixture). Once the backend API is connected, responses will stream directly from live match telemetry.',
    timestamp: 'Ready',
    status: 'ok',
    isDemoResponse: true,
    sources: ['Demo scorecard · 16.2 overs', 'Ball-by-ball log'],
  },
];

export function buildDemoMatchAnswer(question: string): {
  content: string;
  status: 'ok' | 'unsupported';
  sources: string[];
} {
  const q = question.toLowerCase();

  if (q.includes('weather tomorrow') || q.includes('flight') || q.includes('stock') || q.includes('recipe')) {
    return {
      content:
        'I can only answer questions grounded in the active cricket match context (scorecard, bowling spells, partnerships, and pitch notes). Try asking about run rates, key partnerships, or bowling spells.',
      status: 'unsupported',
      sources: ['Scope guard · Active match only'],
    };
  }

  if (q.includes('required') || q.includes('equation') || q.includes('run rate') || q.includes('need')) {
    return {
      content:
        'India are currently 147/4 after 16.2 overs chasing 185. They need 38 runs from 22 deliveries, giving a required run rate of 10.36 compared to their current run rate of 9.00. In the last 5 overs, India have added 56/1 (11.20 RPO).',
      status: 'ok',
      sources: ['Scorecard · 16.2 overs', 'Chase tracker'],
    };
  }

  if (q.includes('bowler') || q.includes('econom') || q.includes('ellis') || q.includes('meredith')) {
    return {
      content:
        'Nathan Ellis has been the standout economical bowler in this demo innings with figures of 1/26 in 4.0 overs (6.50 economy, 11 dot balls). Riley Meredith leads the wickets column with 2/31 in 3.2 overs at 9.30 economy.',
      status: 'ok',
      sources: ['Bowling figures · 2nd Innings'],
    };
  }

  if (q.includes('partnership') || q.includes('verma') || q.includes('patel') || q.includes('momentum')) {
    return {
      content:
        'K. Verma (58* off 33 balls) and D. Patel (29* off 18 balls) have added 54 runs off just 29 deliveries for the 5th wicket. Over 15 (13 runs) and the opening boundary of over 16 have reduced the pressure significantly after the fall of A. Sharma at 93/4.',
      status: 'ok',
      sources: ['Partnership tracker', 'Commentary log · Overs 12–16'],
    };
  }

  if (q.includes('remaining') || q.includes('death') || q.includes('overs left')) {
    return {
      content:
        'Both Nathan Ellis (4.0 ov) and Adam Zampa (4.0 ov) have completed their quotas. Australia have 4 balls left from Riley Meredith (3.2 ov), 1 over from Cameron Abbott (3.0 ov), and 2 overs available from Mitchell Marsh (2.0 ov) to cover the final 3.4 overs.',
      status: 'ok',
      sources: ['Bowling quota summary'],
    };
  }

  return {
    content:
      'Based on the demo scorecard for AUS vs IND (3rd T20I), India are 147/4 after 16.2 overs pursuing 185. K. Verma (58*) and D. Patel (29*) are unbeaten at the crease with 38 runs needed from 22 balls. For live model-generated breakdowns, connect the FastAPI match assistant endpoint.',
    status: 'ok',
    sources: ['Demo scorecard · AUS vs IND'],
  };
}
