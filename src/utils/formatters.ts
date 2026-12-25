import type { BallOutcome, PredictionBucket } from '../types';

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

export function formatScore(score?: number, wickets?: number): string {
  if (score === undefined) return '—';
  if (wickets === undefined) return `${score}`;
  return wickets >= 10 ? `${score}` : `${score}/${wickets}`;
}

export function formatOvers(overs?: string): string {
  if (!overs) return '';
  return `${overs} ov`;
}

export function formatRunRate(rate?: number): string {
  if (rate === undefined || Number.isNaN(rate)) return '—';
  return rate.toFixed(2);
}

export function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

/**
 * Semantic theme-aware ball outcome styling:
 * - Accent blue: boundaries (4, 6)
 * - Live red: wickets (W)
 * - Success green: multi-run rotation (2, 3)
 * - Neutral surfaces: dots (0), singles (1), extras (Wd, Nb)
 */
export function getBallOutcomeStyle(outcome: BallOutcome): string {
  switch (outcome) {
    case '4':
      return 'bg-kb-accent/12 text-kb-accent-text border-kb-accent/45';
    case '6':
      return 'bg-kb-accent text-white border-kb-accent';
    case 'W':
      return 'bg-kb-live text-white border-kb-live';
    case '2':
    case '3':
      return 'bg-kb-success/12 text-kb-success-text border-kb-success/40';
    case '0':
      return 'bg-kb-elevated text-kb-muted border-kb-border';
    case 'Wd':
    case 'Nb':
      return 'bg-kb-elevated text-kb-text border-kb-muted/40';
    default:
      return 'bg-kb-surface text-kb-text border-kb-border';
  }
}

export function getBucketDescription(bucket: PredictionBucket): string {
  switch (bucket) {
    case '0-5':
      return 'Containment or wicket over';
    case '6-10':
      return 'Par scoring tempo';
    case '11+':
      return 'Boundary-heavy acceleration';
  }
}

export function getBucketPoints(bucket: PredictionBucket): number {
  switch (bucket) {
    case '0-5':
      return 30;
    case '6-10':
      return 25;
    case '11+':
      return 45;
  }
}

export function formatTimeNow(): string {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}
