#!/usr/bin/env node
/* 슈국 운영 '특강 신청'(special.html — 2026-12-17 원장님, 리포트 120) 검증.
 *   NODE_PATH=$(npm root -g) node tools/special-e2e-test.js [캡처 폴더]
 * 가짜 수파베이스(메모리)로 특강 만들기·반 넣기·안내 글·반별 명단·빼기·재원생 넣기·신청 열기 막기를 확인한다. */
const path = require('path'), fs = require('fs'), http = require('http');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..'), SHOT = process.argv[2] || '';
const SB = 'https://bangdbhqpphqqdwcledg.supabase.co';
let pass = 0, fail = 0;
const ok = (c, m) => { c ? (pass++, console.log('  ✓ ' + m)) : (fail++, console.log('  ✗ ' + m)); };
const DB = { courses: [], classes: [], signups: [], notes: [], calls: [] };
let seq = 1;
(async () => {
  const server = http.createServer((req, res) => {
    const f = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()){ res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': f.endsWith('.js') ? 'application/javascript' : 'text/html; charset=utf-8' }); res.end(fs.readFileSync(f));
  }).listen(0);
  const PORT = server.address().port;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
  await ctx.addInitScript(() => localStorage.setItem('shueguk_teacher_session_v2', JSON.stringify({
    access_token: 'tok', refresh_token: 'r', expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: '11111111-1111-1111-1111-111111111111' } })));
  await ctx.route('**/*', async route => {
    const req = route.request(), url = req.url();
    const json = (obj, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify(obj) });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } });
    if (url.startsWith('http://127.0.0.1:' + PORT)) return route.continue();
    if (!url.startsWith(SB)) return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
    const p = url.slice(SB.length);
    if (p.startsWith('/rest/v1/teacher_accounts')) return json([{ user_id: '11111111-1111-1111-1111-111111111111', login_id: 'admin', display_name: '이수경', role: 'admin', active: true }]);
    if (p.startsWith('/rest/v1/sc_courses')) return json(DB.courses);
    if (p.startsWith('/rest/v1/sc_classes')) return json(DB.classes);
    if (p.startsWith('/rest/v1/sc_signups')) return json(DB.signups);
    if (p.startsWith('/rest/v1/sc_notes')) return json(DB.notes);
    if (p.startsWith('/rest/v1/tt_classes')) return json([{ teacher: '사명' }, { teacher: '지원' }]);
    if (p.startsWith('/rest/v1/students')) return json([{ id: 9, name: '박보검', school: '화정고', grade: '2027 고등 1학년', enrolled: '재원' }]);
    const m = p.match(/^\/rest\/v1\/rpc\/(\w+)/);
    if (m){
      const b = JSON.parse(req.postData()).p; DB.calls.push([m[1], b]);
      if (m[1] === 'sc_course_save'){ let c = DB.courses.find(x => x.id === b.id); if (!c){ c = { id: seq++, ext: true, open: false, grades: [], memo: '', updated_by_name: '이수경' }; DB.courses.push(c); } Object.assign(c, b); return json(c); }
      if (m[1] === 'sc_class_save'){ let k = DB.classes.find(x => x.id === b.id); if (!k){ k = { id: seq++, tt_class_id: 'r' + (244 + seq) }; DB.classes.push(k); }
        Object.assign(k, { course_id: b.course_id, label: b.label, day: b.day, start_time: b.start, end_time: b.end, teacher: b.teacher, location: b.location, cap: b.cap }); return json(k); }
      if (m[1] === 'sc_note_save'){ DB.notes = [b]; return json(b); }
      if (m[1] === 'sc_signup_drop'){ DB.signups = DB.signups.filter(s => s.id !== b.id); return json({ ok: true }); }
      if (m[1] === 'sc_signup_add'){ DB.signups.push({ id: seq++, course_id: DB.classes[0].course_id, class_id: b.class_id, name: '박보검', school: '화정고', grade: '2027 고등 1학년', ext: false, phone_parent: '', by: '이수경', created_at: new Date().toISOString() }); return json({}); }
      if (m[1] === 'sc_class_del') return json({ message: 'has_signups' }, 400);
      return json({});
    }
    return json([]);
  });
  const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(String(e))); pg.on('dialog', d => d.accept());
  await pg.goto('http://127.0.0.1:' + PORT + '/special.html'); await pg.waitForTimeout(800);
  ok(await pg.$eval('#cstep', e => e.hidden) && await pg.$eval('#courseCard', e => e.hidden) && /학년을 고르세요/.test(await pg.innerText('#gpick')), '처음엔 학년만 — 특강 줄·칸 숨김');
  await pg.click('[data-gt="고1"]'); await pg.waitForTimeout(200);
  ok(!(await pg.$eval('#cstep', e => e.hidden)) && await pg.$eval('[data-gt="고1"]', b => b.classList.contains('on')), '고1을 고르면 특강 줄이 열림');
  await pg.click('[data-c="new"]');
  ok(!(await pg.$eval('#courseCard', e => e.hidden)) && await pg.$eval('#classCard', e => e.hidden), '새 특강 — 특강 칸만 열림');
  ok(await pg.$eval('#c_grades [data-g="고1"]', b => b.classList.contains('on')), '새 특강 대상 학년 = 고른 학년(고1)');
  await pg.fill('#c_title', '문법(형태소, 단어, 품사) 특강'); await pg.fill('#c_short', '문법특강'); await pg.fill('#c_season', '2027 겨울');
  await pg.fill('#c_starts', '2027-01-06'); await pg.fill('#c_ends', '2027-01-28'); await pg.check('#c_open');
  await pg.click('#cSave'); await pg.waitForTimeout(500);
  const cs = DB.calls.find(c => c[0] === 'sc_course_save')[1];
  ok(cs.grades.join() === '고1' && cs.open === false && cs.short === '문법특강', '처음 저장은 반이 없어 신청을 열지 않음: ' + JSON.stringify(cs));
  ok(!(await pg.$eval('#classCard', e => e.hidden)) && await pg.$$eval('#clsRows tr', t => t.length) === 1, '저장 뒤 반 칸 + 새 반 줄(A반)');
  await pg.selectOption('#clsRows [data-f="start"]', '2:00'); await pg.selectOption('#clsRows [data-f="end"]', '4:00');
  await pg.fill('#clsRows [data-f="teacher"]', '사명'); await pg.fill('#clsRows [data-f="cap"]', '12');
  await pg.click('#clsRows [data-save]'); await pg.waitForTimeout(500);
  const ks = DB.calls.find(c => c[0] === 'sc_class_save')[1];
  ok(ks.label === 'A반' && ks.day === '수' && ks.start === '2:00' && ks.cap === 12 && ks.teacher === '사명', 'sc_class_save 본문: ' + JSON.stringify(ks));
  ok(/r\d+/.test(await pg.innerText('#msg')), '저장 안내에 시간표 반 번호: ' + await pg.innerText('#msg'));
  await pg.fill('#noteBody', '안녕하세요 고1 친구들'); await pg.click('#noteSave'); await pg.waitForTimeout(300);
  const ns = DB.calls.find(c => c[0] === 'sc_note_save')[1];
  ok(ns.season === '2027 겨울' && ns.grade === '고1' && /고1 친구들/.test(ns.body), '안내 글 = 시즌·학년 하나');
  await pg.fill('#signs [data-add]', '보검'); await pg.waitForTimeout(150); await pg.click('#signs [data-sid="9"]'); await pg.waitForTimeout(400);
  ok(/박보검/.test(await pg.innerText('#signs')) && /1 \/ 12/.test(await pg.innerText('#signs')), '재원생 넣기 → 명단 1/12');
  const ov = await pg.innerText('#ovCard');
  ok(!(await pg.$eval('#ovCard', e => e.hidden)) && /신청 현황/.test(ov) && /박보검/.test(ov) && /1\/12/.test(ov) && /신청 1명/.test(ov), '학년 신청 현황에 학생 이름: ' + ov.replace(/\n/g, ' '));
  if (process.argv[2]) await pg.screenshot({ path: process.argv[2] + '/special-overview.png', fullPage: true });
  if (SHOT) await pg.screenshot({ path: SHOT + '/special-teacher.png', fullPage: true });
  await pg.click('#signs [data-drop]'); await pg.waitForTimeout(400);
  ok(!/박보검/.test(await pg.innerText('#signs')), '빼기');
  await pg.check('#c_open'); await pg.click('#cSave'); await pg.waitForTimeout(400);
  ok(DB.calls.filter(c => c[0] === 'sc_course_save').pop()[1].open === true, '반이 있으면 신청 열기 저장');
  await pg.click('[data-gt="고2"]'); await pg.waitForTimeout(200);
  ok(!/문법\(형태소/.test(await pg.innerText('#courses')) && !(await pg.$eval('#courseCard', e => e.hidden)) && await pg.$eval('#c_grades [data-g="고2"]', b => b.classList.contains('on')), '고2에는 고1 특강이 안 보이고 새 특강(고2)으로');
  await pg.click('[data-gt="고1"]'); await pg.waitForTimeout(200);
  ok(/문법\(형태소/.test(await pg.innerText('#courses')) && /1/.test(await pg.$eval('[data-gt="고1"] .n', e => e.innerText)), '고1로 돌아오면 그 특강 · 학년 옆 특강 수');
  // 한 번에 열기·닫기 (2026-12-19)
  DB.courses.push({ id: 90, title: '고전시가 특강', short: '고전', season: '2027 겨울', starts: '2027-01-06', ends: '2027-01-28', grades: ['고1'], open: false, ext: true, memo: '' });
  DB.courses.push({ id: 91, title: '반 없는 특강', short: '빈', season: '2027 겨울', starts: '2027-01-06', ends: '2027-01-28', grades: ['고1'], open: false, ext: false, memo: '' });
  DB.classes.push({ id: 92, course_id: 90, label: 'A반', day: '목', start_time: '2:00', end_time: '4:00', teacher: '승연', cap: 10, tt_class_id: 'r300' });
  DB.courses[0].open = false;
  await pg.reload(); await pg.waitForTimeout(800);
  ok(/고1 특강 3개 · 신청 중 0개/.test(await pg.innerText('#gbulk')), '모두 열기 줄: ' + await pg.innerText('#gbInfo'));
  const n0 = DB.calls.length;
  await pg.click('#gbOpen'); await pg.waitForTimeout(800);
  const bulk = DB.calls.slice(n0).filter(c => c[0] === 'sc_course_save').map(c => c[1]);
  ok(bulk.length === 2 && bulk.every(b => b.open === true && b.title && b.short && b.starts) && !bulk.some(b => b.id === 91), '반 있는 특강 2개만 열림(전체 칸 함께): ' + bulk.map(b => b.id).join(','));
  ok(/2개의 신청을 열었습니다/.test(await pg.innerText('#msg')) && /반 없는 특강/.test(await pg.innerText('#msg')), '결과 안내 · 건너뛴 특강: ' + await pg.innerText('#msg'));
  ok(/신청 중 2개/.test(await pg.innerText('#gbInfo')), '열린 수 갱신');
  const n1 = DB.calls.length;
  await pg.click('#gbClose'); await pg.waitForTimeout(800);
  ok(DB.calls.slice(n1).filter(c => c[0] === 'sc_course_save').every(c => c[1].open === false) && /신청 중 0개/.test(await pg.innerText('#gbInfo')), '모두 닫기');
  await pg.reload(); await pg.waitForTimeout(800);
  ok(await pg.$eval('[data-gt="고1"]', b => b.classList.contains('on')), '새로고침해도 고른 학년 유지');
  ok(!errs.length, '스크립트 오류 없음 ' + errs.join(' | '));
  await browser.close(); server.close();
  console.log('통과', pass, '· 실패', fail); process.exit(fail ? 1 : 0);
})();
