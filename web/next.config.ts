import * as dns from 'dns';
try {
  dns.setDefaultResultOrder('ipv4first');
} catch {}

import type { NextConfig } from "next";
import { assertPublicSupabaseKeys } from "./lib/shared/database-safety.mjs";

assertPublicSupabaseKeys(process.env);

const nextConfig: NextConfig = {
  experimental: {
    optimizePackageImports: ["lucide-react", "recharts", "date-fns", "framer-motion", "radix-ui"],
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'api.dicebear.com',
        port: '',
        pathname: '/**',
      },
    ],
  },

  async headers() {
    const isProduction = process.env.NODE_ENV === 'production';
    const allowLoopback =
      !isProduction ||
      process.env.SIMPLUXE_APP_ENV === 'test' ||
      process.env.SIMPLUXE_APP_ENV === 'development';
    const connectSrc = allowLoopback
      ? "connect-src 'self' https: wss: http://localhost:* http://127.0.0.1:* ws://localhost:* ws://127.0.0.1:*"
      : "connect-src 'self' https: wss:";
    const csp = [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "img-src 'self' data: blob: https:",
      "font-src 'self' data: https://fonts.gstatic.com",
      connectSrc,
      "frame-src 'self' https://accounts.google.com",
    ].join('; ') + ';';

    return [
      {
        source: '/(.*)',
        headers: [
          {
            key: 'Content-Security-Policy',
            value: csp,
          },
          ...(isProduction
            ? [
                {
                  key: 'Strict-Transport-Security',
                  value: 'max-age=63072000; includeSubDomains; preload',
                },
              ]
            : []),
          {
            key: 'X-Frame-Options',
            value: 'SAMEORIGIN',
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=()',
          },
          {
            // Required for OAuth popup: prevents the browser from severing window.opener
            // after the popup navigates cross-origin (login → Google → Supabase → callback).
            // Without this, Vercel may default to same-origin COOP, breaking postMessage,
            // BroadcastChannel, and localStorage communication from popup back to parent.
            key: 'Cross-Origin-Opener-Policy',
            value: 'unsafe-none',
          },
          {
            // Allow the callback page to load cross-origin resources (Google fonts, etc.)
            // without being blocked by CORP restrictions.
            key: 'Cross-Origin-Resource-Policy',
            value: 'cross-origin',
          },
        ],
      },
      {
        // Keep verification tokens private: override global Referrer-Policy for verify API
        source: '/api/verify/:path*',
        headers: [
          {
            key: 'Referrer-Policy',
            value: 'no-referrer',
          },
        ],
      },
    ];
  },
};

import withBundleAnalyzer from '@next/bundle-analyzer';

const bundleAnalyzer = withBundleAnalyzer({
  enabled: process.env.ANALYZE === 'true',
});

export default bundleAnalyzer(nextConfig);
