import { execFileSync, spawnSync } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { expect, it } from 'vitest';
import { VERIFY_NODE, VERIFY_PYTHON } from '@/lib/snippets';
import { safeNext } from '@/lib/use-api';

// The published samples are executed as they are, against the scheme in API.md.
const body = '{"type":"invoice.paid","data":{"reference":"café"}}';
const nowSeconds = Math.floor(Date.now() / 1000);
const mac = (secret: string, t: number | string, raw = body) => createHmac('sha256', secret).update(`${t}.${raw}`).digest('hex');
const cases: [name: string, raw: string, header: string | null, valid: boolean][] = [
  ['one signature', body, `t=${nowSeconds},v1=${mac('new', nowSeconds)}`, true],
  ['rotation, ours first', body, `t=${nowSeconds},v1=${mac('new', nowSeconds)},v1=${mac('old', nowSeconds)}`, true],
  ['rotation, ours second', body, `t=${nowSeconds},v1=${mac('old', nowSeconds)},v1=${mac('new', nowSeconds)}`, true],
  ['wrong secret', body, `t=${nowSeconds},v1=${mac('old', nowSeconds)}`, false],
  ['changed body', `${body} `, `t=${nowSeconds},v1=${mac('new', nowSeconds)}`, false],
  ['changed time', body, `t=${nowSeconds + 1},v1=${mac('new', nowSeconds)}`, false],
  ['replayed later', body, `t=${nowSeconds - 900},v1=${mac('new', nowSeconds - 900)}`, false],
  ['no signature', body, `t=${nowSeconds}`, false],
  ['short signature', body, `t=${nowSeconds},v1=abcd`, false],
  ['not hex, not ASCII', body, `t=${nowSeconds},v1=é`, false],
  ['odd timestamp', body, `t=²,v1=${mac('new', '²')}`, false],
  ['empty', body, '', false],
  ['missing', body, null, false],
];

it('Node sample', () => {
  const code = `${VERIFY_NODE}\nconst cases = JSON.parse(process.argv[1]);\nconsole.log(JSON.stringify(cases.map(([, raw, header]) => verify(Buffer.from(raw), header ?? undefined, 'new'))));`;
  const out = JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', code, JSON.stringify(cases)], { encoding: 'utf8' })) as boolean[];
  expect(cases.map(([name], i) => [name, out[i]])).toEqual(cases.map(([name, , , valid]) => [name, valid]));
});

it.skipIf(spawnSync('python3', ['--version']).status !== 0)('Python sample', () => {
  const code = `${VERIFY_PYTHON}\n\nimport json, sys\nprint(json.dumps([verify(raw.encode(), header, "new") for _, raw, header, _ in json.loads(sys.argv[1])]))`;
  const out = JSON.parse(execFileSync('python3', ['-c', code, JSON.stringify(cases)], { encoding: 'utf8' })) as boolean[];
  expect(cases.map(([name], i) => [name, out[i]])).toEqual(cases.map(([name, , , valid]) => [name, valid]));
});

it('only follows dashboard paths after login', () => {
  expect(safeNext('/dashboard/invoices?status=paid')).toBe('/dashboard/invoices?status=paid');
  for (const bad of [undefined, '', 'https://evil.example', '//evil.example', '/dashboard//evil.example', '/dashboardevil', '/\\evil.example', '/pay/x', 'javascript:alert(1)']) expect(safeNext(bad)).toBe('/dashboard');
});
