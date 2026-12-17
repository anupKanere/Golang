export type Priority = 'Must-Know' | 'Good-to-Know' | 'Other';

export type PriorityFilter = 'all' | 'Must-Know' | 'Good-to-Know';

export interface Topic {
  id: string; // unique across all categories: `${categoryId}/${slug}`
  slug: string;
  title: string;
  priority: Priority;
  rawMarkdown: string;
  searchText: string;
  categoryId: string;
}

export interface Category {
  id: string; // e.g. '01-core-engineering-fundamentals'
  order: number;
  filename: string;
  title: string; // e.g. 'A. Core Engineering Fundamentals'
  shortTitle: string; // e.g. 'Core Engineering Fundamentals'
  rawMarkdown: string;
  topics: Topic[];
  mustKnowCount: number;
  goodToKnowCount: number;
}
