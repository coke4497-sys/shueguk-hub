/* 2027 전체 시간표 계획(plan_2027.html) — 주차별 결석·지각 E2E (2026-12-12)
 * 가짜 수파베이스로 실제 페이지를 띄워 주차별 확대 → 학생 칩 → [이번 주만 1회 이동] → 반 고르기 → 사유 필수 → 저장(__meta.once)
 *   → 원래 반 흐린 칩 · 옮겨 간 날짜 연보라 칩·인원 · 칩 눌러 취소 · 전체 시간표에는 1회 고르기가 없음 을 검사한다.
 *   실행: NODE_PATH=$(npm root -g) LC_ALL=C.UTF-8 node tools/plan27-once-e2e.js
 */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..'), PORT = 8968, SB = 'https://bangdbhqpphqqdwcledg.supabase.co';
let n = 0, bad = 0;
function ok(c, l){ n++; if (!c){ bad++; console.error('  ✗', l); } else console.log('  ✓', l); }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BOSS = '33333333-3333-3333-3333-333333333333';
const ACC = { user_id: BOSS, login_id: 'admin', display_name: '이수경', role: 'admin', active: true };
let CFG = [{ id: 1, plan: '27전체-정규', cap: 9, updated_at: '2026-12-01T00:00:00+00:00', classes: [
  { id: 'A', center: '화정센터', teacher: '지원', grade: '고1', part: '가', name: '고1 가', day: '수', start: '5:30', end: '7:00' },
  { id: 'B', center: '화정센터', teacher: '승연', grade: '고1', part: '가', name: '고1 가', day: '토', start: '11:00', end: '12:30' },
  { id: 'C', center: '화정센터', teacher: '지원', grade: '고1', part: '나', name: '고1 나', day: '금', start: '5:30', end: '7:00' },
  { id: '__meta' }] }];
