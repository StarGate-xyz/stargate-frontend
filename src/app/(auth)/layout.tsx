import { Logo } from '@/components/brand';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col px-4 py-3">
      <header><Logo /></header>
      <main id="main" className="flex-1 py-8 sm:py-14">{children}</main>
      <p className="py-4 text-sm text-muted">Stargate runs on Stellar testnet. Testnet USDC has no value.</p>
    </div>
  );
}
