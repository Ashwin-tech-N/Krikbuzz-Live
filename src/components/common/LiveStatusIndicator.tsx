import { cn } from '../../utils/formatters';

interface LiveStatusIndicatorProps {
  label?: string;
  className?: string;
}

export function LiveStatusIndicator({ label = 'LIVE', className }: LiveStatusIndicatorProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold tracking-[0.08em] uppercase text-kb-live whitespace-nowrap shrink-0',
        className,
      )}
    >
      <span className="w-1.5 h-1.5 bg-kb-live kb-live-dot" aria-hidden="true" />
      {label}
    </span>
  );
}
