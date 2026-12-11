export interface ArticleSummary {
  id: string;
  title: string;
  category: string;
  tags: string[];
  excerpt: string;
  author: { id: string; name: string } | null;
  updatedAt: string;
}

export interface ArticleView extends Omit<ArticleSummary, 'excerpt'> {
  contentMd: string;
  updatedBy: { id: string; name: string } | null;
  createdAt: string;
}

export interface ArticlesPage {
  items: ArticleSummary[];
  page: number;
  pageSize: number;
  total: number;
  categories: Array<{ name: string; count: number }>;
}

export const KB_QUERY_KEY = ['kb'] as const;

const date = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});
export const formatDay = (iso: string) => date.format(new Date(iso));
