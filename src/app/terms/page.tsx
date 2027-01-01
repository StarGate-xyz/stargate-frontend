import type { Metadata } from 'next';
import { LegalPage } from '@/components/prose';

export const metadata: Metadata = { title: 'Terms' };

export default function TermsPage() {
  return (
    <LegalPage title="Terms">
      <h2>What this is</h2>
      <p>Stargate is open source software that lets a student lock the price of a course before the lessons start, and creates plain USDC invoices, on the Stellar network. The service at this address runs on Stellar testnet, for trying things out. Testnet USDC and XLM have no value.</p>
      <h2>Your money</h2>
      <p>Invoice payments go straight from the payer’s wallet to the tutor’s account. Refunds are between the two of them.</p>
      <p>The price of a course waits in a public contract until the course ends. The contract has no owner, so we can’t move, freeze or return that money. On testnet we act as the referee: if both sides disagree, we decide how that one payment is split. The contract has not been audited.</p>
      <h2>Students under 18</h2>
      <p>A parent or guardian should agree the course, hold the wallet and make the payment. Stargate doesn’t check tutors’ identity or qualifications, so check them yourself before any lesson.</p>
      <h2>Your account</h2>
      <ul>
        <li>Keep your password, recovery code, API keys and webhook secrets private.</li>
        <li>Check your payout address. We can’t recover a payment sent to an address you entered by mistake.</li>
        <li>If you lose both your password and your recovery code, we can’t restore access.</li>
      </ul>
      <h2>Fair use</h2>
      <p>Don’t use the service to break the law, to deceive people, or to attack it or others. We may close accounts that do.</p>
      <h2>No guarantees</h2>
      <p>This is a beta, provided as is. It may be unavailable, change or be reset, and test data may be deleted. Don’t rely on it for real business.</p>
      <h2>The code</h2>
      <p>The source code is available under the MIT license at <a href="https://github.com/StarGate-xyz" className="text-link underline underline-offset-4">github.com/StarGate-xyz</a>.</p>
    </LegalPage>
  );
}
