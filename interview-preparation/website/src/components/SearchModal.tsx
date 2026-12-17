import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, Search, X } from 'lucide-react';
import type { Category, Topic } from '../types/notes';

interface SearchResult {
  category: Category;
  topic: Topic;
}

interface SearchModalProps {
  open: boolean;
  onClose: () => void;
  categories: Category[];
  completedTopics: Record<string, boolean>;
  onSelectResult: (categoryId: string, topicSlug: string) => void;
}

export function SearchModal({
  open,
  onClose,
  categories,
  completedTopics,
  onSelectResult,
}: SearchModalProps) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const results = useMemo<SearchResult[]>(() => {
    const q = query.trim().toLowerCase();
    const list: SearchResult[] = [];
    for (const cat of categories) {
      for (const topic of cat.topics) {
        if (
          !q ||
          topic.searchText.includes(q) ||
          cat.title.toLowerCase().includes(q)
        ) {
          list.push({ category: cat, topic });
        }
      }
    }
    // Prioritize title matches first
    if (q) {
      list.sort((a, b) => {
        const aTitle = a.topic.title.toLowerCase().includes(q) ? 0 : 1;
        const bTitle = b.topic.title.toLowerCase().includes(q) ? 0 : 1;
        return aTitle - bTitle;
      });
    }
    return list.slice(0, 30);
  }, [categories, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [results.length]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((i) => Math.min(i + 1, Math.max(0, results.length - 1)));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((i) => Math.max(i - 1, 0));
      } else if (e.key === 'Enter' && results[selectedIndex]) {
        e.preventDefault();
        const chosen = results[selectedIndex];
        onSelectResult(chosen.category.id, chosen.topic.slug);
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, results, selectedIndex, onClose, onSelectResult]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] px-4"
      role="dialog"
      aria-modal="true"
      aria-label="Search revision notes"
    >
      <div
        className="fixed inset-0 bg-slate-950/65 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl">
        {/* Search Input */}
        <div className="flex items-center gap-3 border-b border-slate-200 dark:border-slate-800 px-4 py-3">
          <Search className="h-4 w-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search across all 122 topics (e.g. outbox, goroutines, EXPLAIN, Splitz)..."
            className="w-full bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-600 dark:hover:text-slate-200"
            aria-label="Close search"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Results */}
        <div className="max-h-[60vh] overflow-y-auto p-2">
          {results.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              No matching topics found for "{query}".
            </div>
          ) : (
            <ul className="space-y-1">
              {results.map(({ category, topic }, idx) => {
                const isSelected = idx === selectedIndex;
                const isDone = Boolean(completedTopics[topic.id]);
                return (
                  <li key={topic.id}>
                    <button
                      type="button"
                      onMouseEnter={() => setSelectedIndex(idx)}
                      onClick={() => {
                        onSelectResult(category.id, topic.slug);
                        onClose();
                      }}
                      className={`flex w-full items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-left transition-colors ${
                        isSelected
                          ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-950 dark:text-indigo-100'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100/70 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500 truncate">
                            {category.shortTitle}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                              topic.priority === 'Must-Know'
                                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                : 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                            }`}
                          >
                            {topic.priority}
                          </span>
                        </div>
                        <p className="mt-0.5 text-sm font-medium truncate">
                          {topic.title}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {isDone && (
                          <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                        )}
                        <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/80 px-4 py-2 text-[11px] text-slate-500 dark:text-slate-400">
          <span>Showing {results.length} matches</span>
          <span className="hidden sm:inline">
            ↑↓ navigate · Enter open · Esc close
          </span>
        </div>
      </div>
    </div>
  );
}
