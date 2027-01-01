// Plays a whole course in a real browser against a running Stargate, on the real Stellar
// testnet, with practice wallets. Records a video of both sides.
//
//   npm run demo                                  (in stargate-backend)
//   BASE_URL=http://localhost:3400 OUT=/tmp/demo node scripts/live-demo.mjs
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';

const BASE = process.env.BASE_URL ?? 'http://localhost:3400';
const OUT = process.env.OUT ?? 'test-results/live-demo';
mkdirSync(OUT, { recursive: true });
const started = Date.now();
const say = (msg) => console.log(`${((Date.now() - started) / 1000).toFixed(1).padStart(6)}s  ${msg}`);
const pause = (ms) => new Promise((done) => setTimeout(done, ms));
const password = `demo-${Math.random().toString(36).slice(2)}-pass`;
const SLOW = 150_000;

const browser = await chromium.launch();
const open = async (name) => {
  const context = await browser.newContext({ viewport: { width: 960, height: 1080 }, recordVideo: { dir: OUT, size: { width: 960, height: 1080 } } });
  const page = await context.newPage();
  page.on('pageerror', (e) => { console.error(`${name}: ${e.message}`); process.exitCode = 1; });
  return page;
};
const title = (page, text) => page.getByRole('heading', { level: 1, name: text }).waitFor({ timeout: SLOW });
/** An error on the page. Next.js keeps an empty alert of its own, which isn't one. */
const trouble = (page) => page.getByRole('alert').filter({ hasText: /\S/ }).first();
/** One signed step, repeated if the test network was too slow to answer. */
async function step(page, button, done) {
  for (let i = 0; i < 4; i++) {
    await page.getByRole('button', { name: button }).click();
    await pause(1200);
    await page.getByRole('button', { name: 'Try it with a practice wallet' }).click();
    const failed = trouble(page).waitFor({ timeout: SLOW }).then(() => true, () => false);
    if (await Promise.race([title(page, done).then(() => false), failed]) === false) return;
    say(`again: ${await trouble(page).innerText()}`);
  }
  throw new Error(`"${button}" never worked`);
}

const ada = await open('tutor');
const video = Date.now();
await ada.goto(BASE);
await pause(3500);
await ada.getByRole('link', { name: 'Create your first course' }).first().click();
await ada.getByLabel('Your name or tutoring school').fill('Ada');
await ada.getByLabel('Email').fill(`demo-${Date.now()}@example.com`);
await ada.getByLabel('Password').fill(password);
await ada.getByRole('button', { name: 'Create account' }).click();
await ada.getByLabel('I saved it somewhere safe').check();
await ada.getByRole('button', { name: 'Continue' }).click();
for (let i = 0; ; i++) {
  await ada.getByLabel('Your password').fill(password);
  await ada.getByRole('button', { name: 'Make a practice wallet' }).click();
  const next = await Promise.race([ada.getByLabel('What will you teach?').waitFor({ timeout: SLOW }).then(() => 'ok'), trouble(ada).waitFor({ timeout: SLOW }).then(() => 'again', () => 'again')]);
  if (next === 'ok') break;
  if (i === 3) throw new Error('No practice wallet');
  say(`again: ${await trouble(ada).innerText()}`);
}
say('tutor has a practice wallet');
await ada.getByLabel('What will you teach?').fill('IGCSE maths, 8 lessons');
await ada.getByLabel('Price in dollars').fill('5');
await pause(1000);
await ada.getByRole('button', { name: 'Create link' }).click();
await title(ada, 'Don’t teach yet');
say('the light is grey');
await pause(2500);
await ada.screenshot({ path: `${OUT}/1-grey.png` });

const client = await open('student');
say(`student joins ${((Date.now() - video) / 1000).toFixed(1)} s into the video`);
await client.goto(`${BASE}/course/${ada.url().split('/').pop()}`);
await title(client, 'Lock $5.00 so Ada can start teaching');
await pause(2500);
await client.screenshot({ path: `${OUT}/2-student.png` });
await step(client, 'Lock $5.00', '$5.00 is locked. Ada can start teaching.');
say('the student locked the price');
await title(ada, '$5.00 is locked for you. Start teaching.');
say('the tutor sees green');
await pause(3000);
await ada.screenshot({ path: `${OUT}/3-green.png` });
await step(ada, 'I’ve taught every lesson', 'Lessons finished. The money is still locked for you.');
say('delivered');
await title(client, 'Ada says the lessons are finished');
await pause(2500);
await client.screenshot({ path: `${OUT}/4-check.png` });
await step(client, 'Approve and pay $5.00', 'This course is finished');
say('approved');
await title(ada, 'You were paid $5.00');
await pause(3500);
await ada.screenshot({ path: `${OUT}/5-paid.png` });
say('PASS');
for (const [name, page] of [['tutor', ada], ['student', client]]) { await page.context().close(); await page.video().saveAs(`${OUT}/${name}.webm`); }
await browser.close();
