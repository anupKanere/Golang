import {
  CheckCircle2,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Sun,
} from 'lucide-react';
import type { PriorityFilter } from '../types/notes';

interface HeaderProps {
  categoryTitle: string;
  sidebarCollapsed: boolean;
  onToggleSidebarCollapse: () => void;
  onOpenMobileSidebar: () => void;
  onOpenSearch: () => void;
  priorityFilter: PriorityFilter;
  onChangePriorityFilter: (filter: PriorityFilter) => void;
  completedCount: number;
  totalCount: number;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
}

const FILTER_OPTIONS: { label: string; value: PriorityFilter }[] = [
  { label: 'All', value: 'all' },
  { label: 'Must-Know', value: 'Must-Know' },
  { label: 'Good-to-Know', value: 'Good-to-Know' },
];

export function Header({
  categoryTitle,
  sidebarCollapsed,
  onToggleSidebarCollapse,
  onOpenMobileSidebar,
  onOpenSearch,
  priorityFilter,
  onChangePriorityFilter,
  completedCount,
  totalCount,
  theme,
  onToggleTheme,
}: HeaderProps) {
  const pct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/85 dark:bg-slate-950/85 backdrop-blur-md">
      <div className="flex h-14 items-center justify-between gap-3 px-4 lg:px-6">
        {/* Left: Sidebar triggers & current section */}
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileSidebar}
            className="lg:hidden inline-flex items-center justify-center rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800/70 transition-colors"
            aria-label="Open navigation menu"
          >
            <Menu className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={onToggleSidebarCollapse}
            className="hidden lg:inline-flex items-center justify-center rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100 transition-colors"
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>

          <div className="hidden sm:flex items-center gap-2 text-sm min-w-0">
            <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
              {categoryTitle}
            </span>
          </div>
        </div>

        {/* Center/Right: Priority Filter + Search + Progress + Theme */}
        <div className="flex items-center gap-2 sm:gap-3">
          {/* Priority filter pills */}
          <div
            className="hidden md:flex items-center rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900/70 p-0.5"
            role="group"
            aria-label="Filter topics by priority"
          >
            {FILTER_OPTIONS.map((opt) => {
              const active = priorityFilter === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onChangePriorityFilter(opt.value)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-all ${
                    active
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Search button */}
          <button
            type="button"
            onClick={onOpenSearch}
            className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80 px-2.5 py-1.5 text-xs text-slate-500 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
            aria-label="Search notes"
          >
            <Search className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Search topics...</span>
            <kbd className="hidden sm:inline-flex items-center rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-mono text-slate-500 dark:text-slate-400">
              ⌘K
            </kbd>
          </button>

          {/* Overall progress badge */}
          <div
            className="hidden sm:flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300"
            title={`${completedCount} of ${totalCount} topics completed`}
          >
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
            <span>
              {completedCount}/{totalCount}
            </span>
            <span className="text-slate-400 dark:text-slate-500">({pct}%)</span>
          </div>

          {/* Theme toggle */}
          <button
            type="button"
            onClick={onToggleTheme}
            className="inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800/70 transition-colors"
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile priority filter bar */}
      <div className="flex md:hidden items-center justify-between gap-2 border-t border-slate-200/70 dark:border-slate-800/70 px-4 py-2">
        <div className="flex items-center gap-1">
          {FILTER_OPTIONS.map((opt) => {
            const active = priorityFilter === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onChangePriorityFilter(opt.value)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                  active
                    ? 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
        <span className="text-xs text-slate-500 dark:text-slate-400">
          {completedCount}/{totalCount} done
        </span>
      </div>
    </header>
  );
}
