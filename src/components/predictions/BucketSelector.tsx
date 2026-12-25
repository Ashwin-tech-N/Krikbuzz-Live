import { Check, Lock } from 'lucide-react';
import type { PredictionBucket } from '../../types';
import { cn, getBucketDescription, getBucketPoints } from '../../utils/formatters';

interface BucketSelectorProps {
  selected: PredictionBucket | null;
  locked: boolean;
  onSelect: (bucket: PredictionBucket) => void;
}

const BUCKETS: PredictionBucket[] = ['0-5', '6-10', '11+'];

export function BucketSelector({ selected, locked, onSelect }: BucketSelectorProps) {
  return (
    <div
      role="radiogroup"
      aria-label="Predicted runs in the next over"
      className="grid grid-cols-1 sm:grid-cols-3 border border-kb-border divide-y sm:divide-y-0 sm:divide-x divide-kb-border bg-kb-surface"
    >
      {BUCKETS.map((bucket) => {
        const isSelected = selected === bucket;
        const points = getBucketPoints(bucket);

        return (
          <button
            key={bucket}
            type="button"
            role="radio"
            aria-checked={isSelected}
            disabled={locked}
            onClick={() => onSelect(bucket)}
            className={cn(
              'relative text-left p-5 sm:p-6 transition-colors duration-150 min-h-[120px] flex flex-col justify-between focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-kb-accent',
              locked
                ? isSelected
                  ? 'bg-kb-accent/10 cursor-not-allowed'
                  : 'opacity-45 cursor-not-allowed'
                : isSelected
                  ? 'bg-kb-accent/10'
                  : 'hover:bg-kb-elevated',
            )}
          >
            {isSelected ? (
              <span
                aria-hidden="true"
                className="absolute top-0 left-0 right-0 h-[2px] bg-kb-accent"
              />
            ) : null}

            <div className="flex items-start justify-between gap-2">
              <span className="font-display text-4xl font-extrabold text-kb-text tracking-tight tabular-score">
                {bucket}
              </span>
              {isSelected ? (
                <span className="text-kb-accent shrink-0 pt-1">
                  {locked ? <Lock className="w-4 h-4" aria-hidden="true" /> : <Check className="w-4 h-4" aria-hidden="true" />}
                </span>
              ) : null}
            </div>

            <div className="space-y-0.5 mt-4">
              <p className="text-xs font-medium text-kb-text">
                {getBucketDescription(bucket)}
              </p>
              <p className="font-mono text-[11px] text-kb-muted tabular-score">
                +10 pts exact · +3 pts adjacent
              </p>
            </div>
          </button>
        );
      })}
    </div>
  );
}
