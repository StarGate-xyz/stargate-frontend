'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { createContext, useContext, type ReactNode } from 'react';
import { Logo } from '@/components/brand';
import { Button, LoadError, Loading, TestnetTag } from '@/components/ui';
import { api } from '@/lib/api';
import type { Merchant } from '@/lib/types';
import { useAction, useApi } from '@/lib/use-api';

const Context = createContext<{ merchant: Merchant; setMerchant: (m: Merchant) => void } | undefined>(undefined);

export function useMerchant() {
  const value = useContext(Context);
  if (!value) throw new Error('useMerchant needs the dashboard shell');
  return value;
}

const LINKS = [
  { href: '/dashboard', label: 'Overview' },
  { href: '/dashboard/courses', label: 'Courses' },
  { href: '/dashboard/invoices', label: 'Invoices' },
  { href: '/dashboard/developers', label: 'Developers' },
  { href: '/dashboard/settings', label: 'Settings' },
];

export function DashboardShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { data, error, reload, setData } = useApi<{ merchant: Merchant }>('/merchants/me');
  const logout = useAction();
  return (
    <div className="min-h-dvh">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex items-center justify-between gap-4 pt-2">
            <div className="flex items-center gap-3"><Logo href="/dashboard" /><TestnetTag /></div>
            <div className="flex min-w-0 items-center gap-2">
              {data && <span className="truncate text-sm text-muted max-sm:hidden">{data.merchant.name}</span>}
              <Button variant="quiet" className="-mr-4" busy={logout.busy} onClick={() => void logout.run(async () => {
                await api('/auth/logout', { method: 'POST' });
                // A full load drops everything this account had on screen.
                window.location.replace('/login');
              })}>Log out</Button>
            </div>
          </div>
          <nav aria-label="Dashboard" className="-mx-2 flex overflow-x-auto">
            {LINKS.map(({ href, label }) => {
              const active = href === '/dashboard' ? pathname === href : pathname.startsWith(href);
              return (
                <Link key={href} href={href} aria-current={active ? 'page' : undefined}
                  className={`inline-flex min-h-11 items-center border-b-2 px-2 font-medium sm:px-3 ${active ? 'border-primary text-ink' : 'border-transparent text-muted hover:text-ink'}`}>
                  {label}
                </Link>
              );
            })}
          </nav>
        </div>
      </header>
      <main id="main" className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {logout.error && <div className="mb-6"><LoadError message={logout.error} onRetry={() => window.location.reload()} /></div>}
        {data ? <Context value={{ merchant: data.merchant, setMerchant: (merchant) => setData({ merchant }) }}>{children}</Context>
          : error ? <LoadError message={error} onRetry={reload} /> : <Loading />}
      </main>
    </div>
  );
}
