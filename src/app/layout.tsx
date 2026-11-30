
/* eslint-disable @next/next/no-page-custom-font */
import type { Metadata, Viewport } from 'next';
import Script from 'next/script';
import { preconnect, preinit } from 'react-dom';
import { Toaster } from '@/components/ui/toaster';
import './globals.css';
import { FirebaseClientProvider } from '@/shared/providers/firebase';
import { ThemeProvider } from '@/shared/providers/theme-provider';
import AppLayout from '@/components/app-layout';
import { SidebarProvider } from '@/components/ui/sidebar';
import { WeatherProvider } from '@/shared/providers/weather';
import { ActorProvider } from '@/shared/providers/actor-context';
import { ServiceWorkerRegister } from '@/components/service-worker-register';
import { AccessibilityProvider } from '@/shared/providers/accessibility-provider';
import { FCMProvider } from '@/components/fcm-provider';
import { PostHogProvider } from '@/shared/providers/posthog';

const APP_NAME = 'Spotlight Local';
const APP_DESCRIPTION =
  'Spotlight Local is your AI-powered hyperlocal discovery engine. Find the best coffee shops, restaurants, and hidden gems near you with personalized recommendations.';

const appUrl =
  process.env.NODE_ENV === 'production' && process.env.NEXT_PUBLIC_URL
    ? new URL(process.env.NEXT_PUBLIC_URL)
    : new URL('https://www.spotlight-local.xyz'); // Fallback to a default URL
export const metadata: Metadata = {
  metadataBase: appUrl,
  applicationName: 'Spotlight Local',
  manifest: '/manifest.json',
  title: {
    default: `${APP_NAME} - Your AI Guide to Local Spots`,
    template: `%s | ${APP_NAME}`,
  },
  description: APP_DESCRIPTION,
  alternates: {
    canonical: '/',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Spotlight Local',
  },
  formatDetection: {
    telephone: false,
  },
  keywords: [
    'Spotlight Local',
    'local finder',
    'AI recommendations',
    'best coffee shops near me',
    'local restaurants',
    'hyperlocal discovery',
    'city guide',
    'local events'
  ],
  openGraph: {
    type: 'website',
    siteName: APP_NAME,
    title: {
      default: `${APP_NAME} - Your AI Guide to Local Spots`,
      template: `%s | ${APP_NAME}`,
    },
    description: APP_DESCRIPTION,
    url: appUrl,
    images: [
      {
        url: '/icons/icon-512x512.png',
        width: 512,
        height: 512,
        alt: `${APP_NAME} Logo`,
      }
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: `${APP_NAME} - Your AI Guide to Local Spots`,
    description: APP_DESCRIPTION,
    images: ['/icons/icon-512x512.png'],
  },
};

/**
 * Explicit viewport prevents iOS Safari from auto-zooming when a user
 * focuses an input. We allow user pinch-to-zoom (a11y) but cap the initial
 * scale and use viewport-fit=cover so notched devices render edge-to-edge.
 *
 * Note: iOS only auto-zooms when the focused element's font-size is < 16px.
 * The corresponding base-font rule lives in src/app/globals.css.
 */
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  minimumScale: 1,
  themeColor: '#000000',
  colorScheme: 'dark light',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Establish DNS preconnections and preload typography assets via React 19 APIs
  preconnect('https://fonts.googleapis.com');
  preconnect('https://fonts.gstatic.com');
  preconnect('https://identitytoolkit.googleapis.com');
  preconnect('https://securetoken.googleapis.com');
  preconnect('https://firestore.googleapis.com');

  preinit('https://fonts.googleapis.com/css2?family=Nunito:wght@400;500;600;700;800;900&family=Playfair+Display:ital,wght@0,400..900;1,400..900&display=swap', {
    as: 'style',
  });

  return (
    <html lang="en" suppressHydrationWarning className="h-full">
      <head>
        <meta name="theme-color" content="#000000" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />
        <Script
          id="site-structured-data"
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              '@context': 'https://schema.org',
              '@type': 'WebSite',
              name: APP_NAME,
              url: (appUrl?.toString() ?? 'https://www.spotlight-local.xyz').replace(/\/$/, ''),
              description: APP_DESCRIPTION,
              publisher: {
                '@type': 'Organization',
                name: APP_NAME,
                logo: {
                  '@type': 'ImageObject',
                  url: `${(appUrl?.toString() ?? 'https://www.spotlight-local.xyz').replace(/\/$/, '')}/icons/icon-512x512.png`,
                },
              },
              potentialAction: {
                '@type': 'SearchAction',
                target: `${(appUrl?.toString() ?? 'https://www.spotlight-local.xyz').replace(/\/$/, '')}/search?query={search_term_string}`,
                'query-input': 'required name=search_term_string',
              },
            }),
          }}
        />
      </head>
      <body className="h-full font-sans antialiased overscroll-x-none">
        <PostHogProvider>
          <ThemeProvider attribute="data-theme" defaultTheme="system" enableSystem>
          <FirebaseClientProvider>
            <ServiceWorkerRegister />
            <FCMProvider />
            <WeatherProvider>
              <ActorProvider>
                <AccessibilityProvider>
                  <SidebarProvider>
                    <AppLayout>{children}</AppLayout>
                  </SidebarProvider>
                </AccessibilityProvider>
              </ActorProvider>
            </WeatherProvider>
          </FirebaseClientProvider>
          </ThemeProvider>
        </PostHogProvider>
        <Toaster />
      </body>
    </html>
  );
}

