import type { Category, Priority, Topic } from '../types/notes';

// Dynamically import all numbered Markdown notes from interview-preparation/ and website/notes/
// Works in both `vite dev` and `vite build` without duplicating files.
const rootMarkdownModules = import.meta.glob('../../../[0-9][0-9]-*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const websiteMarkdownModules = import.meta.glob('../../notes/[0-9][0-9]-*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const markdownModules: Record<string, string> = {
  ...rootMarkdownModules,
  ...websiteMarkdownModules,
};

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[`*_~]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function parseCategory(filePath: string, rawMarkdown: string): Category {
  const filename = filePath.split('/').pop() ?? filePath;
  const id = filename.replace(/\.md$/i, '');
  const orderMatch = filename.match(/^(\d+)-/);
  const order = orderMatch ? parseInt(orderMatch[1], 10) : 99;

  // Extract H1 title: `# A. Core Engineering Fundamentals`
  const h1Match = rawMarkdown.match(/^#\s+(.+)$/m);
  const title = h1Match ? h1Match[1].trim() : id;
  const shortTitle = title.replace(/^[A-Z]\.\s+/, '');

  const topics = parseTopics(id, rawMarkdown);
  const mustKnowCount = topics.filter((t) => t.priority === 'Must-Know').length;
  const goodToKnowCount = topics.filter((t) => t.priority === 'Good-to-Know').length;

  return {
    id,
    order,
    filename,
    title,
    shortTitle,
    rawMarkdown,
    topics,
    mustKnowCount,
    goodToKnowCount,
  };
}

function parseTopics(categoryId: string, rawMarkdown: string): Topic[] {
  const lines = rawMarkdown.split(/\r?\n/);
  const topics: Topic[] = [];

  let currentHeading: string | null = null;
  let currentLines: string[] = [];
  let inCodeFence = false;
  let currentSectionPriority: Priority = 'Other';

  const flushTopic = () => {
    if (!currentHeading) return;
    // Strip trailing horizontal rules or section separators
    while (
      currentLines.length > 0 &&
      (currentLines[currentLines.length - 1].trim() === '' ||
        currentLines[currentLines.length - 1].trim() === '---')
    ) {
      currentLines.pop();
    }

    const { title, priority } = parseHeadingAndPriority(
      currentHeading,
      currentSectionPriority
    );
    const slug = slugify(title);
    const body = currentLines.join('\n').trim();

    topics.push({
      id: `${categoryId}/${slug}`,
      slug,
      title,
      priority,
      rawMarkdown: body,
      searchText: `${title} ${body}`.toLowerCase(),
      categoryId,
    });
  };

  for (const line of lines) {
    if (/^```/.test(line.trim())) {
      inCodeFence = !inCodeFence;
    }

    if (!inCodeFence) {
      const h2Match = line.match(/^##\s+(.+)$/);
      if (h2Match) {
        flushTopic();
        currentHeading = null;
        currentLines = [];
        const sectionName = h2Match[1].trim().toLowerCase();
        if (sectionName.includes('must-know')) {
          currentSectionPriority = 'Must-Know';
        } else if (sectionName.includes('good-to-know')) {
          currentSectionPriority = 'Good-to-Know';
        } else {
          currentSectionPriority = 'Other';
        }
        continue;
      }

      const h3Match = line.match(/^###\s+(.+)$/);
      if (h3Match) {
        flushTopic();
        currentHeading = h3Match[1].trim();
        currentLines = [];
        continue;
      }
    }

    if (currentHeading !== null) {
      currentLines.push(line);
    }
  }

  flushTopic();
  return topics;
}

function parseHeadingAndPriority(
  heading: string,
  fallback: Priority
): { title: string; priority: Priority } {
  // Matches `Topic Name --- Must-Know` or `Topic Name — Good-to-Know`
  const match = heading.match(/^(.*?)\s+(?:---|—|–)\s+(Must-Know|Good-to-Know)\s*$/i);
  if (match) {
    const rawPriority = match[2].toLowerCase();
    const priority: Priority =
      rawPriority === 'must-know' ? 'Must-Know' : 'Good-to-Know';
    return {
      title: match[1].trim(),
      priority,
    };
  }
  return { title: heading, priority: fallback };
}

export const ALL_CATEGORIES: Category[] = Object.entries(markdownModules)
  .map(([path, content]) => parseCategory(path, content))
  .sort((a, b) => a.order - b.order);

export const TOTAL_TOPICS_COUNT = ALL_CATEGORIES.reduce(
  (sum, cat) => sum + cat.topics.length,
  0
);