let STU = [{ id: 1, plan: '27전체-정규', student: '김가나', school: '화정고', ga: 'A', na: 'C' }, { id: 2, plan: '27전체-정규', student: '이다라', school: '화정고', ga: 'B', na: 'C' }];
let stamp = 0;
function match(row, sp){
  for (const [k, v] of sp){ if (['select', 'order', 'limit'].includes(k)) continue;
    if (v.startsWith('eq.') && String(row[k]) !== v.slice(3)) return false;
    if (v.startsWith('in.(')){ const set = v.slice(4, -1).split(','); if (!set.includes(String(row[k]))) return false; } }
  return true;
}
(async () => {
  const server = http.createServer((req, res) => {
    const f = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()){ res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': f.endsWith('.html') ? 'text/html; charset=utf-8' : 'text/javascript' }); res.end(fs.readFileSync(f));
  }).listen(PORT);
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1300, height: 900 } });
  await ctx.addInitScript(id => {
    localStorage.setItem('shueguk_teacher_session_v2', JSON.stringify({ access_token: 'tok', refresh_token: 'r', expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id } }));
    if (!sessionStorage.getItem('p27all_mode')){ sessionStorage.setItem('p27all_mode', 'week'); sessionStorage.setItem('p27all_wk', '2026-12-16'); sessionStorage.setItem('p27all_wday', '수'); }
  }, BOSS);
  ctx.setDefaultTimeout(6000);
  await ctx.route('**/*', async route => {
    const req = route.request(), url = req.url();
    const json = (o, s = 200) => route.fulfill({ status: s, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: o === undefined ? '' : JSON.stringify(o) });
    if (req.method() === 'OPTIONS') return json({}, 204);
    if (url.includes('fonts.g')) return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
    if (!url.startsWith(SB)) return route.continue();
    const u = new URL(url), p = u.pathname, m = req.method(), sp = [...u.searchParams.entries()];
    if (p === '/rest/v1/teacher_accounts') return json([ACC]);
    if (p === '/rest/v1/rpc/usage_tick') return json(true);
    if (p === '/rest/v1/tt_period') return json([]);
    if (p === '/rest/v1/tt_plan_students') return json(STU.filter(r => match(r, sp)));
    if (p === '/rest/v1/tt_plan_config'){
      if (m === 'GET') return json(CFG.filter(r => match(r, sp)));
      if (m === 'PATCH'){ const b = JSON.parse(req.postData()), hit = CFG.filter(r => match(r, sp)); hit.forEach(r => { Object.assign(r, b); r.updated_at = '2026-12-12T00:00:0' + (++stamp % 10) + '+00:00'; }); return json(JSON.parse(JSON.stringify(hit))); }
    }
    return json({ message: 'unexpected ' + p }, 400);
  });
  const page = await ctx.newPage();
  page.on('pageerror', e => { bad++; console.error('  ✗ 페이지 오류', e.message); });
  await page.goto(`http://127.0.0.1:${PORT}/plan_2027.html`);
  const chip = (nm, cid) => page.locator('.chip[data-stu="' + nm + '"][data-cid="' + cid + '"]');
  const once = () => ((CFG[0].classes.find(c => c.id === '__meta') || {}).once || []);

  const att = () => ((CFG[0].classes.find(c => c.id === '__meta') || {}).att || []);
  console.log('① 결석 기록');
  await chip('김가나', 'A').waitFor();
  await chip('김가나', 'A').click();
  await page.waitForSelector('#modal.on');
  ok(await page.locator('.attrow [data-att-new="결석"]').count() === 1 && (await page.textContent('.attrow')).includes('12/16 (수)'), '이동 창 위에 12/16 (수) [결석][지각]');
  await page.click('[data-att-new="결석"]');
  await page.waitForSelector('#att-memo');
  await page.fill('#att-memo', '병결');
  await page.click('[data-att-go]');
  await page.waitForFunction(() => !document.querySelector('#modal.on')); await sleep(200);
  let A = att();
  ok(A.length === 1 && A[0].s === '김가나' && A[0].cid === 'A' && A[0].ymd === '2026-12-16' && A[0].st === '결석' && A[0].memo === '병결' && A[0].by === '이수경', '__meta.att 한 줄');
  ok(await chip('김가나', 'A').evaluate(e => e.classList.contains('ab') && e.title.includes('병결')), '칩 연핑크 · 마우스 올리면 사유');
  ok(STU[0].ga === 'A', '명단 그대로');

  console.log('② 지각은 메모 필수 · 다른 날은 칩 그대로');
  await page.click('.zday[data-wday="토"]'); await chip('이다라', 'B').waitFor();
  await chip('이다라', 'B').click(); await page.waitForSelector('#modal.on');
  await page.click('[data-att-new="지각"]'); await page.waitForSelector('#att-memo');
  await page.click('[data-att-go]'); await sleep(150);
  ok(att().length === 1 && (await page.textContent('#toast')).includes('메모'), '메모 없으면 지각 저장 안 함');
  await page.fill('#att-memo', '10분 늦음'); await page.click('[data-att-go]');
  await page.waitForFunction(() => !document.querySelector('#modal.on')); await sleep(200);
  ok(att().length === 2 && await chip('이다라', 'B').evaluate(e => e.classList.contains('lt')), '지각 연노랑');
  await page.click('[data-wshift="7"]'); await sleep(200);
  await page.click('.zday[data-wday="토"]').catch(() => {}); await sleep(150);
  ok(!(await chip('이다라', 'B').evaluate(e => e.classList.contains('lt')).catch(() => false)), '다음 주에는 표시 없음');
  await page.click('[data-wshift="-7"]'); await sleep(150);

  console.log('③ 칩 눌러 지우기');
  await page.click('.zday[data-wday="수"]'); await chip('김가나', 'A').waitFor();
  await chip('김가나', 'A').click(); await page.waitForSelector('[data-att-del]');
  ok((await page.textContent('#modal-box')).includes('병결'), '관리 창에 메모');
  await page.click('[data-att-del]');
  await page.waitForFunction(() => !document.querySelector('.chip.ab')); await sleep(100);
  ok(att().length === 1 && att()[0].s === '이다라', '지우면 그 기록만 빠짐');

  console.log('④ 전체 시간표');
  await page.click('[data-mode="all"]');
  await page.click('.wk-dayh[data-day="수"]');
  await chip('김가나', 'A').click(); await page.waitForSelector('#modal.on');
  ok(await page.locator('.attrow').count() === 0, '날짜 없는 전체 시간표에는 결석 칸 없음');

  await browser.close(); server.close();
  console.log((bad ? '실패 ' + bad : '모두 통과') + ' / ' + n + '건');
  process.exit(bad ? 1 : 0);
})();
