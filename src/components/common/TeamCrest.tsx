import { cn } from '../../utils/formatters';

interface TeamCrestProps {
  code: string;
  accentHex: string;
  size?: 'sm' | 'md' | 'lg';
}

export function TeamCrest({ code, accentHex, size = 'md' }: TeamCrestProps) {
  const dimensions =
    size === 'lg'
      ? 'w-11 h-11 text-[11px]'
      : size === 'sm'
        ? 'w-7 h-7 text-[10px]'
        : 'w-9 h-9 text-[10px]';

  const display = code.length > 5 ? code.slice(0, 3) : code;

  return (
    <div
      aria-hidden="true"
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center rounded-sm bg-kb-surface border border-kb-border font-mono font-semibold tracking-wider text-kb-text select-none overflow-hidden',
        dimensions,
      )}
    >
      <span
        aria-hidden="true"
        style={{ backgroundColor: accentHex }}
        className="absolute bottom-0 left-0 right-0 h-[2px]"
      />
      <span className="leading-none">{display}</span>
    </div>
  );
}
