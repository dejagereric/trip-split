// Browser test: on-phone demo mode (no Supabase). Everything stays editable; inactive trips and
// delete work locally.
const { chromium, devices } = require('playwright');
const BASE = process.env.TRIPSPLIT_BASE || 'http://localhost:8766/';
let failures = 0;
const check = (l, c, x = '') => { console.log(`${c ? 'ok  ' : 'FAIL'} ${l}${x ? ' — ' + x : ''}`); if (!c) failures++; };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ ...devices['Pixel 7'] });
  await ctx.route('**/js/config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: "export const CONFIG={defaultCurrency:'USD',supabaseUrl:'',supabaseAnonKey:'',googleClientId:''};" }));
  await ctx.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ contentType: 'text/css', body: '' }));
  const p = await ctx.newPage(); const errs = [], dialogs = [];
  p.on('pageerror', (e) => errs.push(e.message)); p.on('dialog', (d) => { dialogs.push(d.message()); d.accept(); });
  const go = async (s) => { await p.click(`[data-action="go"][data-screen="${s}"] >> nth=0`); await p.waitForTimeout(300); };
  await p.goto(BASE); await p.waitForTimeout(800);
  await p.click('[data-action="loadSample"]'); await p.waitForTimeout(800);
  const text = (sel) => p.locator(sel).innerText();
  const bal = await text('#main');
  check('Balances shows what each person owes or is owed, and what they spent', /Eric\s+Spent \D*1,860\.00\s+Is owed\s+\D*825\.40/.test(bal) && /Maya\s+Spent \D*560\.50\s+Owes\s+\D*443\.10/.test(bal) && /Jon\s+Spent \D*396\.30\s+Owes\s+\D*382\.30/.test(bal), bal.replace(/\s+/g, ' ').slice(0, 160));
  check('Balances leaves out shared spending and who pays whom', !/Shared spending|squared up| pays /.test(bal) && !(await p.locator('.tally').count()));
  check('Not square while money is owed', !/Everyone is square/.test(bal));
  await go('ledger');
  check('Ledger shows shared spending', /Shared spending so far\s+\D*2,816\.80/.test(await text('#main')));
  await p.click('[data-action="filter"] >> nth=1'); await p.waitForTimeout(200);
  check('Filtering by person shows their totals instead', !/Shared spending/.test(await text('#main')) && /Benefitted/.test(await text('#main')));
  await p.click('[data-action="filter"] >> nth=0');
  await go('settle');
  while (await p.locator('[data-action="record"]').count()) { await p.click('[data-action="record"] >> nth=0'); await p.waitForTimeout(300); }
  await go('balances');
  check('Everyone is square once all is paid', /Everyone is square right now\./.test(await text('#main')) && (await p.locator('.bal-card .bal-lbl').allInnerTexts()).every((t) => t === 'Settled up'));
  await go('ledger');
  await p.locator('.card.entry .entry-head').filter({ hasText: 'Surf lessons' }).click(); await p.waitForTimeout(200);
  check('Expenses keep Edit and Delete', (await p.locator('[data-action="editExpense"]').count()) >= 1 && (await p.locator('[data-action="del"]').count()) >= 1);
  await go('trips');
  const trips = await p.locator('.trip-card').count();
  check('Every trip has Edit', (await p.locator('[data-action="editTrip"]').count()) === trips);
  await go('categories');
  check('Categories can be reordered', (await p.locator('[data-action="moveCat"]').count()) > 0);
  await go('trips');
  await p.click('[data-action="editTrip"] >> nth=0'); await p.waitForTimeout(300);
  await p.click('[data-action="setTripActive"]'); await p.waitForTimeout(400);
  check('Mark inactive moves the trip to the Inactive section', /Inactive trips \(1\)/.test(await p.locator('body').innerText()) && (await p.locator('.trip-card').count()) === trips);
  await p.click('[data-action="editTrip"] >> nth=0'); await p.waitForTimeout(300);
  await p.click('[data-action="deleteTrip"]'); await p.waitForTimeout(600);
  check('Delete removes a trip, with a plain confirmation', (await p.locator('.trip-card').count()) === trips - 1 && /for everyone\? This can’t be undone\./.test(dialogs.at(-1) || ''), dialogs.at(-1));
  check('No page errors', errs.length === 0, errs.join(' | '));
  await b.close(); console.log(failures ? `\n${failures} FAILED` : '\nall passed'); process.exit(failures ? 1 : 0);
})();
