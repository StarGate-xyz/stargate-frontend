/** USDC amounts are decimal strings with up to 7 places. They are never turned into floats. */
const AMOUNT = /^(\d+)(?:\.(\d{1,7}))?$/;

export function toStroops(value: string): bigint {
  const m = AMOUNT.exec(value);
  if (!m) throw new Error(`Not a USDC amount: ${value}`);
  return BigInt(m[1]!) * 10_000_000n + BigInt((m[2] ?? '').padEnd(7, '0'));
}

/** Shortest exact form: "12.5000000" becomes "12.5". This is what wallets are given. */
export function exactAmount(value: string): string {
  const stroops = toStroops(value);
  const fraction = (stroops % 10_000_000n).toString().padStart(7, '0').replace(/0+$/, '');
  const whole = (stroops / 10_000_000n).toString();
  return fraction ? `${whole}.${fraction}` : whole;
}

/** For display: at least two decimals, never rounded, grouped thousands. */
export function formatUsdc(value: string): string {
  let exact: string;
  try { exact = exactAmount(value); } catch { return value; }
  const [whole = '0', fraction = ''] = exact.split('.');
  return `${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${fraction.padEnd(2, '0')}`;
}

/** Largest amount a Stellar payment can carry (a signed 64-bit count of stroops). */
const MAX_STROOPS = 9_223_372_036_854_775_807n;

/** An error sentence, or undefined when the text is a payable amount. */
export function amountProblem(input: string): string | undefined {
  const value = input.trim();
  if (!value) return 'Enter an amount.';
  if (value.includes(',')) return 'Use a point for decimals and no thousands separator, like 1250.50.';
  if (/^\d+\.\d{8,}$/.test(value)) return 'USDC has at most 7 decimal places.';
  if (!AMOUNT.test(value)) return 'Enter a number, like 25 or 12.50.';
  const stroops = toStroops(value);
  if (stroops === 0n) return 'The amount must be more than zero.';
  if (stroops > MAX_STROOPS) return 'That amount is too large.';
  return undefined;
}
