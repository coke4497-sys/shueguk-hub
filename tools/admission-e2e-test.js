#!/usr/bin/env node
/* 입학 메뉴(admission.html · adm_take.html — 2026-12-06 원장님) 검증.
 *   LC_ALL=C.UTF-8 NODE_PATH=$(npm root -g) node tools/admission-e2e-test.js [캡처 폴더]
 * 가짜 수파베이스(메모리 표)로 목록·상담 저장·DM·시험지 열기·태블릿 응시·채점·성적표·결과 안내·등록·시간표 배치·새 학생을 확인한다. */
const path = require('path'), fs = require('fs'), http = require('http');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..'), SHOT = process.argv[2] || '';
const SB = 'https://bangdbhqpphqqdwcledg.supabase.co';
let pass = 0, fail = 0;
const ok = (c, m) => { c ? (pass++, console.log('  ✓ ' + m)) : (fail++, console.log('  ✗ ' + m)); };
const ME = '11111111-1111-1111-1111-111111111111', PARK = '22222222-2222-2222-2222-222222222222';
const AREAS = [{ name: '사고', from: 1, to: 2, good: '사고 잘함', mid: '사고 보통', low: '사고 부족' }, { name: '문법', from: 3, to: 4, good: '문법 잘함', mid: '문법 보통', low: '문법 부족' }];
const ITEMS = [{ no: 1, area: '사고', ans: '5', ask: '내용 생성' }, { no: 2, area: '사고', ans: '1', ask: '조건 표현' }, { no: 3, area: '문법', ans: '2', ask: '발음' }, { no: 4, area: '문법', ans: '4', ask: '고쳐 쓰기' }];
const DB = {
  wait: [
    { id: 1, kind: '예비', name: '박보검', year: 2027, grade: '중1', school: '화정초', phone_parent: '01012345678', memo: '첫 문의', status: '대기', started_on: '2026-12-01', author_name: '이수경', cs_stage: '문의', cs_via: '전화', cs_by: null, cs_by_name: '', cs_at: null, cs_note: '', test_by: null, test_by_name: '', test_at: null, test_score: '', test_result: '', test_note: '', result_note: '', cs_log: [], done_note: '' },
    { id: 2, kind: '예비', name: '이지난', year: 2027, grade: '중1', school: '화정초', phone_parent: '', memo: '', status: '입테탈락', started_on: '2026-11-01', author_name: '', cs_stage: '결과 안내', cs_log: [] }
  ],
  res: [], students: [{ id: 9, seq: 40, name: '김재원', school: '화정중', grade: '2026 중등 1학년', student_id: '11112222', enrolled: '재원', code: 'aaaaaaaaaa' }],
  tt: [{ book: '정규', class_id: 'r200', name: '중1 가', day: '토', start_time: '11:00', teacher: '은지', location: '정리정독', roster: '김재원', cap: 9 },
       { book: '내신', class_id: 'n200', name: '중1 진도', day: '수', start_time: '5:30', teacher: '은지', location: '정리정독', roster: '', cap: null }],
  plan: [{ plan: '27전체-정규', classes: [{ id: 'jj-1', grade: '중1', part: '가', center: '정리정독', name: '중1 가', day: '토', start: '11:00', teacher: '예솔' }, { id: '__meta' }] }],
  planStu: []
};
const calls = { dm: [], push: 0, gas: [], ttlog: [], waitPatch: [], storage: 0, submit: [] };
let nextRes = 100;
function grade(ans){
  let ok = 0, wrong = [], areas = AREAS.map(a => ({ name: a.name, correct: 0, total: 0 }));
  ITEMS.forEach(i => { const ar = areas.find(a => a.name === i.area); ar.total++; if (ans[i.no] === i.ans){ ok++; ar.correct++; } else wrong.push(i.no); });
  return { correct: ok, total: ITEMS.length, score: Math.round(ok * 100 / ITEMS.length), areas, wrong };
}
(async () => {
  const server = http.createServer((req, res) => {
    const f = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()){ res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': f.endsWith('.js') ? 'application/javascript' : 'text/html; charset=utf-8' }); res.end(fs.readFileSync(f));
  }).listen(0);
  const PORT = server.address().port, BASE = 'http://127.0.0.1:' + PORT;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 950 } });
  await ctx.addInitScript(() => { localStorage.setItem('shueguk_teacher_session_v2', JSON.stringify({ access_token: 'tok', refresh_token: 'r', expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: '11111111-1111-1111-1111-111111111111' } })); window.confirm = () => true; });
  await ctx.route('**/*', async route => {
    const req = route.request(), url = req.url(), m = req.method();
    const H = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    const json = (obj, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: H, body: JSON.stringify(obj) });
    if (m === 'OPTIONS') return route.fulfill({ status: 204, headers: H });
    if (url.startsWith(BASE)) return route.continue();
    if (url.startsWith('https://script.google.com')){ calls.gas.push(JSON.parse(req.postData() || '{}')); return route.fulfill({ status: 200, headers: H, body: '{}' }); }
    if (/activity\.js/.test(url)) return route.fulfill({ status: 200, contentType: 'application/javascript', body: 'window.shuegukActivity=function(){(window.__act=window.__act||[]).push([].slice.call(arguments))}' });
    if (!url.startsWith(SB)) return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
    const p = decodeURIComponent(url.slice(SB.length)), body = req.postData() ? JSON.parse(req.postData()) : null;
    const id = (/[?&]id=eq\.(\d+)/.exec(p) || [])[1];
    if (p.startsWith('/rest/v1/teacher_accounts')) return json([{ user_id: ME, login_id: 'tester', display_name: '고희주', role: 'teacher', active: true }]);
    if (p.startsWith('/rest/v1/rpc/msg_members')) return json([{ user_id: ME, name: '고희주', role: 'teacher' }, { user_id: PARK, name: '박언호대표님', role: 'teacher' }, { user_id: '3', name: '조교', role: 'assistant' }]);
    if (p.startsWith('/rest/v1/rpc/msg_note_send')){ calls.dm.push(body); return json([{ id: 77 }]); }
    if (p.startsWith('/functions/v1/msg-push')){ calls.push++; return json({}); }
    if (p.startsWith('/rest/v1/rpc/adm_submit')){
      calls.submit.push(body); const r = DB.res.find(x => x.id === body.p_id); const g = grade(body.p_answers);
      Object.assign(r, g, { answers: body.p_answers, status: '제출', submitted_at: '2026-12-06T06:00:00Z' });
      const w = DB.wait.find(x => x.id === r.wait_id); if (w){ w.test_score = g.score + '점'; w.cs_stage = '입테 완료'; }
      return json(r);
    }
    if (p.startsWith('/rest/v1/student_waitlist')){
      if (m === 'GET') return json(DB.wait);
      if (m === 'PATCH'){ calls.waitPatch.push(body); const w = DB.wait.find(x => x.id === +id); Object.assign(w, body); return json([w]); }
      if (m === 'POST'){ const w = Object.assign({ id: 3, status: '대기', started_on: '2026-12-06', cs_log: [] }, body); DB.wait.push(w); return json([w]); }
    }
    if (p.startsWith('/rest/v1/adm_tests')){
      if (/select=items/.test(p)) return json([{ items: ITEMS }]);
      if (/key=eq/.test(p)) return json([{ title: '중1 입학 테스트', areas: AREAS }]);
      return json([{ key: 'm1', title: '중1 입학 테스트', grade: '중1', areas: AREAS, files: { student: { path: 'm1/student.pdf' }, teacher: { path: 'm1/teacher.pdf' } }, ord: 0 }]);
    }
    if (p.startsWith('/rest/v1/adm_results')){
      if (m === 'GET'){ if (id) return json(DB.res.filter(x => x.id === +id)); const w = +(/wait_id=eq\.(\d+)/.exec(p) || [])[1]; return json(DB.res.filter(x => x.wait_id === w).slice().reverse()); }
      if (m === 'POST'){ const r = Object.assign({ id: nextRes++, status: '응시 중', answers: {}, areas: [], wrong: [], comment: '', started_at: '2026-12-06T05:00:00Z' }, body); DB.res.push(r); return json([r]); }
      if (m === 'PATCH'){ const r = DB.res.find(x => x.id === +id); Object.assign(r, body); return json([r]); }
      if (m === 'DELETE'){ DB.res = DB.res.filter(x => x.id !== +id); return route.fulfill({ status: 204, headers: H }); }
    }
    if (p.startsWith('/storage/v1/object/authenticated/adm-files/')){ calls.storage++; return route.fulfill({ status: 200, contentType: 'application/pdf', headers: H, body: '%PDF-1.4\n%%EOF' }); }
    if (p.startsWith('/rest/v1/students')){
      if (m === 'GET') return json(/offset=0/.test(p) ? DB.students : []);
      if (m === 'POST'){ const s = Object.assign({ id: 50 }, body); DB.students.push(s); return json([s]); }
      if (m === 'PATCH'){ calls.stuPatch = { q: p, body }; return route.fulfill({ status: 204, headers: H }); }
    }
    if (p.startsWith('/rest/v1/tt_classes')){
      if (m === 'GET'){ const cid = (/class_id=eq\.([^&]+)/.exec(p) || [])[1]; return json(cid ? DB.tt.filter(c => c.class_id === cid).map(c => ({ roster: c.roster })) : DB.tt); }
      if (m === 'PATCH'){ const cid = /class_id=eq\.([^&]+)/.exec(p)[1], old = /roster=eq\.([^&]*)/.exec(p)[1]; const c = DB.tt.find(x => x.class_id === cid);
        if (c.roster !== old) return json([]); c.roster = body.roster; return json([c]); }
    }
    if (p.startsWith('/rest/v1/tt_log')){ calls.ttlog.push(body); return route.fulfill({ status: 201, headers: H }); }
    if (p.startsWith('/rest/v1/tt_plan_config')) return json(DB.plan);
    if (p.startsWith('/rest/v1/tt_plan_students')){ if (m === 'GET') return json(/student=eq/.test(p) ? [] : DB.planStu); if (m === 'POST'){ DB.planStu.push(body); return json([body]); } }
    return json([]);
  });
  const pg = await ctx.newPage();
  let perr = 0; pg.on('pageerror', e => { perr++; console.log('  ✗ pageerror', e.message); });
  await pg.goto(BASE + '/admission.html');
  await pg.waitForSelector('.row');
  console.log('① 목록');
  ok((await pg.$$('.row')).length === 1 && /진행 중 1/.test(await pg.textContent('#fil')), '진행 중 1명만 · 거르기 숫자');
  ok(/문의/.test(await pg.textContent('.row .tags')), '단계 알약');
  await pg.click('#fil [data-fil=전체]'); ok((await pg.$$('.row')).length === 2, '전체 보기 2명');
  await pg.click('#fil [data-fil=진행]');
  await pg.click('.row[data-w="1"]'); await pg.waitForSelector('.step');
  ok((await pg.$$('.step')).length === 7, '일곱 단계가 보임');
  console.log('② 상담');
  await pg.selectOption('#c-by', PARK); await pg.fill('#c-at', '2026-12-09T16:00'); await pg.fill('#c-note', '독서가 약함');
  await pg.click('[data-save=cs]'); await pg.waitForFunction(() => /저장했습니다/.test(document.getElementById('m-cs').textContent));
  const cp = calls.waitPatch.pop();
  ok(cp.cs_stage === '상담 완료' && cp.cs_by === PARK && cp.cs_at === '2026-12-09T16:00:00+09:00' && cp.cs_log.length === 1, '상담 저장 · 단계 상담 완료 · 기록');
  ok(calls.dm.length === 1 && calls.dm[0].p_to[0] === PARK && /\[입학상담\] 박보검 상담 12\/9 \(수\) 오후 4:00/.test(calls.dm[0].p_text), '상담 맡은 분께 DM');
  await pg.waitForTimeout(200); ok(calls.push === 1, '휴대폰 알림 요청');
  console.log('③ 입학테스트');
  const [pop] = await Promise.all([ctx.waitForEvent('page'), pg.click('[data-pdf=student]')]);
  await pg.waitForFunction(() => /인쇄해 주세요/.test(document.getElementById('m-take').textContent));
  ok(calls.storage === 1, '학생용 시험지 파일을 교사 신분으로 받음'); await pop.close();
  const [tab] = await Promise.all([ctx.waitForEvent('page'), pg.click('[data-take="1"]')]);
  await tab.waitForSelector('.q');
  ok(DB.res.length === 1 && DB.res[0].wait_id === 1 && DB.res[0].by_name === '고희주', '응시 기록 만들어짐');
  ok((await tab.$$('.q')).length === 4 && /박보검 학생/.test(await tab.textContent('.top')), '태블릿: 문항 4개·이름');
  ok(!/"ans"/.test(await tab.content()), '태블릿 화면에 정답이 없음');
  await tab.click('[data-p="1:5"]'); await tab.click('[data-p="2:3"]'); await tab.click('[data-p="3:2"]');
  ok(/3 \/ 4/.test(await tab.textContent('#pn')), '고른 수 3 / 4');
  await tab.reload(); await tab.waitForSelector('.q');
  ok(await tab.$('[data-p="3:2"].on'), '새로고침해도 고른 답 그대로');
  if (SHOT) await tab.screenshot({ path: path.join(SHOT, 'adm-take.png') });
  await tab.click('#go'); await tab.waitForSelector('.center h2');
  ok(/제출했습니다/.test(await tab.textContent('.center')) && !/점/.test(await tab.textContent('.center')), '제출 · 점수는 보이지 않음');
  ok(JSON.stringify(calls.submit[0].p_answers) === JSON.stringify({ 1: '5', 2: '3', 3: '2' }), '서버 채점에 답 보냄');
  await tab.close();
  await pg.click('.row[data-w="1"]'); await pg.waitForSelector('.res .big');
  ok(/50/.test(await pg.textContent('.res .big')) && /2번/.test(await pg.textContent('.wrongs')) && /4번/.test(await pg.textContent('.wrongs')), '결과: 50점 · 틀린 2·4번');
  ok((await pg.$$('.bar')).length === 2, '영역별 막대');
  console.log('④ 답 직접 입력(고치기)');
  await pg.click('.res [data-omr]'); await pg.waitForSelector('.omr');
  await pg.click('[data-pk="2:1"]'); await pg.click('[data-pk="4:4"]'); await pg.click('[data-omrsave="1"]');
  await pg.waitForFunction(() => /100/.test((document.querySelector('.res .big') || {}).textContent || ''));
  ok(calls.submit.length === 2 && calls.submit[1].p_id === 100, '같은 응시를 다시 채점');
  // 다시 50점으로 (성적표 틀린 문항 확인용)
  await pg.click('.res [data-omr]'); await pg.click('[data-pk="2:3"]'); await pg.click('[data-pk="4:4"]'); await pg.click('[data-omrsave="1"]');
  await pg.waitForFunction(() => /50/.test((document.querySelector('.res .big') || {}).textContent || ''));
  console.log('⑤ 성적표');
  await pg.fill('#r-cm', '독서 기초부터 다지면 좋겠습니다.'); await pg.click('[data-save=cm]');
  await pg.waitForFunction(() => /저장했습니다/.test(document.getElementById('m-cm').textContent));
  ok(DB.res[0].comment === '독서 기초부터 다지면 좋겠습니다.', '코멘트 저장');
  await pg.click('[data-rc]'); await pg.waitForSelector('#rcModal.on .rc');
  const rc = await pg.textContent('#rcPrev');
  ok(/중1 입학 테스트 성적표/.test(rc) && /50점/.test(rc) && /사고 보통/.test(rc) && /문법 보통/.test(rc), '성적표: 점수·영역 진단');
  ok(/2번사고조건표현/.test(rc.replace(/\s/g, '')) && /독서 기초부터/.test(rc) && /박언호 대표님/.test(rc), '성적표: 틀린 문항 유형·코멘트·상담 선생님');
  if (fail) console.log(rc.replace(/\s+/g, ' '));
  if (SHOT) await pg.screenshot({ path: path.join(SHOT, 'adm-report.png') });
  await pg.click('#rcClose');
  console.log('⑥ 결과 안내 · 등록');
  await pg.click('[data-out=합격]'); await pg.waitForFunction(() => /저장했습니다/.test(document.getElementById('m-out').textContent));
  ok(DB.wait[0].test_result === '합격' && DB.wait[0].cs_stage === '결과 안내', '합격 · 단계 결과 안내');
  ok(await pg.inputValue('#g-grade') === '2027 중등 1학년' && await pg.inputValue('#g-pp1') === '01012345678', '등록 칸 미리 채움');
  await pg.fill('#g-pstu', '01099998888'); await pg.fill('#g-teacher', '이은지');
  await pg.click('[data-reg="1"]'); await pg.waitForSelector('#pl-box select');
  const st = DB.students.find(s => s.name === '박보검');
  ok(st && /^[a-z0-9]{10}$/.test(st.code) && st.student_id === '12345678' && st.seq === 41 && st.grade === '2027 중등 1학년', '학생 등록 · 접근코드·학생ID·순서');
  const add = calls.gas.find(g => g.action === 'addStudent');
  ok(add && add.token === st.code && add.force === '1', '시트 사본에 같은 접근코드');
  ok(DB.wait[0].status === '입학', '대기 슈스 줄 입학');
  if (SHOT) await pg.screenshot({ path: path.join(SHOT, 'adm-detail.png'), fullPage: true });
  console.log('⑦ 시간표 배치');
  await pg.selectOption('#p-a', '정규|r200'); await pg.selectOption('#p27g', 'jj-1');
  await pg.click('[data-place="1"]'); await pg.waitForFunction(() => /넣었습니다/.test(document.getElementById('m-pl').textContent));
  ok(DB.tt[0].roster === '김재원 박보검', '반 명단에 붙임');
  ok(calls.ttlog[0] && calls.ttlog[0].kind === '추가' && calls.ttlog[0].to_class_id === 'r200', '시간표 기록');
  ok(calls.gas.some(g => g.action === 'timetableAdd' && g.toId === 'r200'), '시트 사본 timetableAdd');
  ok(calls.stuPatch && calls.stuPatch.body.class_a === '토11:00' && /id=eq\.50/.test(calls.stuPatch.q), '학생정보 정규 가 시간');
  ok(DB.planStu[0] && DB.planStu[0].ga === 'jj-1' && DB.planStu[0].student === '박보검', '2027 계획에도');
  console.log('⑧ 새 학생');
  await pg.click('#newBtn'); await pg.fill('#n-name', '새학생'); await pg.selectOption('#n-via', '카카오톡'); await pg.click('#n-save');
  await pg.waitForSelector('.row.on');
  ok(DB.wait[2] && DB.wait[2].cs_stage === '문의' && DB.wait[2].author_name === '고희주' && DB.wait[2].year >= 2027, '문의 접수');
  await pg.setViewportSize({ width: 390, height: 800 }); await pg.waitForTimeout(200);
  ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), '휴대폰 가로 넘침 없음');
  ok(perr === 0, '페이지 오류 없음');
  await browser.close(); server.close();
  console.log(`\n${pass} 통과 · ${fail} 실패`); process.exit(fail ? 1 : 0);
})();
