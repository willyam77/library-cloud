/* Library-Cloud — verification of the separated build (frontend/ + backend/).
 *
 * Boots frontend/index.html over file:// in headless Chromium (Playwright) and
 * checks boot, guest access, UI login, the borrow flow (BR-1/BR-2), return,
 * Redis cache, LoadBalancer alternation, Sentinel flow control, circuit
 * breaker, Nacos config hot refresh and JWT auth — 22 checks total.
 *
 * Run:   NODE_PATH=$(npm root -g) node scripts/verify_split.js
 * Needs: playwright (npm i -g playwright && npx playwright install chromium).
 *
 * If a vendored CDN copy exists at /tmp/cdn (vue.js, ep.js, ep.css, icons.js)
 * it is served locally to keep the run hermetic; otherwise the real CDN is
 * used — the app itself always references the CDN. */
const { chromium } = require('playwright');
const fs = require('fs');

const URL = 'file://' + require('path').resolve(__dirname, '../frontend/index.html');
const CDN = '/tmp/cdn/';
let passed = 0, failed = 0;
function check(name, ok, extra) {
  if (ok) { passed++; console.log(`  PASS  ${name}${extra ? '  [' + extra + ']' : ''}`); }
  else { failed++; console.log(`  FAIL  ${name}${extra ? '  [' + extra + ']' : ''}`); }
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/favicon|net::ERR/.test(m.text())) errors.push('console: ' + m.text()); });

  // hermetic mode: serve CDN assets from a vendored copy when available
  const vend = f => fs.existsSync(CDN + f);
  if (vend('vue.js')) await page.route('**/vue@3.4.21/**', r => r.fulfill({ path: CDN + 'vue.js', contentType: 'application/javascript' }));
  if (vend('ep.js')) await page.route('**/element-plus@2.6.3/dist/index.full.min.js', r => r.fulfill({ path: CDN + 'ep.js', contentType: 'application/javascript' }));
  if (vend('ep.css')) await page.route('**/element-plus@2.6.3/dist/index.css', r => r.fulfill({ path: CDN + 'ep.css', contentType: 'text/css' }));
  if (vend('icons.js')) await page.route('**/icons-vue@2.3.1/**', r => r.fulfill({ path: CDN + 'icons.js', contentType: 'application/javascript' }));
  if (vend('vue.js')) await page.route('**fonts.g**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  if (vend('vue.js')) await page.route('**covers.openlibrary.org**', r => r.abort());
  if (vend('vue.js')) await page.route('**openlibrary.org/**', r => r.abort());

  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => typeof Nacos !== 'undefined' && Nacos.registry.length === 5, null, { timeout: 30000, polling: 200 });
  await page.waitForTimeout(800);

  console.log('--- boot ---');
  check('page loads with no JS errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  const tiles = await page.evaluate(() => document.querySelectorAll('.lc-stat-tile').length);
  check('home view renders stat tiles', tiles >= 4, tiles + ' tiles');
  const instances = await page.evaluate(() => Nacos.registry.length);
  check('Nacos registry holds 5 instances (SC-04)', instances === 5, JSON.stringify(await page.evaluate(() => Nacos.registry.map(i => i.service + ':' + i.port))));
  const logs = await page.evaluate(() => LogStore.lines.length);
  check('request-pipeline logger active', logs > 0, logs + ' lines');

  console.log('--- guest access (public routes) ---');
  const guestList = await page.evaluate(() => http.get('/api/book/api/book/list', { page: 1, size: 5 }));
  check('guest catalogue browse works (A0401 fix)', guestList.code === 0 && guestList.data.total === 16, 'total=' + (guestList.data && guestList.data.total));
  const stats = await page.evaluate(() => http.get('/api/book/api/book/stats'));
  check('public /book/stats aggregate works', stats.code === 0 && stats.data.titles === 16, JSON.stringify(stats.data && { titles: stats.data.titles, copies: stats.data.copies, readers: stats.data.readers }));

  console.log('--- UI login flow ---');
  await page.evaluate(() => go('login'));
  await page.waitForSelector('input[type="password"]', { timeout: 10000 });
  await page.fill('input[placeholder*="admin / reader1"]', 'reader2');
  await page.fill('input[type="password"]', 'reader123');
  await page.click('.lc-card button:has-text("Sign in")');  // the login card's button (topbar has its own "Sign in")
  await page.waitForFunction(() => Session.token && Session.profile, null, { timeout: 8000, polling: 200 }).catch(() => {});
  await page.waitForTimeout(300);
  const who = await page.evaluate(() => Session.profile && Session.profile.realName);
  check('UI login as reader2 succeeds', who === 'Bob Chen', 'profile=' + who);

  console.log('--- core borrow flow (SC-01/02) ---');
  const borrow = await page.evaluate(() => http.post('/api/loan/api/order/borrow/1'));
  check('borrow Clean Code -> aggregated OrderVO', borrow.code === 0 && borrow.data.reader && borrow.data.book && borrow.data.status === 'BORROWED',
    borrow.data ? `loan#${borrow.data.loanId} reader=${borrow.data.reader.username} book="${borrow.data.book.title}"` : borrow.message);
  const dup = await page.evaluate(() => http.post('/api/loan/api/order/borrow/1'));
  check('duplicate borrow rejected BR-2', dup.code === 'B0302', dup.code + ' ' + dup.message);
  const my = await page.evaluate(() => http.get('/api/loan/api/order/my'));
  check('My Loans aggregates loans', my.code === 0 && my.data.length >= 2, my.data.length + ' loans');
  const ret = await page.evaluate(loanId => http.post('/api/loan/api/order/return/' + loanId), borrow.data.loanId);
  check('return restores stock', ret.code === 0 && ret.data.status === 'RETURNED', 'status=' + (ret.data && ret.data.status));

  console.log('--- governance (SC-05/06/07/08) ---');
  const det1 = await page.evaluate(() => BookService.detail(2));
  const hitsBefore = await page.evaluate(() => Redis.cacheStats.hits);
  const det2 = await page.evaluate(() => BookService.detail(2));
  const hitsAfter = await page.evaluate(() => Redis.cacheStats.hits);
  check('book detail served from Redis on 2nd read (SC-07)', hitsAfter > hitsBefore, `hits ${hitsBefore}->${hitsAfter}`);
  const burst = await page.evaluate(async () => {
    const codes = [];
    for (let i = 0; i < 6; i++) { await new Promise(r => setTimeout(r, 550)); const r2 = await http.get('/api/loan/api/order/lb/port'); codes.push(r2.code === 0 ? r2.data.readerPort : r2.code); }
    return codes;
  });
  check('LB round-robin alternates 8071/8072 (SC-06)', burst.filter(x => x === 8071).length > 0 && burst.filter(x => x === 8072).length > 0, burst.join(','));
  const burstFire = await page.evaluate(async () => {
    const codes = [];
    for (let i = 0; i < 12; i++) { const r2 = await http.get('/api/loan/api/order/lb/port'); codes.push(r2.code === 0 ? r2.data.port : r2.code); }
    return codes;
  });
  check('Sentinel flow control trips S0501 (SC: burst-fire)', burstFire.includes('S0501'), burstFire.filter(x => x === 'S0501').length + ' blocked');
  const deg1 = await page.evaluate(() => http.get('/api/loan/api/order/degrade/1'));
  check('circuit breaker fallback S0502 (SC-05)', deg1.code === 'S0502' || (deg1.data && deg1.data.degraded), JSON.stringify(deg1.code || deg1.message).slice(0, 40));
  await page.evaluate(() => Nacos.setConfig('loan.limit.max-active', 2));
  const lim = await page.evaluate(() => http.get('/api/book/api/book/config/loan-limit'));
  check('Nacos config hot refresh w/o restart (SC-08)', lim.code === 0 && lim.data.maxActive === 2, 'maxActive=' + lim.data.maxActive);
  await page.evaluate(() => Nacos.setConfig('loan.limit.max-active', 5));

  console.log('--- auth (SC-03, BR-8) ---');
  const noTok = await page.evaluate(async () => { clearSession(); return http.request('GET', '/api/loan/api/order/my', {}, { silent401: true }); });
  check('no token -> 401 A0401', noTok._401 === true && noTok.code === 'A0401', noTok.code);
  const adminLogin = await page.evaluate(async () => {
    const r = await http.post('/api/reader/auth/login', { username: 'admin', password: 'admin123' });
    setSession(r.data.token, r.data.profile); return r;
  });
  check('admin login issues JWT', adminLogin.code === 0 && adminLogin.data.profile.role === 'ADMIN', adminLogin.data.profile.role);
  const scan = await page.evaluate(() => http.post('/api/loan/api/order/overdue/scan'));
  check('admin overdue scan marks OVERDUE (SC-10, BR-6)', scan.code === 0, JSON.stringify(scan.data));
  const tampered = await page.evaluate(async () => {
    const saved = CURRENT_TOKEN; CURRENT_TOKEN = saved.slice(0, -4) + 'beef';
    const r = await http.request('GET', '/api/loan/api/order/my', {}, { silent401: true });
    CURRENT_TOKEN = saved; return r;
  });
  check('tampered token -> 401 (SC-03)', tampered._401 === true, tampered.code);

  console.log('--- summary ---');
  const jwtOk = await page.evaluate(() => { const t = JWT.sign({ sub: '1', role: 'READER' }); const p = JWT.verify(t); return p && p.sub === '1'; });
  check('JWT sign/verify roundtrip (HS256)', jwtOk === true);
  check('no JS errors accumulated during run', errors.length === 0, errors.slice(0, 3).join(' | '));

  console.log(`\nRESULT: ${passed} passed, ${failed} failed`);
  await browser.close();
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error('FATAL', e); process.exit(2); });
