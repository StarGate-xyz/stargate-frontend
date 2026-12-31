import { describe, expect, it } from 'vitest';
import { amountProblem, exactAmount, formatUsdc, toStroops } from '@/lib/amount';

describe('formatUsdc', () => {
  it.each([
    ['12.5000000', '12.50'], ['0.0000001', '0.0000001'], ['1234567.8900000', '1,234,567.89'], ['100', '100.00'], ['0.0000000', '0.00'],
    // Would lose digits as a float.
    ['922337203685.4775807', '922,337,203,685.4775807'], ['9007199254740993.1', '9,007,199,254,740,993.10'],
  ])('%s is shown as %s', (input, shown) => expect(formatUsdc(input)).toBe(shown));
  it('leaves text it does not understand alone', () => expect(formatUsdc('n/a')).toBe('n/a'));
});

describe('exactAmount', () => {
  it.each([['12.5000000', '12.5'], ['12.0000000', '12'], ['0.1000001', '0.1000001'], ['007.10', '7.1']])('%s becomes %s', (a, b) => expect(exactAmount(a)).toBe(b));
});

it('toStroops is exact and strict', () => {
  expect(toStroops('0.1')).toBe(1_000_000n);
  expect(toStroops('922337203685.4775807')).toBe(9_223_372_036_854_775_807n);
  for (const bad of ['', '1.', '.5', '-1', '1e3', '1.00000001', ' 1']) expect(() => toStroops(bad)).toThrow();
});

describe('amountProblem', () => {
  it.each(['1', '0.0000001', ' 12.50 ', '922337203685.4775807'])('accepts %s', (v) => expect(amountProblem(v)).toBeUndefined());
  it.each(['', '0', '0.00', '-5', '1,000', '1e5', '1.123456789', 'abc', '922337203685.4775808', '.5'])('explains %s', (v) => expect(amountProblem(v)).toMatch(/\.$/));
});
