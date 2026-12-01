const path = require('path');
const withPWA = require('@ducanh2912/next-pwa').default({
  dest: 'public',
  disable: process.env.NODE_ENV === 'development',
  register: true,
  skipWaiting: true,
});

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Emit a self-contained server bundle for the Docker image (no App Hosting).
  output: 'standalone',
  outputFileTracingRoot: path.join(__dirname),
  images: {
    formats: ['image/avif', 'image/webp'],
    // The favicon is a local, script-free SVG; allow it through the optimizer so
    // existing <Image src="/icon.svg" /> call sites keep working.
    dangerouslyAllowSVG: true,
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
    deviceSizes: [360, 414, 640, 750, 828, 1080, 1200, 1440, 1920],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'maps.googleapis.com',
      },
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
      },
      {
        protocol: 'https',
        hostname: 'firebasestorage.googleapis.com',
      },
      {
        protocol: 'https',
        hostname: '*.firebasestorage.app',
      },
      {
        protocol: 'https',
        hostname: 'lh3.googleusercontent.com',
      },
    ],
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-eval' 'unsafe-inline' 'wasm-unsafe-eval' https://*.googleapis.com https://*.google.com https://*.gstatic.com https://www.googletagmanager.com https://*.firebaseapp.com https://*.firebase.com https://js.stripe.com https://*.posthog.com",
              "script-src-elem 'self' 'unsafe-inline' https://*.googleapis.com https://*.google.com https://*.gstatic.com https://www.googletagmanager.com https://*.firebaseapp.com https://*.firebase.com https://js.stripe.com https://*.posthog.com",
              "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
              "font-src 'self' data: https://fonts.gstatic.com",
              "img-src 'self' data: blob: https://*.tile.openstreetmap.org https://*.googleapis.com https://*.googleusercontent.com https://*.gstatic.com https://*.ggpht.com https://*.firebasestorage.app https://firebasestorage.googleapis.com https://*.storage.googleapis.com https://images.unsplash.com https://*.google.com https://*.posthog.com",
              "media-src 'self' data: blob: https://*.firebasestorage.app https://firebasestorage.googleapis.com https://*.storage.googleapis.com",
              "connect-src 'self' https://*.googleapis.com https://*.google.com https://*.gstatic.com https://*.firebaseio.com https://*.firebasestorage.app https://firebasestorage.googleapis.com https://*.storage.googleapis.com https://*.firebaseapp.com https://*.cloudfunctions.net https://*.run.app https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://firebaseinstallations.googleapis.com https://firebaseremoteconfig.googleapis.com https://content-firebaseappcheck.googleapis.com https://firebaseappcheck.googleapis.com https://generativelanguage.googleapis.com https://app.ticketmaster.com https://api.stripe.com https://nominatim.openstreetmap.org https://overpass-api.de wss://*.firebaseio.com wss://*.googleapis.com https://*.google-analytics.com https://analytics.google.com https://stats.g.doubleclick.net https://*.posthog.com",
              "frame-ancestors 'none'",
              "frame-src 'self' https://www.openstreetmap.org https://*.firebaseapp.com https://*.google.com https://www.google.com/recaptcha/ https://recaptcha.google.com https://js.stripe.com https://hooks.stripe.com",
              "worker-src 'self' blob:",
              "object-src 'none'",
              "base-uri 'self'",
              "form-action 'self' https://*.firebaseapp.com",
            ].join('; '),
          },
          // Permissive CORS for API routes — needed for cross-origin
          // requests from mobile browsers and restrictive ISPs (e.g. Spectrum).
          {
            key: 'Access-Control-Allow-Origin',
            value: '*',
          },
          {
            key: 'Access-Control-Allow-Methods',
            value: 'GET, POST, PUT, DELETE, OPTIONS',
          },
          {
            key: 'Access-Control-Allow-Headers',
            value: 'Content-Type, Content-Length, Authorization, X-Requested-With, X-Firebase-AppCheck, X-Firebase-GMPID, X-Firebase-Client, X-Goog-Upload-Protocol, X-Goog-Upload-Command, X-Goog-Upload-Header-Content-Length, X-Goog-Upload-Header-Content-Type, X-Goog-Upload-Offset, X-Goog-Resumable',
          },
          // Prevent MIME sniffing — some ISP proxies mutate content-types
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          // Clickjacking protection fallback for browsers that don't support CSP frame-ancestors
          {
            key: 'X-Frame-Options',
            value: 'DENY',
          },
          // Referrer privacy — only send origin, never full URL with query params
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
        ],
      },
      // ── CDN edge-caching for hashed build assets (JS, CSS chunks) ──
      // Next.js uses content hashes in _next/static filenames so these
      // are safe to cache indefinitely at every edge node worldwide.
      {
        source: '/_next/static/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
      // ── Fonts and other truly-static public assets ──
      {
        source: '/fonts/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
      {
        source: '/:path*.(ico|svg|png|jpg|jpeg|webp|avif|woff|woff2)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=86400, stale-while-revalidate=604800',
          },
        ],
      },
      // ── Public pages: serve from CDN, revalidate in background ──
      // This lets the global CDN serve cached HTML from the nearest edge
      // while silently refreshing from the origin in the background.
      {
        source: '/(|features|for-businesses|get-started|install-app|privacy|offline)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, s-maxage=3600, stale-while-revalidate=86400',
          },
        ],
      },
    ];
  },
  experimental: {
    optimizePackageImports: [
      'lucide-react',
      'framer-motion',
      'date-fns',
      'recharts',
      'firebase/firestore',
      'firebase/auth',
      'firebase/storage',
      '@radix-ui/react-icons',
    ],
  },
  webpack: (config, { isServer }) => {
    config.resolve.extensions.push('.ts', '.tsx');
    
    // from next.config.ts
    if (config.resolve) {
      config.resolve.alias = {
        ...(config.resolve.alias || {}),
        '@': path.resolve(__dirname, './src'),
        'src': path.join(__dirname, 'src'),
      };
    }

    if (!config.ignoreWarnings) {
      config.ignoreWarnings = [];
    }
    config.ignoreWarnings.push(
      { module: /node_modules\/@opentelemetry\// },
      { module: /node_modules\/require-in-the-middle\// },
      { file: /node_modules\/@opentelemetry\// },
      { file: /node_modules\/require-in-the-middle\// },
      { module: /node_modules\/@protobufjs\// },
      { file: /node_modules\/@protobufjs\// }
    );
    return config;
  },
};

module.exports = withPWA(nextConfig);
