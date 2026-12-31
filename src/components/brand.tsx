import Link from 'next/link';

export function Logo({ href = '/' }: { href?: string }) {
  return (
    <Link href={href} className="inline-flex min-h-11 items-center gap-2 text-lg font-bold tracking-tight">
      <svg aria-hidden="true" viewBox="0 0 32 32" className="size-7">
        <path d="M8 27V15a8 8 0 0 1 16 0v12" fill="none" strokeWidth="3.5" strokeLinecap="round" className="stroke-primary" />
        <path d="M3 21h26" strokeWidth="3" strokeLinecap="round" className="stroke-mint" />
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
        <p>Stargate runs on Stellar testnet. Testnet USDC has no value.</p>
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
