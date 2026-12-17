import { Check } from 'lucide-react';
import type { Topic } from '../types/notes';

interface TableOfContentsProps {
  topics: Topic[];
  activeSlug: string;
  completedTopics: Record<string, boolean>;
  onSelectTopic: (slug: string) => void;
}

export function TableOfContents({
  topics,
  activeSlug,
  completedTopics,
  onSelectTopic,
}: TableOfContentsProps) {
  if (topics.length === 0) return null;

  return (
    <aside className="hidden xl:block w-64 shrink-0">
      <div className="sticky top-20 max-h-[calc(100vh-6rem)] overflow-y-auto pr-2">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-3">
          On This Page ({topics.length})
        </p>
        <ul className="space-y-1 border-l border-slate-200 dark:border-slate-800">
          {topics.map((topic) => {
            const isActive = topic.slug === activeSlug;
            const isDone = Boolean(completedTopics[topic.id]);
            return (
              <li key={topic.id}>
                <button
                  type="button"
                  onClick={() => onSelectTopic(topic.slug)}
                  className={`group flex w-full items-start justify-between gap-2 -ml-px border-l-2 pl-3 py-1.5 text-left text-xs transition-colors ${
                    isActive
                      ? 'border-indigo-500 text-indigo-600 dark:text-indigo-400 font-medium'
                      : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <span className="line-clamp-2 leading-relaxed">
                    {topic.title}
                  </span>
                  {isDone && (
                    <Check className="h-3.5 w-3.5 shrink-0 text-emerald-500 mt-0.5" />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </aside>
  );
}
