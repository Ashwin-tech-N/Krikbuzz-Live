import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import type { AiCommentaryNote } from '../../types';

interface AiCommentaryPanelProps {
  notes: AiCommentaryNote[];
}

export function AiCommentaryPanel({ notes }: AiCommentaryPanelProps) {
  return (
    <aside aria-label="Match analyst notes" className="space-y-5">
      <div className="border-b border-kb-border pb-3 flex items-baseline justify-between gap-2">
        <h2 className="text-lg font-bold text-kb-text tracking-tight">Match desk notes</h2>
        <span className="kb-kicker">Demo data</span>
      </div>

      <div className="divide-y divide-kb-border-subtle">
        {notes.map((note) => (
          <div key={note.id} className="py-4 first:pt-0 space-y-1.5">
            <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-kb-accent-text">
              {note.overRange} · {note.tacticalTag}
            </p>
            <h3 className="text-sm font-semibold text-kb-text leading-snug">
              {note.headline}
            </h3>
            <p className="text-xs text-kb-muted leading-relaxed">{note.summary}</p>
            <p className="text-[11px] font-mono text-kb-muted pt-0.5">{note.generatedAt}</p>
          </div>
        ))}
      </div>

      <Link
        to="/ask"
        className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 rounded-sm border border-kb-border bg-kb-surface px-4 text-xs font-semibold uppercase tracking-[0.06em] text-kb-text hover:border-kb-accent hover:text-kb-accent-text transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kb-accent"
      >
        Open Ask Match
        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
      </Link>
    </aside>
  );
}
