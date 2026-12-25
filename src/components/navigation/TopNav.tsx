import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Bell, LogOut, Menu, Search, User, X } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { cn, getInitials } from '../../utils/formatters';
import { ThemeSwitcher } from '../common/ThemeSwitcher';
import { InstallAppButton } from '../pwa/InstallAppButton';
import { MatchSearchDialog } from './MatchSearchDialog';

const DESKTOP_NAV = [
  { to: '/', label: 'Matches', end: true },
  { to: '/match/ind-aus-3rd-t20', label: 'Match Centre' },
  { to: '/predictions', label: 'Predictions' },
  { to: '/leaderboard', label: 'Leaderboard' },
  { to: '/chat', label: 'Fan Chat' },
  { to: '/ask', label: 'Ask Match' },
];

export function TopNav() {
  const { user, isAuthenticated, signOut } = useAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    setDrawerOpen(false);
    setAccountOpen(false);
    setSearchOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen((prev) => !prev);
      }
      if (event.key === 'Escape') {
        setDrawerOpen(false);
        setAccountOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleSignOut = () => {
    signOut();
    setAccountOpen(false);
    setDrawerOpen(false);
    navigate('/');
  };

  return (
    <>
      <header className="sticky top-0 z-40 h-12 md:h-14 bg-kb-secondary/95 backdrop-blur-md border-b border-kb-border">
        <div className="max-w-[1440px] mx-auto h-full px-4 sm:px-6 lg:px-10 flex items-center justify-between gap-4 sm:gap-6">
          {/* Brand Wordmark */}
          <div className="flex items-center gap-8 min-w-0">
            <Link
              to="/"
              className="flex items-center gap-2 font-display text-[17px] md:text-[18px] font-extrabold tracking-[-0.03em] text-kb-text whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kb-accent rounded-sm"
            >
              <span aria-hidden="true" className="w-2 h-4 bg-kb-accent inline-block shrink-0" />
              <span>
                KRIKBUZZ<span className="text-kb-muted font-medium ml-1.5 text-[13px] tracking-[0.06em]">LIVE</span>
              </span>
            </Link>

            {/* Primary Navigation */}
            <nav
              aria-label="Primary navigation"
              className="hidden lg:flex items-center gap-6 text-[13px] font-medium"
            >
              {DESKTOP_NAV.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    cn(
                      'relative h-14 inline-flex items-center whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:text-kb-accent',
                      isActive ? 'text-kb-text' : 'text-kb-muted hover:text-kb-text',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      {item.label}
                      <span
                        aria-hidden="true"
                        className={cn(
                          'absolute left-0 right-0 bottom-0 h-[2px] bg-kb-accent transition-opacity duration-150',
                          isActive ? 'opacity-100' : 'opacity-0',
                        )}
                      />
                    </>
                  )}
                </NavLink>
              ))}
            </nav>
          </div>

          {/* Search Discovery, Theme Switcher, Auth Controls */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search matches and players"
              className="h-9 inline-flex items-center gap-2 px-2.5 sm:px-3 rounded-sm border border-kb-border bg-kb-secondary text-xs text-kb-muted hover:text-kb-text hover:border-kb-accent/50 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kb-accent"
            >
              <Search className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden xl:inline">Find match</span>
              <span className="hidden xl:inline font-mono text-[10px] text-kb-muted/80 border-l border-kb-border pl-2 ml-0.5">
                ⌘K
              </span>
            </button>

            <ThemeSwitcher className="hidden sm:inline-flex" />
            <Link
              to="/notifications"
              aria-label="Wicket push notifications"
              className="h-9 w-9 inline-flex items-center justify-center rounded-sm border border-kb-border bg-kb-secondary text-kb-muted hover:text-kb-text hover:border-kb-accent/50 transition-colors shrink-0"
            >
              <Bell className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
            <div className="hidden sm:inline-flex">
              <InstallAppButton compact />
            </div>

            {isAuthenticated && user ? (
              <div className="relative hidden md:block">
                <button
                  type="button"
                  onClick={() => setAccountOpen((open) => !open)}
                  aria-expanded={accountOpen}
                  aria-label="Open account menu"
                  className="h-9 inline-flex items-center gap-2 px-3 rounded-sm border border-kb-border bg-kb-surface text-xs font-semibold text-kb-text hover:bg-kb-elevated transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kb-accent"
                >
                  <span className="w-5 h-5 bg-kb-accent/15 text-kb-accent-text flex items-center justify-center text-[10px] font-mono font-semibold">
                    {getInitials(user.name)}
                  </span>
                  <span className="max-w-[100px] truncate">{user.name}</span>
                </button>
                {accountOpen ? (
                  <div className="absolute right-0 mt-1.5 w-56 rounded-sm border border-kb-border bg-kb-surface shadow-xl py-1 z-50">
                    <div className="px-4 py-2.5 border-b border-kb-border">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-kb-text truncate">{user.name}</p>
                        <span className="font-mono text-[10px] uppercase tracking-[0.06em] px-1.5 py-0.5 rounded-sm bg-kb-accent/15 text-kb-accent-text shrink-0">
                          {user.role}
                        </span>
                      </div>
                      <p className="text-[11px] text-kb-muted truncate mt-0.5">{user.email}</p>
                    </div>
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="w-full flex items-center gap-2 px-4 py-2.5 text-left text-xs font-medium text-kb-live hover:bg-kb-elevated transition-colors"
                    >
                      <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                      Sign out
                    </button>
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="hidden md:flex items-center gap-2">
                <Link
                  to="/login"
                  className="h-9 inline-flex items-center justify-center px-3 text-xs font-semibold text-kb-muted hover:text-kb-text transition-colors whitespace-nowrap shrink-0"
                >
                  Sign in
                </Link>
                <Link
                  to="/signup"
                  className="h-9 inline-flex items-center justify-center px-4 rounded-sm bg-kb-accent text-xs font-semibold text-white hover:bg-kb-accent-hover transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kb-accent"
                >
                  Join
                </Link>
              </div>
            )}

            <button
              type="button"
              onClick={() => setDrawerOpen((open) => !open)}
              aria-expanded={drawerOpen}
              aria-controls="mobile-nav-drawer"
              aria-label={drawerOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-sm text-kb-text hover:bg-kb-elevated transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kb-accent"
            >
              {drawerOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </header>

      <MatchSearchDialog open={searchOpen} onClose={() => setSearchOpen(false)} />

      {/* Mobile / Tablet Navigation Drawer */}
      {drawerOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <button
            type="button"
            aria-label="Dismiss menu backdrop"
            onClick={() => setDrawerOpen(false)}
            className="absolute inset-0 backdrop-blur-sm"
            style={{ backgroundColor: 'var(--kb-backdrop)' }}
          />
          <div
            id="mobile-nav-drawer"
            className="relative ml-auto w-[min(300px,86vw)] h-full bg-kb-secondary border-l border-kb-border flex flex-col justify-between p-5"
          >
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-kb-border">
                <span className="font-display text-base font-extrabold tracking-tight text-kb-text">
                  KRIKBUZZ <span className="text-kb-muted font-medium text-xs tracking-wider">LIVE</span>
                </span>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close menu"
                  className="w-10 h-10 -mr-2 flex items-center justify-center text-kb-muted hover:text-kb-text"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <nav className="mt-4 flex flex-col divide-y divide-kb-border-subtle" aria-label="Mobile drawer navigation">
                {[
                  { to: '/', label: 'Matches', end: true },
                  { to: '/match/ind-aus-3rd-t20', label: 'Live Match Centre' },
                  { to: '/predictions', label: 'Predictions' },
                  { to: '/leaderboard', label: 'Leaderboard' },
                  { to: '/chat', label: 'Fan Chat' },
                  { to: '/ask', label: 'Ask Match' },
                ].map((link) => (
                  <NavLink
                    key={link.to}
                    to={link.to}
                    end={link.end}
                    className={({ isActive }) =>
                      cn(
                        'min-h-[46px] flex items-center justify-between text-sm font-medium transition-colors',
                        isActive ? 'text-kb-accent' : 'text-kb-text hover:text-kb-accent',
                      )
                    }
                  >
                    {link.label}
                  </NavLink>
                ))}
              </nav>

              <div className="mt-6 pt-5 border-t border-kb-border space-y-2.5">
                <p className="kb-kicker">Appearance & App</p>
                <div className="flex flex-wrap items-center gap-2">
                  <ThemeSwitcher variant="labeled" />
                  <InstallAppButton />
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-kb-border space-y-2.5">
              {isAuthenticated && user ? (
                <>
                  <div className="flex items-center gap-3 py-1">
                    <span className="w-9 h-9 bg-kb-accent/15 text-kb-accent-text flex items-center justify-center text-xs font-mono font-bold shrink-0">
                      {getInitials(user.name)}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-kb-text truncate">{user.name}</p>
                      <p className="text-xs text-kb-muted truncate">
                        {user.email} · <span className="uppercase font-mono">{user.role}</span>
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-sm border border-kb-border text-sm font-semibold text-kb-live hover:bg-kb-elevated"
                  >
                    <LogOut className="w-4 h-4" />
                    Sign out
                  </button>
                </>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    to="/login"
                    className="min-h-[44px] flex items-center justify-center gap-1.5 rounded-sm border border-kb-border text-xs font-semibold text-kb-text hover:bg-kb-elevated"
                  >
                    <User className="w-3.5 h-3.5" />
                    Sign in
                  </Link>
                  <Link
                    to="/signup"
                    className="min-h-[44px] flex items-center justify-center rounded-sm bg-kb-accent text-xs font-semibold text-white hover:bg-kb-accent-hover"
                  >
                    Join
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
