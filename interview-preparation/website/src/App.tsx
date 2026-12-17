import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Filter,
  Search as SearchIcon,
} from 'lucide-react';
import { ALL_CATEGORIES, TOTAL_TOPICS_COUNT } from './lib/notes';
import type { PriorityFilter } from './types/notes';
import { useLocalStorage } from './hooks/useLocalStorage';
import { ReadingProgress } from './components/ReadingProgress';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { TopicCard } from './components/TopicCard';
import { TableOfContents } from './components/TableOfContents';
import { SearchModal } from './components/SearchModal';

function parseLocationHash(): { categoryId: string; topicSlug?: string } | null {
  const raw = window.location.hash.replace(/^#/, '');
  if (!raw) return null;
  const [categoryId, topicSlug] = raw.split('/');
  const exists = ALL_CATEGORIES.some((c) => c.id === categoryId);
  if (!exists) return null;
  return { categoryId, topicSlug };
}

export function App() {
  const initialHash = parseLocationHash();
  const defaultCategoryId = ALL_CATEGORIES[0]?.id ?? '';

  const [activeCategoryId, setActiveCategoryId] = useState<string>(
    initialHash?.categoryId ?? defaultCategoryId
  );
  const [pendingScrollSlug, setPendingScrollSlug] = useState<string | null>(
    initialHash?.topicSlug ?? null
  );
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>('all');
  const [inlineQuery, setInlineQuery] = useState('');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const [activeTocSlug, setActiveTocSlug] = useState('');

  const [theme, setTheme] = useLocalStorage<'dark' | 'light'>(
    'interview-prep-theme',
    'dark'
  );
  const [completedTopics, setCompletedTopics] = useLocalStorage<
    Record<string, boolean>
  >('interview-prep-completed-v1', {});

  // Apply theme class to <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  // Global keyboard shortcut: Cmd+K / Ctrl+K or '/' to open search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchModalOpen((prev) => !prev);
      } else if (
        e.key === '/' &&
        !searchModalOpen &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault();
        setSearchModalOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [searchModalOpen]);

  // Sync browser hash changes (back/forward navigation)
  useEffect(() => {
    const onHashChange = () => {
      const parsed = parseLocationHash();
      if (parsed) {
        setActiveCategoryId(parsed.categoryId);
        if (parsed.topicSlug) {
          setPendingScrollSlug(parsed.topicSlug);
        }
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const activeCategoryIndex = useMemo(
    () => ALL_CATEGORIES.findIndex((c) => c.id === activeCategoryId),
    [activeCategoryId]
  );
  const activeCategory = ALL_CATEGORIES[activeCategoryIndex] ?? ALL_CATEGORIES[0];

  const visibleTopics = useMemo(() => {
    if (!activeCategory) return [];
    const q = inlineQuery.trim().toLowerCase();
    return activeCategory.topics.filter((t) => {
      const matchesPriority =
        priorityFilter === 'all' || t.priority === priorityFilter;
      const matchesQuery = !q || t.searchText.includes(q);
      return matchesPriority && matchesQuery;
    });
  }, [activeCategory, priorityFilter, inlineQuery]);

  // Scroll to target topic after category switch or initial load
  useEffect(() => {
    if (!pendingScrollSlug) return;
    const timer = setTimeout(() => {
      const el = document.getElementById(pendingScrollSlug);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        setActiveTocSlug(pendingScrollSlug);
      }
      setPendingScrollSlug(null);
    }, 60);
    return () => clearTimeout(timer);
  }, [pendingScrollSlug, activeCategoryId]);

  // Track visible topic in TOC via IntersectionObserver
  useEffect(() => {
    if (visibleTopics.length === 0) return;
    setActiveTocSlug(visibleTopics[0].slug);

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length > 0) {
          const slug = visible[0].target.getAttribute('data-topic-slug');
          if (slug) setActiveTocSlug(slug);
        }
      },
      { rootMargin: '-90px 0px -65% 0px', threshold: 0 }
    );

    for (const topic of visibleTopics) {
      const el = document.getElementById(topic.slug);
      if (el) observer.observe(el);
    }

    return () => observer.disconnect();
  }, [visibleTopics]);

  const handleSelectCategory = useCallback((categoryId: string) => {
    setActiveCategoryId(categoryId);
    setInlineQuery('');
    window.history.replaceState(null, '', `#${categoryId}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleSelectSearchResult = useCallback(
    (categoryId: string, topicSlug: string) => {
      setPriorityFilter('all');
      setInlineQuery('');
      setActiveCategoryId(categoryId);
      setPendingScrollSlug(topicSlug);
      window.history.replaceState(null, '', `#${categoryId}/${topicSlug}`);
    },
    []
  );

  const handleScrollToTopic = useCallback(
    (slug: string) => {
      const el = document.getElementById(slug);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        setActiveTocSlug(slug);
        window.history.replaceState(
          null,
          '',
          `#${activeCategory.id}/${slug}`
        );
      }
    },
    [activeCategory]
  );

  const handleToggleComplete = useCallback(
    (topicId: string) => {
      setCompletedTopics((prev) => ({
        ...prev,
        [topicId]: !prev[topicId],
      }));
    },
    [setCompletedTopics]
  );

  const handleResetProgress = useCallback(() => {
    setCompletedTopics({});
  }, [setCompletedTopics]);

  const totalCompletedCount = useMemo(
    () =>
      ALL_CATEGORIES.reduce(
        (sum, cat) =>
          sum + cat.topics.filter((t) => completedTopics[t.id]).length,
        0
      ),
    [completedTopics]
  );

  const categoryCompletedCount = useMemo(() => {
    if (!activeCategory) return 0;
    return activeCategory.topics.filter((t) => completedTopics[t.id]).length;
  }, [activeCategory, completedTopics]);

  const prevCategory =
    activeCategoryIndex > 0 ? ALL_CATEGORIES[activeCategoryIndex - 1] : null;
  const nextCategory =
    activeCategoryIndex >= 0 && activeCategoryIndex < ALL_CATEGORIES.length - 1
      ? ALL_CATEGORIES[activeCategoryIndex + 1]
      : null;

  if (!activeCategory) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 p-6">
        No Markdown revision files found in <code>interview-preparation/</code>.
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-100 flex">
      <ReadingProgress scrollKey={`${activeCategory.id}-${priorityFilter}`} />

      <Sidebar
        categories={ALL_CATEGORIES}
        activeCategoryId={activeCategory.id}
        onSelectCategory={handleSelectCategory}
        completedTopics={completedTopics}
        collapsed={sidebarCollapsed}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        onResetProgress={handleResetProgress}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <Header
          categoryTitle={activeCategory.title}
          sidebarCollapsed={sidebarCollapsed}
          onToggleSidebarCollapse={() => setSidebarCollapsed((c) => !c)}
          onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
          onOpenSearch={() => setSearchModalOpen(true)}
          priorityFilter={priorityFilter}
          onChangePriorityFilter={setPriorityFilter}
          completedCount={totalCompletedCount}
          totalCount={TOTAL_TOPICS_COUNT}
          theme={theme}
          onToggleTheme={() =>
            setTheme((t) => (t === 'dark' ? 'light' : 'dark'))
          }
        />

        <main className="flex-1 mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-10 py-8">
          <div className="flex gap-10">
            {/* Main Article Column */}
            <div className="flex-1 min-w-0 max-w-3xl">
              {/* Category Hero */}
              <div className="mb-8 space-y-4">
                <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-indigo-600 dark:text-indigo-400">
                  <span className="rounded-md bg-indigo-50 dark:bg-indigo-500/10 px-2 py-0.5 font-mono">
                    Module {String(activeCategory.order).padStart(2, '0')}
                  </span>
                  <span className="text-slate-400 dark:text-slate-600">•</span>
                  <span className="text-slate-500 dark:text-slate-400">
                    {activeCategory.mustKnowCount} Must-Know ·{' '}
                    {activeCategory.goodToKnowCount} Good-to-Know
                  </span>
                  <span className="text-slate-400 dark:text-slate-600">•</span>
                  <span className="text-emerald-600 dark:text-emerald-400">
                    {categoryCompletedCount}/{activeCategory.topics.length}{' '}
                    completed
                  </span>
                </div>

                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                  {activeCategory.title}
                </h1>

                {/* Inline Filter Bar for Current Category */}
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <div className="relative flex-1 min-w-[220px]">
                    <SearchIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                    <input
                      type="text"
                      value={inlineQuery}
                      onChange={(e) => setInlineQuery(e.target.value)}
                      placeholder={`Filter topics in ${activeCategory.shortTitle}...`}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 pl-9 pr-3 py-2 text-xs text-slate-800 dark:text-slate-200 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    />
                  </div>
                  {(priorityFilter !== 'all' || inlineQuery) && (
                    <button
                      type="button"
                      onClick={() => {
                        setPriorityFilter('all');
                        setInlineQuery('');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Filter className="h-3 w-3" />
                      Clear filters ({visibleTopics.length})
                    </button>
                  )}
                </div>
              </div>

              {/* Topics List */}
              {visibleTopics.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  No topics match the current filter in this category.
                </div>
              ) : (
                <div className="space-y-6">
                  {visibleTopics.map((topic) => (
                    <TopicCard
                      key={topic.id}
                      topic={topic}
                      completed={Boolean(completedTopics[topic.id])}
                      onToggleComplete={handleToggleComplete}
                    />
                  ))}
                </div>
              )}

              {/* Previous / Next Category Footer */}
              <div className="mt-12 grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-slate-200 dark:border-slate-800 pt-8">
                {prevCategory ? (
                  <button
                    type="button"
                    onClick={() => handleSelectCategory(prevCategory.id)}
                    className="group flex items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-800 p-4 text-left hover:border-indigo-500/40 hover:bg-slate-50 dark:hover:bg-slate-900/60 transition-all"
                  >
                    <ChevronLeft className="h-4 w-4 text-slate-400 group-hover:text-indigo-500 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                        Previous
                      </p>
                      <p className="text-sm font-semibold text-slate-800 dark:text-slate-200 truncate">
                        {prevCategory.shortTitle}
                      </p>
                    </div>
                  </button>
                ) : (
                  <div />
                )}

                {nextCategory && (
                  <button
                    type="button"
                    onClick={() => handleSelectCategory(nextCategory.id)}
                    className="group flex items-center justify-end gap-3 rounded-xl border border-slate-200 dark:border-slate-800 p-4 text-right hover:border-indigo-500/40 hover:bg-slate-50 dark:hover:bg-slate-900/60 transition-all"
                  >
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                        Next
                      </p>
                      <p className="text-sm font-semibold text-slate-800 dark:text-slate-200 truncate">
                        {nextCategory.shortTitle}
                      </p>
                    </div>
                    <ChevronRight className="h-4 w-4 text-slate-400 group-hover:text-indigo-500 shrink-0" />
                  </button>
                )}
              </div>
            </div>

            {/* Right Sticky Table of Contents */}
            <TableOfContents
              topics={visibleTopics}
              activeSlug={activeTocSlug}
              completedTopics={completedTopics}
              onSelectTopic={handleScrollToTopic}
            />
          </div>
        </main>
      </div>

      <SearchModal
        open={searchModalOpen}
        onClose={() => setSearchModalOpen(false)}
        categories={ALL_CATEGORIES}
        completedTopics={completedTopics}
        onSelectResult={handleSelectSearchResult}
      />
    </div>
  );
}
export default App;
