import { MetadataRoute } from 'next';

const baseUrl = process.env.NEXT_PUBLIC_URL ?? 'https://spotlight.info';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
      },
    ],
    host: baseUrl,
    sitemap: `${baseUrl.replace(/\/$/, '')}/sitemap.xml`,
  };
}

