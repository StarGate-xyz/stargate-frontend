import type { NextConfig } from 'next';

const apiUrl = (process.env.API_URL ?? 'http://localhost:3001').replace(/\/+$/, '');

// The Content-Security-Policy carries a per-request nonce, so it is set in src/proxy.ts.
const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  // Checkout URLs must not leak to block explorers, wallets or Horizon.
  { key: 'Referrer-Policy', value: 'same-origin' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
  // Albedo answers through window.opener, so the popup must keep its link to us.
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' },
];

const config: NextConfig = {
  // Runs as a long-lived Node server: `npm start`, or the Dockerfile.
  output: 'standalone',
  poweredByHeader: false,
  reactStrictMode: true,
  agentRules: false,
  headers: async () => [{ source: '/:path*', headers: securityHeaders }],
  // The API is served from our own origin so its session cookie is first-party.
  rewrites: async () => [{ source: '/api/v1/:path*', destination: `${apiUrl}/api/v1/:path*` }],
};

export default config;
