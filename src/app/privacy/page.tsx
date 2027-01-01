import type { Metadata } from 'next';
import { LegalPage } from '@/components/prose';

export const metadata: Metadata = { title: 'Privacy' };

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy">
      <h2>If you have a tutor account</h2>
      <p>We store your name or school’s name, email address, payout address, courses, invoices, webhook addresses and delivery results. Passwords, recovery codes and API keys are stored as one-way hashes, so we can’t read them.</p>
      <h2>If you pay for lessons</h2>
      <p>We receive your wallet address and check it against an on-chain compliance contract. Once your payment is on the ledger, we store its address, amount and transaction ID with the invoice, and the tutor can see them.</p>
      <h2>What is public</h2>
      <p>Stellar is a public ledger. Every payment, with its addresses and amount, can be seen by anyone and can’t be deleted. Anyone with a course link can see the tutor’s name, the course title, its price and its status. Don’t put a student’s name in a course title. Anyone with a payment link can see the tutor’s name and the invoice’s amount, description and status.</p>
      <h2>Cookies and browser storage</h2>
      <p>We set one cookie, which keeps tutors logged in for up to seven days. The checkout page keeps a note of a payment you sent until you close the tab, so you don’t pay twice. There are no analytics or advertising trackers.</p>
      <h2>Other services</h2>
      <p>Your browser sends signed payments directly to Horizon, a Stellar network server run by the Stellar Development Foundation. If you use a wallet or open a block explorer, their own policies apply. Like any web server, ours sees your IP address, which is used to limit abuse.</p>
    </LegalPage>
  );
}
