import type { ReactNode } from 'react';
import { AlertCircle, Inbox } from 'lucide-react';
import { cn } from '../../utils/formatters';

export function SkeletonBlock({ className }: { className?: string }) {
  return <div className={cn('rounded-sm kb-skeleton', className)} aria-hidden="true" />;
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-14 px-6 border-y border-kb-border bg-kb-secondary/70">
      <Inbox className="w-5 h-5 text-kb-muted mb-3" strokeWidth={1.6} aria-hidden="true" />
      <h3 className="text-base font-semibold text-kb-text">{title}</h3>
      <p className="text-sm text-kb-muted mt-1.5 max-w-md">{description}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function ErrorState({
  title = 'Unable to load data',
  description = 'Please check your connection and try again.',
  onRetry,
}: {
  title?: string;
  description?: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center text-center py-14 px-6 border-y border-kb-live/45 bg-kb-surface"
    >
      <AlertCircle className="w-5 h-5 text-kb-live mb-3" strokeWidth={1.7} aria-hidden="true" />
      <h3 className="text-base font-semibold text-kb-text">{title}</h3>
      <p className="text-sm text-kb-muted mt-1.5 max-w-md">{description}</p>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="mt-5 px-4 py-2 text-xs font-semibold rounded-sm bg-kb-accent text-white hover:bg-kb-accent-hover transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kb-accent focus-visible:ring-offset-2 focus-visible:ring-offset-kb-bg"
        >
          Retry
        </button>
      ) : null}
    </div>
  );
}

export function LoadingPageSkeleton() {
  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-8 space-y-6">
      <SkeletonBlock className="h-6 w-48" />
      <SkeletonBlock className="h-52 w-full" />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <SkeletonBlock className="h-28" />
        <SkeletonBlock className="h-28" />
        <SkeletonBlock className="h-28" />
      </div>
    </div>
  );
}
