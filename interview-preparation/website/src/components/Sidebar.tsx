import { BookOpen, Check, RotateCcw, X } from 'lucide-react';
import type { Category } from '../types/notes';

interface SidebarProps {
  categories: Category[];
  activeCategoryId: string;
  onSelectCategory: (id: string) => void;
  completedTopics: Record<string, boolean>;
  collapsed: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onResetProgress: () => void;
}

export function Sidebar({
  categories,
  activeCategoryId,
  onSelectCategory,
  completedTopics,
  collapsed,
  mobileOpen,
  onCloseMobile,
  onResetProgress,
}: SidebarProps) {
  const totalTopics = categories.reduce((s, c) => s + c.topics.length, 0);
  const totalCompleted = categories.reduce(
    (s, c) => s + c.topics.filter((t) => completedTopics[t.id]).length,
    0
  );
  const overallPct =
    totalTopics > 0 ? Math.round((totalCompleted / totalTopics) * 100) : 0;

  const sidebarContent = (
    <div className="flex h-full flex-col bg-slate-50/90 dark:bg-slate-950 border-r border-slate-200/80 dark:border-slate-800/80">
      {/* Brand */}
      <div className="flex h-14 items-center justify-between px-4 border-b border-slate-200/80 dark:border-slate-800/80 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-xs">
            <BookOpen className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-100 truncate">
              Go & Backend Prep
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {categories.length} Modules · {totalTopics} Topics
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden rounded-md p-1 text-slate-500 hover:bg-slate-200/60 dark:hover:bg-slate-800"
          aria-label="Close sidebar"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Category List */}
      <nav
        className="flex-1 overflow-y-auto px-3 py-4 space-y-1"
        aria-label="Revision categories"
      >
        <div className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
          Categories
        </div>
        {categories.map((cat) => {
          const isActive = cat.id === activeCategoryId;
          const catCompleted = cat.topics.filter(
            (t) => completedTopics[t.id]
          ).length;
          const catTotal = cat.topics.length;
          const allDone = catTotal > 0 && catCompleted === catTotal;
          const pct = catTotal > 0 ? (catCompleted / catTotal) * 100 : 0;

          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                onSelectCategory(cat.id);
                onCloseMobile();
              }}
              className={`group w-full text-left rounded-lg px-2.5 py-2 transition-all ${
                isActive
                  ? 'bg-indigo-50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 ring-1 ring-indigo-500/20'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-900'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2 min-w-0">
                  <span
                    className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-[10px] font-mono font-semibold ${
                      allDone
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        : isActive
                          ? 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300'
                          : 'bg-slate-200/70 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {allDone ? (
                      <Check className="h-3 w-3" />
                    ) : (
                      String(cat.order).padStart(2, '0')
                    )}
                  </span>
                  <span className="text-[13px] font-medium leading-snug line-clamp-2">
                    {cat.shortTitle}
                  </span>
                </div>
                <span className="shrink-0 text-[11px] font-mono text-slate-400 dark:text-slate-500 mt-0.5">
                  {catCompleted}/{catTotal}
                </span>
              </div>
              {/* Mini progress bar */}
              <div className="mt-1.5 ml-7 h-1 rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    allDone ? 'bg-emerald-500' : 'bg-indigo-500'
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </button>
          );
        })}
      </nav>

      {/* Footer overall progress */}
      <div className="border-t border-slate-200/80 dark:border-slate-800/80 p-4 shrink-0 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-slate-600 dark:text-slate-400">
            Overall Progress
          </span>
          <span className="font-mono font-semibold text-slate-900 dark:text-slate-200">
            {overallPct}%
          </span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-emerald-500 transition-all duration-300"
            style={{ width: `${overallPct}%` }}
          />
        </div>
        {totalCompleted > 0 && (
          <button
            type="button"
            onClick={onResetProgress}
            className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 hover:text-rose-500 dark:text-slate-400 dark:hover:text-rose-400 transition-colors pt-0.5"
          >
            <RotateCcw className="h-3 w-3" />
            Reset completed status
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-all duration-200 ${
          collapsed ? 'w-0 overflow-hidden' : 'w-72'
        }`}
      >
        <div className="sticky top-0 h-screen w-72">{sidebarContent}</div>
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 w-72 max-w-[85vw] h-full shadow-2xl">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
}
