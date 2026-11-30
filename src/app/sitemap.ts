import { MetadataRoute } from 'next';

const baseUrl = (process.env.NEXT_PUBLIC_URL ?? 'http://localhost:3000').replace(/\/$/, '');

const routes: Array<{ path: string; priority: number; changeFrequency: MetadataRoute.Sitemap[number]['changeFrequency'] }> = [
  { path: '/', priority: 1, changeFrequency: 'weekly' },
  { path: '/search', priority: 0.9, changeFrequency: 'weekly' },
  { path: '/features', priority: 0.8, changeFrequency: 'monthly' },
  { path: '/for-businesses', priority: 0.75, changeFrequency: 'monthly' },
  { path: '/planner', priority: 0.75, changeFrequency: 'weekly' },
  { path: '/conditional-planner', priority: 0.6, changeFrequency: 'monthly' },
  { path: '/group-planner', priority: 0.6, changeFrequency: 'monthly' },
  { path: '/ai-concierge', priority: 0.6, changeFrequency: 'monthly' },
  { path: '/deals', priority: 0.65, changeFrequency: 'weekly' },
  { path: '/events', priority: 0.65, changeFrequency: 'weekly' },
  { path: '/pulse', priority: 0.5, changeFrequency: 'weekly' },
  { path: '/signin', priority: 0.2, changeFrequency: 'yearly' },
  { path: '/signup', priority: 0.2, changeFrequency: 'yearly' },
];

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  return routes.map(({ path, priority, changeFrequency }) => ({
    url: `${baseUrl}${path}`,
    lastModified,
    changeFrequency,
    priority,
  }));
}

