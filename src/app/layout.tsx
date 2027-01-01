import type { Metadata, Viewport } from 'next';
import { IBM_Plex_Mono, Schibsted_Grotesk } from 'next/font/google';
import { headers } from 'next/headers';
import { appUrl } from '@/lib/env';
import './globals.css';

const sans = Schibsted_Grotesk({ subsets: ['latin'], variable: '--font-schibsted', display: 'swap' });
const mono = IBM_Plex_Mono({ subsets: ['latin'], weight: ['400', '500'], variable: '--font-plex-mono', display: 'swap' });

const description = 'For independent tutors. Your student locks the full course fee before the first lesson. You are paid when they approve, or when they go quiet. Open source, on Stellar testnet today.';

export const metadata: Metadata = {
  metadataBase: new URL(appUrl()),
  title: { default: 'Stargate: don’t teach until it’s green', template: '%s · Stargate' },
  description,
  openGraph: { type: 'website', siteName: 'Stargate', title: 'Don’t teach until it’s green', description },
  twitter: { card: 'summary_large_image' },
};

export const viewport: Viewport = {
  themeColor: [{ media: '(prefers-color-scheme: light)', color: '#faf8f2' }, { media: '(prefers-color-scheme: dark)', color: '#101b16' }],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Every page is rendered per request, so each one gets a fresh CSP nonce.
  await headers();
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`}>
      <body>
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-10 focus:rounded-control focus:bg-surface focus:px-4 focus:py-2">Skip to content</a>
        {children}
      </body>
    </html>
  );
}
