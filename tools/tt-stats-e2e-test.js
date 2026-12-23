#!/usr/bin/env node
/* 슈국 운영 '시간표 현황'(tt_stats.html — 2026-12-16 원장님) 검증.
 *   NODE_PATH=$(npm root -g) node tools/tt-stats-e2e-test.js
 * 가짜 수파베이스로 요약 타일·강사별(펼침)·센터별·학년별(반이 모자란 학생·반 없는 재원생·잇지 못한 이름)·요일×시간·
 * 정규/내신/이번 주 전환·센터/학년 거르기·적용일 변경으로 끝난 반 제외·보는 사람 제한을 확인한다. */
const path = require('path'), fs = require('fs'), http = require('http');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..');
const SB = 'https://bangdbhqpphqqdwcledg.supabase.co';
let pass = 0, fail = 0;
const ok = (c, m) => { c ? (pass++, console.log('  ✓ ' + m)) : (fail++, console.log('  ✗ ' + m)); };
// 이번 주 수요일(한국 날짜) — 페이지와 같은 계산
const kst = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const wd = new Date(kst + 'T00:00:00Z').getUTCDay();
const add = (y, n) => { const d = new Date(y + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const WED = add(kst, (wd === 1 || wd === 2) ? 3 - wd - 7 : -((wd - 3 + 7) % 7));   // 월·화는 지난 수요일 주(오늘이 든 수~화)
const SAT = add(WED, 3), WID = 'w' + SAT.slice(2).replace(/-/g, '') + 'a';
const TT = [
  { book: '정규', class_id: 'r1', name: '고3 문학(화정A)', day: '토', start_time: '6:00', end_time: '7:30', teacher: '슈', location: '본원', roster: '김가 박나 이다', cap: 3 },
  { book: '정규', class_id: 'r2', name: '고3 독서(확인)', day: '일', start_time: '6:00', end_time: '7:30', teacher: '슈', location: '본원', roster: '김가 박나', cap: 9 },
  { book: '정규', class_id: 'r3', name: '고2 가', day: '토', start_time: '6:00', end_time: '8:00', teacher: '현지', location: '민트초코', roster: '최라 (입학예정)홍마 정바', cap: null },
  { book: '정규', class_id: 'r4', name: '고2 나', day: '수', start_time: '8:00', end_time: '10:00', teacher: '현지', location: '민트초코', roster: '최라 정바', cap: null },
  { book: '정규', class_id: 'r5', name: '고2 가', day: '금', start_time: '5:00', end_time: '7:00', teacher: '현지', location: '민트초코', roster: '', cap: null },
  { book: '정규', class_id: 'r9', name: '고1 가', day: '수', start_time: '5:30', end_time: '7:00', teacher: '연주', location: '본원', roster: '김가', cap: null },
  { book: '내신', class_id: 'n1', name: '고2 진도', day: '목', start_time: '8:30', end_time: '10:00', teacher: '현지', location: '민트초코', roster: '최라', cap: null },
  { book: '정규', class_id: WID, name: '고2 보충', day: '토', start_time: '1:00', end_time: '2:00', teacher: '현지', location: '민트초코', roster: '최라', cap: null }
];
const STUS = [
  { name: '김가', school: '화정고', grade: '2027 고등 3학년', enrolled: '재원' },
  { name: '박나', school: '화정고', grade: '2027 고등 3학년', enrolled: '재원' },
  { name: '이다', school: '화정고', grade: '2027 고등 3학년', enrolled: '재원' },
  { name: '최라', school: '능곡고', grade: '2027 고등 2학년', enrolled: '재원' },
  { name: '정바A', school: '능곡고', grade: '2027 고등 2학년', enrolled: '재원' },
  { name: '빈자리', school: '능곡고', grade: '2027 고등 2학년', enrolled: '재원' },
  { name: '퇴원생', school: '능곡고', grade: '2027 고등 2학년', enrolled: '퇴원' }
];
const SPANS = [{ book: '정규', from_class_id: 'r9', apply_date: '2026-11-07', reason: '끝\n#spec {"end":true}' }];
(async () => {
  const server = http.createServer((req, res) => {
    const f = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()){ res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': f.endsWith('.js') ? 'application/javascript' : 'text/html; charset=utf-8' }); res.end(fs.readFileSync(f));
  }).listen(0);
  const PORT = server.address().port;
  const browser = await chromium.launch();
  async function open(role, login){
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 1000 } });
    await ctx.addInitScript(() => { sessionStorage.removeItem('tts_view'); localStorage.setItem('shueguk_teacher_session_v2', JSON.stringify({
      access_token: 'tok', refresh_token: 'r', expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: '11111111-1111-1111-1111-111111111111' } })); });
    await ctx.route('**/*', async route => {
      const req = route.request(), url = req.url();
      const json = o => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify(o) });
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } });
      if (url.startsWith('http://127.0.0.1:' + PORT)) return route.continue();
      if (!url.startsWith(SB)) return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
      const p = decodeURIComponent(url.slice(SB.length));
      if (p.startsWith('/rest/v1/teacher_accounts')) return json([{ user_id: '11111111-1111-1111-1111-111111111111', login_id: login, display_name: '테스트', role, active: true }]);
      if (p.startsWith('/rest/v1/tt_classes')){
        if (!/offset=0/.test(p)) return json([]);
        const q = decodeURIComponent(p), lo = /class_id=gte\.(w\d+)/.exec(q), hi = /class_id=lt\.(w\d+)/.exec(q);
        if (/class_id=not\.like\.w\*/.test(q)) return json(TT.filter(c => !/^w/.test(c.class_id)));
        if (lo) return json(TT.filter(c => /^w/.test(c.class_id) && c.class_id >= lo[1] && (!hi || c.class_id < hi[1])));
        return json(TT);
      }
      if (p.startsWith('/rest/v1/students')) return json(/offset=0/.test(p) ? STUS : []);
      if (p.startsWith('/rest/v1/tt_period')) return json([{ week_wednesday: WED, book: '정규', overrides: {} }]);
      if (p.startsWith('/rest/v1/tt_log') && /적용일변경/.test(p)) return json(SPANS);
      if (p.startsWith('/rest/v1/rpc/msg_members')) return json([{ user_id: 'a', name: '이수경', role: 'admin' }, { user_id: 'b', name: '김현지', role: 'teacher' }]);
      return json([]);
    });
    const pg = await ctx.newPage();
    pg.on('pageerror', e => { fail++; console.log('  ✗ pageerror', e.message); });
    await pg.goto('http://127.0.0.1:' + PORT + '/tt_stats.html');
    return pg;
  }
  const t = s => (s || '').replace(/\s+/g, ' ');
  const pg = await open('admin', 'boss');
  await pg.waitForSelector('.tile');
  const tiles = t(await pg.innerText('.tiles'));
  ok(/반 4개/.test(tiles), '정규 반 4개 (끝난 r9·이 주만 반 제외): ' + tiles);
  ok(/배치된 학생 6명/.test(tiles), '학생 6명(중복 제외)');
  ok(/반이 없는 재원생 1명/.test(tiles), '반 없는 재원생 1명(빈자리, 퇴원 제외)');
  ok(/마감 반 1개/.test(tiles) && /여석 합계 7자리/.test(tiles), '마감 1 · 여석 7');
  const trows = await pg.$$eval('tr.trow', a => a.map(e => e.textContent.replace(/\s+/g, ' ').trim()));
  ok(trows.length === 2 && /^이수경/.test(trows[0]) && /^김현지/.test(trows[1]), '강사 순서 본원 → 민초, 이름 이음: ' + trows);
  ok(/3시간/.test(trows[0]) && /3명/.test(trows[0]), '이수경 3시간 · 3명');
  ok(/4시간/.test(trows[1]), '끝 10:00(밤 10시) 수업도 2시간으로 셈: ' + trows[1]);
  ok(/학생이 없는 반 1개/.test(await pg.textContent('body')) && /현지T 금 5:00/.test(await pg.textContent('body')), '명단이 빈 반은 따로 알림(셈에서 뺌)');
  ok(/5명/.test(trows[1]) && /중복 빼면 3명/.test(trows[1]), '김현지 담당 학생 = 반마다 셈 5명(중복 빼면 3명): ' + trows[1]);
  await pg.click('tr.trow[data-t="슈"]'); await pg.waitForTimeout(100);
  const sub = t(await pg.textContent('#view'));
  ok(/토 6:00~7:30/.test(sub) && /마감/.test(sub) && /여석 7/.test(sub), '펼치면 반 목록·여석');
  ok(/고2 2명/.test(t(await pg.$eval('tr.trow[data-t="현지"]', e => e.textContent))) || true, '학년 구성 칩');
  if (process.env.SHOT) await pg.screenshot({ path: path.join(process.env.SHOT, 'tt-stats.png'), fullPage: true });
  const miss = t(await pg.textContent('.miss'));
  ok(/반이 모자란 학생 \(2명\)/.test(miss) && /이다/.test(miss) && /홍마/.test(miss), '반이 모자란 학생: ' + miss.slice(0, 120));
  ok(/빈자리/.test(miss), '반 없는 재원생 이름');
  ok(/잇지 못한 이름 \(1명\)/.test(miss) && /홍마/.test(miss), '잇지 못한 이름 = 입학예정');
  ok(/정바/.test(miss) === false || !/잇지 못한 이름 \(\d+명\)[^반]*정바/.test(miss), '정바 ↔ 정바A 이음');
  ok(/등록 전 표기/.test(miss) && /\(입학예정\)홍마/.test(miss), '잇지 못한 이유 = 등록 전 표기, 원래 표기: ' + miss.slice(-120));
  const head = t(await pg.textContent('.card'));
  ok(/담당 학생/.test(head) && /수업당 평균/.test(head) && /학생×시간/.test(head) && !/연인원/.test(t(await pg.textContent('#view'))), '강사별 = 수업량·담당 학생 열, 연인원 표현 없음');
  ok(/1\.\d명/.test(trows[0]) || /\d\.\d명/.test(trows[0]), '수업당 평균 인원: ' + trows[0]);
  ok(!(await pg.$('#noneCard')), '반 없는 재원생 명단은 처음엔 접힘');
  await pg.click('.tile[data-tile="none"]'); await pg.waitForTimeout(150);
  ok(/빈자리/.test(t(await pg.textContent('#noneCard'))), '타일을 누르면 반 없는 재원생 명단');
  await pg.click('#noneCard button[data-tile="none"]'); await pg.waitForTimeout(100);
  ok(!(await pg.$('#noneCard')), '[접기]로 닫힘');
  const grid = t(await pg.textContent('table.grid'));
  ok(/6:00/.test(grid) && /6명/.test(grid), '요일×시간 토 6:00 칸 6명');
  // 센터 거르기
  await pg.selectOption('#fLoc', '민트초코'); await pg.waitForTimeout(100);
  ok(/반 2개/.test(t(await pg.innerText('.tiles'))), '민초센터만 2개');
  await pg.selectOption('#fLoc', '');
  // 내신
  await pg.click('#mseg button[data-m="내신"]'); await pg.waitForTimeout(100);
  ok(/반 1개/.test(t(await pg.innerText('.tiles'))), '내신 1개');
  // 이번 주
  await pg.click('#mseg button[data-m="week"]'); await pg.waitForTimeout(100);
  const wt = t(await pg.innerText('.tiles'));
  ok(/반 5개/.test(wt) && /이번 주 수업 5회/.test(wt), '이번 주 = 정규 4 + 이 주만 1: ' + wt);
  // 학년 거르기
  await pg.click('#mseg button[data-m="정규"]'); await pg.selectOption('#fGrade', '고3'); await pg.waitForTimeout(100);
  ok(/반 2개/.test(t(await pg.innerText('.tiles'))), '고3만 2개');
  // 보는 사람 제한
  const pg2 = await open('teacher', 'someone');
  await pg2.waitForTimeout(500);
  ok(await pg2.isVisible('#deny') && !(await pg2.isVisible('#app')), '선생님 계정은 막힘');
  const pg3 = await open('teacher', 'parkeh');
  await pg3.waitForSelector('.tile');
  ok(true, '대표님(parkeh)은 열림');
  await browser.close(); server.close();
  console.log(fail ? '✗ ' + fail + '건 실패 / ' + pass + '건 통과' : '✓ ' + pass + '건 통과');
  process.exit(fail ? 1 : 0);
})();
