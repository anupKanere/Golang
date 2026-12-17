import { CheckCircle2, Circle, Link2 } from 'lucide-react';
import { useState } from 'react';
import type { Topic } from '../types/notes';
import { MarkdownRenderer } from './MarkdownRenderer';

interface TopicCardProps {
  topic: Topic;
  completed: boolean;
  onToggleComplete: (topicId: string) => void;
}

export function TopicCard({
  topic,
  completed,
  onToggleComplete,
}: TopicCardProps) {
  const [linkCopied, setLinkCopied] = useState(false);

  const handleCopyAnchor = async () => {
    const url = `${window.location.origin}${window.location.pathname}#${topic.id}`;
    window.history.replaceState(null, '', `#${topic.id}`);
    try {
      await navigator.clipboard.writeText(url);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 1500);
    } catch {
      // Ignore if clipboard unavailable
    }
  };

  const isMustKnow = topic.priority === 'Must-Know';

  return (
    <article
      id={topic.slug}
      data-topic-slug={topic.slug}
      className={`scroll-mt-20 rounded-2xl border p-6 sm:p-7 transition-all ${
        completed
          ? 'border-emerald-500/30 bg-emerald-500/[0.02] dark:border-emerald-500/25 dark:bg-emerald-500/[0.03]'
          : 'border-slate-200/90 bg-white dark:border-slate-800/90 dark:bg-slate-900/40'
      }`}
    >
      {/* Card Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-200/70 dark:border-slate-800/70">
        <div className="space-y-2 min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold tracking-wide ${
                isMustKnow
                  ? 'bg-amber-500/12 text-amber-700 dark:text-amber-300 ring-1 ring-amber-500/25'
                  : 'bg-sky-500/12 text-sky-700 dark:text-sky-300 ring-1 ring-sky-500/25'
              }`}
            >
              {topic.priority}
            </span>

            <button
              type="button"
              onClick={handleCopyAnchor}
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              title="Copy direct link to this topic"
            >
              <Link2 className="h-3 w-3" />
              <span>{linkCopied ? 'Link copied' : 'Link'}</span>
            </button>
          </div>

          <h3 className="text-lg sm:text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-50 leading-snug">
            {topic.title}
          </h3>
        </div>

        {/* Completion Toggle */}
        <button
          type="button"
          onClick={() => onToggleComplete(topic.id)}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all shrink-0 ${
            completed
              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/30 hover:bg-emerald-500/20'
              : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80 hover:text-slate-900 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
          }`}
          aria-pressed={completed}
        >
          {completed ? (
            <>
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
              <span>Completed</span>
            </>
          ) : (
            <>
              <Circle className="h-3.5 w-3.5 text-slate-400" />
              <span>Mark Complete</span>
            </>
          )}
        </button>
      </div>

      {/* Rendered Markdown Body */}
      <div className="pt-2">
        <MarkdownRenderer content={topic.rawMarkdown} />
      </div>
    </article>
  );
}
