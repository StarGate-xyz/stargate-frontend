import type { Metadata } from 'next';
import { LegalPage } from '@/components/prose';

export const metadata: Metadata = { title: 'Terms' };

export default function TermsPage() {
  return (
    <LegalPage title="Terms">
      <h2>What this is</h2>
      <p>Stargate is open source software that creates USDC invoices on the Stellar network and reports when they are paid. The service at this address runs on Stellar testnet, for trying things out. Testnet USDC and XLM have no value.</p>
      <h2>Your money</h2>
      <p>Stargate never holds funds. Payments go from the payer’s wallet to the merchant’s account and can’t be reversed by us. Refunds are between the merchant and the payer.</p>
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
