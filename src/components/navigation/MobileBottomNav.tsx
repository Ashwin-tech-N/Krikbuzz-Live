import { NavLink } from 'react-router-dom';
import { Home, MessageSquare, Radio, Search, Target } from 'lucide-react';
import { cn } from '../../utils/formatters';

const MOBILE_TABS = [
  { to: '/', label: 'Scores', icon: Home, end: true },
  { to: '/match/ind-aus-3rd-t20', label: 'Live', icon: Radio },
  { to: '/predictions', label: 'Predict', icon: Target },
  { to: '/chat', label: 'Chat', icon: MessageSquare },
  { to: '/ask', label: 'Ask', icon: Search },
];

export function MobileBottomNav() {
  return (
    <nav
      aria-label="Mobile quick navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-kb-secondary/95 backdrop-blur-md border-t border-kb-border pb-safe"
    >
      <div className="grid grid-cols-5 h-[52px] items-stretch">
        {MOBILE_TABS.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              cn(
                'relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors focus-visible:outline-none',
                isActive ? 'text-kb-accent' : 'text-kb-muted hover:text-kb-text',
              )
            }
          >
            {({ isActive }) => (
              <>
                {isActive ? (
                  <span aria-hidden="true" className="absolute top-0 left-3 right-3 h-[2px] bg-kb-accent" />
                ) : null}
                <Icon className="w-[17px] h-[17px]" strokeWidth={1.85} aria-hidden="true" />
                <span className="leading-none whitespace-nowrap">{label}</span>
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
