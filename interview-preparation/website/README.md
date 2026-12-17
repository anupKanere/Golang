# Interview Preparation Docs Website

A standalone **React + TypeScript + Vite + Tailwind CSS** documentation interface that dynamically loads and renders all Markdown revision notes from the parent `interview-preparation/` directory.

## Features

- **Dynamic Markdown Loading:** Automatically imports all `NN-*.md` files from `../` via Vite's `import.meta.glob` (`?raw`), with zero content duplication.
- **Global & Inline Search (`⌘K` / `/`):** Instant full-text search across all 10 categories and 122 topics with keyboard navigation.
- **Priority Filters:** Filter topics by `All`, `Must-Know`, or `Good-to-Know`.
- **Syntax Highlighting & Copy Button:** GitHub Flavored Markdown (`remark-gfm`) + `rehype-highlight` for Go, SQL, Python, Bash, YAML, Protobuf, GraphQL, and more, with one-click copy on every code block.
- **Progress Tracking:** Mark individual topics as completed, view per-category and overall completion progress, persisted in `localStorage`.
- **Reading Experience:** Dark/light theme toggle, collapsible sidebar, sticky per-category Table of Contents, reading progress bar, and direct URL hash links (`#category-id/topic-slug`).

## Setup & Development

```bash
cd interview-preparation/website
npm install
npm run dev
```

## Production Build

```bash
cd interview-preparation/website
npm run build
npm run preview
```

## Adding New Markdown Notes

1. Create a new numbered Markdown file in `interview-preparation/` (e.g., `11-concurrency-deep-dive.md`).
2. Follow the existing structure:
   - `# K. Category Title`
   - `## Must-Know` / `## Good-to-Know`
   - `### Topic Name --- Must-Know` (or `--- Good-to-Know`)
3. Vite automatically picks up any `NN-*.md` file in `interview-preparation/` during both `npm run dev` and `npm run build`—no React code changes required.
