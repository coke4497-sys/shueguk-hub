/* 2027 전체 시간표 계획(plan_2027.html) — 미등원 알림톡 E2E (2026-12-12)
 * 가짜 수파베이스로 실제 페이지를 띄워 주차별 확대 → 학생 칩 → [이번 주만 1회 이동] → 반 고르기 → 사유 필수 → 저장(__meta.once)
 *   → 원래 반 흐린 칩 · 옮겨 간 날짜 연보라 칩·인원 · 칩 눌러 취소 · 전체 시간표에는 1회 고르기가 없음 을 검사한다.
 *   실행: NODE_PATH=$(npm root -g) LC_ALL=C.UTF-8 node tools/plan27-noshow-e2e.js
 */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..'), PORT = 8971, SB = 'https://bangdbhqpphqqdwcledg.supabase.co';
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
let STUDENTS = [
  { name: '김가나', school: '화정고등학교', grade: '2027 고등 1학년', enrolled: '재원', phone_student: '010-1111-2222', phone_parent1: '01033334444', phone_parent2: '01033334444' },
  { name: '김가나', school: '무원고', grade: '2027 고등 1학년', enrolled: '재원', phone_student: '', phone_parent1: '01099998888', phone_parent2: '' }];
const POSTS = [];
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
    localStorage.setItem('shueguk_teacher_session_v2', JSON.stringify({ access_token: 'tok', refresh_token: 'r', expires_at: 2000000000, user: { id } }));
    if (!sessionStorage.getItem('p27all_mode')){ sessionStorage.setItem('p27all_mode', 'week'); sessionStorage.setItem('p27all_wk', '2026-12-16'); sessionStorage.setItem('p27all_wday', '수'); }
  }, BOSS);
  ctx.setDefaultTimeout(6000);
  await ctx.route('**/*', async route => {
    const req = route.request(), url = req.url();
    const json = (o, s = 200) => route.fulfill({ status: s, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: o === undefined ? '' : JSON.stringify(o) });
    if (req.method() === 'OPTIONS') return json({}, 204);
    if (url.includes('fonts.g')) return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
    if (url.startsWith('https://script.google.com/')){ const b = JSON.parse(req.postData() || '{}'); POSTS.push(b);
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ result: 'success', okCount: b.items.length, sent: b.items.map(it => ({ student: it.student, who: it.who, ok: true })) }) }); }
    if (!url.startsWith(SB)) return route.continue();
    const u = new URL(url), p = u.pathname, m = req.method(), sp = [...u.searchParams.entries()];
    if (p === '/rest/v1/teacher_accounts') return json([ACC]);
    if (p === '/rest/v1/rpc/usage_tick') return json(true);
    if (p === '/rest/v1/tt_period') return json([]);
    if (p === '/rest/v1/students') return json(STUDENTS);
    if (p === '/rest/v1/tt_plan_students') return json(STU.filter(r => match(r, sp)));
    if (p === '/rest/v1/tt_plan_config'){
      if (m === 'GET') return json(CFG.filter(r => match(r, sp)));
      if (m === 'PATCH'){ const b = JSON.parse(req.postData()), hit = CFG.filter(r => match(r, sp)); hit.forEach(r => { Object.assign(r, b); r.updated_at = '2026-12-12T00:00:0' + (++stamp % 10) + '+00:00'; }); return json(JSON.parse(JSON.stringify(hit))); }
    }
    console.log('   (unexpected', m, p, ')'); return json({ message: 'unexpected ' + p }, 400);
  });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date('2026-12-16T08:40:00Z'));   // 한국 12/16 (수) 오후 5:40
  page.on('pageerror', e => { bad++; console.error('  ✗ 페이지 오류', e.message); });
  page.on('dialog', d => d.accept());
  await page.goto(`http://127.0.0.1:${PORT}/plan_2027.html`);
  const chip = (nm, cid) => page.locator('.chip[data-stu="' + nm + '"][data-cid="' + cid + '"]');
  const att = () => ((CFG[0].classes.find(c => c.id === '__meta') || {}).att || []);

  const ns = () => ((CFG[0].classes.find(c => c.id === '__meta') || {}).ns || []);
  console.log('① 수업이 시작된 오늘 반 — 미등원 알림톡');
  await chip('김가나', 'A').waitFor(); await chip('김가나', 'A').click(); await page.waitForSelector('#modal.on');
  ok(await page.locator('[data-noshow-s]').count() === 1, '결석·지각 옆에 [미등원 알림톡]');
  await page.click('[data-noshow-s]'); await page.waitForSelector('[data-la-go]');
  const box = await page.textContent('#modal-box');
  ok(box.includes('미등원 알림톡') && box.includes('화정고등학교') && !box.includes('무원고'), '같은 학교 학생만 이음');
  ok(await page.inputValue('#la-tel') === '031-979-4497', '학원 번호 = 화정센터');
  const pv = await page.textContent('#la-pv');
  ok(pv.includes('[이수경국어학원] 미등원 안내') && pv.includes('12/16(수) 5:30') && pv.includes('학원(031-979-4497)'), '미리보기 문구');
  await page.click('[data-la-go]');
  await page.waitForFunction(() => !document.querySelector('#modal.on')); await sleep(300);
  const P = POSTS[0] || {};
  ok(P.kind === 'noshow' && P.items && P.items.length === 2 && P.items[0].vars['학원번호'] === '031-979-4497' && !('등원시각' in P.items[0].vars) && P.items[0].date === '2026-12-16', 'alimSend noshow 본문');
  ok(ns()[0] && ns()[0].s === '김가나' && ns()[0].cid === 'A' && ns()[0].ymd === '2026-12-16', '보낸 기록 meta.ns');

  console.log('② 보낸 뒤 버튼 표시 · 지각 기록하면 버튼 사라지고 지각 등원 창');
  await chip('김가나', 'A').click(); await page.waitForSelector('[data-noshow-s]');
  ok((await page.textContent('[data-noshow-s]')).includes('보냄'), '버튼에 보냄 표시');
  await page.click('[data-att-new="지각"]'); await page.waitForSelector('#att-memo');
  await page.fill('#att-memo', '늦게 옴'); await page.click('[data-att-go]');
  await page.waitForSelector('#la-hm');
  ok((await page.textContent('#modal-box')).includes('지각 등원 알림톡'), '지각 기록 뒤 지각 등원 창');
  await page.click('[data-mv-close]');
  await chip('김가나', 'A').click(); await page.waitForSelector('#modal.on');
  ok(await page.locator('[data-noshow-s]').count() === 0, '지각 기록이 있으면 미등원 버튼 없음');
  await page.click('[data-mv-close]').catch(() => {});

  console.log('③ 다른 날은 버튼 없음');
  await page.click('.zday[data-wday="토"]'); await chip('이다라', 'B').waitFor();
  await chip('이다라', 'B').click(); await page.waitForSelector('#modal.on');
  ok(await page.locator('[data-noshow-s]').count() === 0, '오늘이 아니면 버튼 없음');

  await browser.close(); server.close();
  console.log((bad ? '실패 ' + bad : '모두 통과') + ' / ' + n + '건');
  process.exit(bad ? 1 : 0);
})();
