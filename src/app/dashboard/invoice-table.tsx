import Link from 'next/link';
import { StatusBadge } from '@/components/ui';
import { formatUsdc } from '@/lib/amount';
import { formatDate, shorten } from '@/lib/format';
import type { Invoice } from '@/lib/types';

/** What a merchant would call this invoice. */
export const invoiceName = (i: Pick<Invoice, 'id' | 'reference' | 'description'>): string => i.reference || i.description || `Invoice ${shorten(i.id, 8, 0)}`;

export function InvoiceTable({ invoices }: { invoices: Invoice[] }) {
  return (
    <ul className="divide-y divide-line rounded-card border border-line bg-surface">
      {invoices.map((i) => (
        <li key={i.id}>
          <Link href={`/dashboard/invoices/${i.id}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-sunken sm:grid-cols-[minmax(0,1fr)_minmax(9rem,auto)_10rem]">
            <span className="min-w-0">
              <span className="block truncate font-semibold">{invoiceName(i)}</span>
              <span className="block text-sm text-muted">{formatDate(i.created_at)}</span>
            </span>
            <span className="justify-self-end sm:order-last"><StatusBadge status={i.status} cancelling={i.cancelling} /></span>
            <span className="font-semibold max-sm:col-span-2 max-sm:row-start-2 sm:text-right">{formatUsdc(i.amount_usdc)} USDC</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
