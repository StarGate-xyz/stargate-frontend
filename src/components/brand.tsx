import Link from 'next/link';

export function Logo({ href = '/' }: { href?: string }) {
  return (
    <Link href={href} className="inline-flex min-h-11 items-center gap-2 text-lg font-bold tracking-tight">
      <svg aria-hidden="true" viewBox="0 0 32 32" className="size-7">
        {/* A graduation cap. Its tassel is the green light. */}
        <path d="M8 16v6c0 2.6 3.6 4.5 8 4.5s8-1.9 8-4.5v-6" fill="none" strokeWidth="3" strokeLinecap="round" className="stroke-link" />
        <path d="M16 4 30 11 16 18 2 11Z" className="fill-link" />
        <path d="M28.5 11.5V20" strokeWidth="2" className="stroke-go" />
        <circle cx="28.5" cy="22.5" r="3" className="fill-go" />
      </svg>
      Stargate
    </Link>
  );
}

const GITHUB = 'https://github.com/StarGate-xyz';
const NAV = 'inline-flex min-h-11 items-center hover:underline underline-offset-4';

export function SiteHeader() {
  return (
    <header className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 px-4 py-3 sm:px-6">
      <Logo />
      <nav aria-label="Main" className="flex items-center gap-4 font-medium sm:gap-6">
        <Link href="/docs" className={NAV}>Docs</Link>
        <a href={GITHUB} className={`${NAV} max-sm:hidden`}>GitHub</a>
        <Link href="/login" className={NAV}>Log in</Link>
      </nav>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-sm text-muted sm:px-6 md:flex-row md:items-center md:justify-between">
        <p>Stargate is for independent tutors and their students. It runs on Stellar testnet. Testnet USDC has no value.</p>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-6">
          <Link href="/docs" className={NAV}>Docs</Link>
          <a href={GITHUB} className={NAV}>GitHub</a>
          <Link href="/terms" className={NAV}>Terms</Link>
          <Link href="/privacy" className={NAV}>Privacy</Link>
        </nav>
      </div>
    </footer>
  );
}
