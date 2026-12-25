import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Loader2, Send } from 'lucide-react';
import { extractApiErrorMessage } from '../services/apiClient';
import { matchService, type BackendMatchItem } from '../services/matchService';
import type { AskMatchMessage } from '../types';
import { cn, formatTimeNow } from '../utils/formatters';

const SUGGESTED_LIVE_QUESTIONS = [
  'What is the current score and run rate?',
  'How many runs are needed to win?',
  'Which wickets have fallen so far?',
  'What happened in the most recent deliveries?',
];

export function AskMatchPage() {
  const matchId = 'demo';
  const [liveMatch, setLiveMatch] = useState<BackendMatchItem | null>(null);
  const [messages, setMessages] = useState<AskMatchMessage[]>([
    {
      id: 'ask-welcome',
      role: 'assistant',
      content:
        'Ask any question about the live match. Answers are calculated directly from persisted match data.',
      sources: ['Live Match Data'],
      timestamp: formatTimeNow(),
    },
  ]);
  const [question, setQuestion] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    matchService
      .getLiveMatches()
      .then((matches) => {
        if (!active) return;
        const found = matches.find((m) => m.id === matchId) ?? matches[0] ?? null;
        setLiveMatch(found);
      })
      .catch(() => {
        // Non-blocking: sidebar shows fallback status until a query is made
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length, isLoading]);

  const currentScore =
    liveMatch?.innings_scores.find((s) => s.innings === liveMatch.current_innings) ??
    liveMatch?.innings_scores[0] ??
    null;

  const submitQuestion = async (rawQuestion: string) => {
    const trimmed = rawQuestion.trim();
    if (!trimmed || isLoading) return;

    setErrorMsg(null);
    setMessages((prev) => [
      ...prev,
      {
        id: `ask-u-${Date.now()}`,
        role: 'user',
        content: trimmed,
        timestamp: formatTimeNow(),
      },
    ]);
    setQuestion('');
    setIsLoading(true);

    try {
      const response = await matchService.askMatch(matchId, trimmed);
      const sourceLabel =
        response.source === 'live_match_data' ? 'Live Match Data' : response.source;
      setMessages((prev) => [
        ...prev,
        {
          id: `ask-a-${Date.now()}`,
          role: 'assistant',
          content: response.answer,
          status: 'ok',
          sources: [sourceLabel],
          isDemoResponse: false,
          timestamp: formatTimeNow(),
        },
      ]);
    } catch (err) {
      setErrorMsg(
        extractApiErrorMessage(
          err,
          'Unable to generate an answer right now. Please try again.',
        ),
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleFormSubmit = (event: FormEvent) => {
    event.preventDefault();
    void submitQuestion(question);
  };

  return (
    <div className="w-full bg-kb-bg">
      <div className="w-full bg-kb-secondary border-b border-kb-border">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <p className="kb-kicker text-kb-accent-text">
              Match desk analyst · Live match data
            </p>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-kb-text">
              Ask the Match
            </h1>
          </div>
          <Link
            to="/match/ind-aus-3rd-t20"
            className="font-mono text-[11px] uppercase tracking-[0.08em] text-kb-muted hover:text-kb-text whitespace-nowrap"
          >
            Back to match centre →
          </Link>
        </div>
      </div>

      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 grid grid-cols-1 lg:grid-cols-12 gap-10 py-8 lg:py-10 items-start">
        <aside className="lg:col-span-4 space-y-8 lg:pr-8 lg:border-r lg:border-kb-border">
          <div className="space-y-4">
            <p className="kb-kicker">Live match context</p>
            <div className="space-y-2 tabular-score">
              <p className="text-sm font-semibold text-kb-text">
                {liveMatch ? liveMatch.name : 'IND vs AUS · Live Match'}
              </p>
              <div className="flex items-baseline justify-between border-y border-kb-border py-3">
                <span className="font-display text-lg font-bold text-kb-text">
                  {liveMatch
                    ? `${liveMatch.team_a} ${currentScore ? `${currentScore.total_runs}/${currentScore.wickets}` : '0/0'}`
                    : 'Awaiting telemetry'}
                </span>
                <span className="font-mono text-xs text-kb-muted">
                  {currentScore ? `${currentScore.overs} ov` : '0.0 ov'}
                </span>
              </div>
              <p className="text-xs text-kb-muted">
                {liveMatch
                  ? `Status: ${liveMatch.status.toUpperCase()} · Innings ${liveMatch.current_innings}`
                  : 'Connected to live FastAPI match telemetry.'}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4 pt-2 tabular-score">
              <div>
                <p className="kb-kicker">Current RR</p>
                <p className="font-display text-xl font-bold text-kb-text mt-0.5">
                  {currentScore ? currentScore.run_rate.toFixed(2) : '0.00'}
                </p>
              </div>
              <div>
                <p className="kb-kicker">Legal balls</p>
                <p className="font-display text-xl font-bold text-kb-accent-text mt-0.5">
                  {currentScore ? currentScore.legal_balls : 0}
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-3 border-t border-kb-border pt-6">
            <p className="kb-kicker">Suggested queries</p>
            <div className="divide-y divide-kb-border-subtle">
              {SUGGESTED_LIVE_QUESTIONS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={isLoading}
                  onClick={() => void submitQuestion(prompt)}
                  className="w-full py-3 text-left text-xs font-medium text-kb-body hover:text-kb-accent-text transition-colors disabled:opacity-50"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        </aside>

        <section
          aria-label="Match analyst conversation"
          className="lg:col-span-8 flex flex-col min-h-[460px]"
        >
          <div className="flex-1 divide-y divide-kb-border-subtle max-h-[58dvh] overflow-y-auto pr-1">
            {messages.map((msg) => (
              <article key={msg.id} className="py-5 first:pt-0 space-y-2">
                <div className="flex flex-wrap items-center gap-2.5 text-[11px] font-mono uppercase tracking-[0.06em]">
                  <span
                    className={cn(
                      'font-semibold',
                      msg.role === 'user' ? 'text-kb-text' : 'text-kb-accent-text',
                    )}
                  >
                    {msg.role === 'user' ? 'Your query' : 'Match desk'}
                  </span>
                  <span className="text-kb-muted ml-auto">{msg.timestamp}</span>
                </div>

                {msg.status === 'unsupported' ? (
                  <div className="flex items-start gap-2.5 text-sm text-kb-text leading-relaxed">
                    <AlertTriangle
                      className="w-4 h-4 shrink-0 mt-0.5 text-kb-live"
                      aria-hidden="true"
                    />
                    <p>{msg.content}</p>
                  </div>
                ) : (
                  <p className="text-[15px] text-kb-body leading-relaxed max-w-[74ch]">
                    {msg.content}
                  </p>
                )}

                {msg.sources && msg.sources.length > 0 ? (
                  <p className="font-mono text-[11px] text-kb-muted pt-1">
                    Source: {msg.sources.join(' · ')}
                  </p>
                ) : null}
              </article>
            ))}

            {isLoading ? (
              <div
                className="py-5 flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-kb-muted"
                aria-live="polite"
              >
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                Reviewing live match data...
              </div>
            ) : null}

            {errorMsg ? (
              <div
                role="alert"
                className="my-3 border-y border-kb-live/45 bg-kb-live/10 px-3.5 py-2.5 text-xs font-medium text-kb-live"
              >
                {errorMsg}
              </div>
            ) : null}
            <div ref={endRef} />
          </div>

          <form
            onSubmit={handleFormSubmit}
            className="mt-6 pt-4 border-t border-kb-border flex items-center gap-2.5"
          >
            <label htmlFor="ask-match-input" className="sr-only">
              Ask a question about the match
            </label>
            <input
              id="ask-match-input"
              type="text"
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder="Ask about score, required runs, wickets, or recent balls..."
              className="flex-1 min-w-0 min-h-[46px] px-4 rounded-sm border border-kb-border bg-kb-surface text-sm text-kb-text placeholder:text-kb-muted focus:outline-none focus:border-kb-accent"
            />
            <button
              type="submit"
              disabled={!question.trim() || isLoading}
              aria-label="Submit question"
              className="min-h-[46px] px-5 rounded-sm bg-kb-accent text-white text-xs font-semibold uppercase tracking-[0.06em] inline-flex items-center gap-2 hover:bg-kb-accent-hover disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
            >
              {isLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">Ask</span>
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
