import { Link } from 'react-router-dom';

export function Footer() {
  return (
    <footer className="border-t border-kb-border bg-kb-secondary mt-16 pb-20 md:pb-8">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-5">
          <Link to="/" className="font-display text-sm font-extrabold tracking-[-0.02em] text-kb-text whitespace-nowrap">
            KRIKBUZZ <span className="text-kb-muted font-medium text-xs tracking-wider">LIVE</span>
          </Link>
          <span className="hidden sm:inline text-kb-border" aria-hidden="true">|</span>
          <p className="text-xs text-kb-muted">
            Simulated demonstration match data · Architected for live REST and WebSocket feeds.
          </p>
        </div>

        <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-kb-muted">
          <Link to="/" className="hover:text-kb-text transition-colors whitespace-nowrap">Matches</Link>
          <Link to="/match/ind-aus-3rd-t20" className="hover:text-kb-text transition-colors whitespace-nowrap">Match Centre</Link>
          <Link to="/predictions" className="hover:text-kb-text transition-colors whitespace-nowrap">Predictions</Link>
          <Link to="/leaderboard" className="hover:text-kb-text transition-colors whitespace-nowrap">Leaderboard</Link>
          <Link to="/chat" className="hover:text-kb-text transition-colors whitespace-nowrap">Fan Chat</Link>
          <Link to="/ask" className="hover:text-kb-text transition-colors whitespace-nowrap">Ask Match</Link>
        </nav>
      </div>
    </footer>
  );
}
