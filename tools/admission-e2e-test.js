#!/usr/bin/env node
/* 입학 메뉴(admission.html — 2026-12-06 원장님, 시험지는 슈핏 문제지·응시는 H WORK 과제) 검증.
 *   LC_ALL=C.UTF-8 NODE_PATH=$(npm root -g) node tools/admission-e2e-test.js [캡처 폴더]
 * 가짜 수파베이스(메모리 표)로 목록·상담 저장·DM·시험지 열기·태블릿 응시·채점·성적표·결과 안내·등록·시간표 배치·새 학생을 확인한다. */
const path = require('path'), fs = require('fs'), http = require('http');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..'), SHOT = process.argv[2] || '';
const SB = 'https://bangdbhqpphqqdwcledg.supabase.co';
let pass = 0, fail = 0;
const ok = (c, m, x) => { c ? (pass++, console.log('  ✓ ' + m)) : (fail++, console.log('  ✗ ' + m + (x ? ' — ' + x : ''))); };
const ME = '11111111-1111-1111-1111-111111111111', PARK = '22222222-2222-2222-2222-222222222222';
let AREAS = [{ name: '사고', from: 1, to: 2, good: '사고 잘함', mid: '사고 보통', low: '사고 부족' }, { name: '문법', from: 3, to: 4, good: '문법 잘함', mid: '문법 보통', low: '문법 부족' }];
let ITEMS = [{ no: 1, area: '사고', ask: '내용 생성', sk: 'S2' }, { no: 2, area: '사고', ask: '조건 표현', sk: 'S3' }, { no: 3, area: '문법', ask: '발음', sk: 'G1' }, { no: 4, area: '문법', ask: '고쳐 쓰기', sk: 'S5' }];
let KEY = { 1: { type: 'choice5', ans: '5' }, 2: { type: 'choice5', ans: '1' }, 3: { type: 'choice5', ans: '2,3' }, 4: { type: 'choice5', ans: '4' } };
if (process.env.ADM_SEED){   // 실제 시험 모양으로 성적표 쪽 수 확인용(검사 문장은 4문항 기준이라 일부 실패해도 된다)
  const sd = JSON.parse(fs.readFileSync(process.env.ADM_SEED, 'utf8')); AREAS = sd.areas; ITEMS = sd.items; KEY = {};
  ITEMS.forEach(i => { KEY[i.no] = { type: 'choice5', ans: String((i.no % 5) + 1) }; });
}
const DB = {
  wait: [
    { id: 1, kind: '예비', name: '박보검', year: 2027, grade: '중1', school: '화정초', phone_parent: '01012345678', memo: '첫 문의', status: '대기', started_on: '2026-12-01', author_name: '이수경', cs_stage: '문의', cs_via: '전화', cs_by: PARK, cs_by_name: '박언호대표님', cs_at: '2027-02-08T06:00:00Z', cs_mode: '전화', test_loc: '화정센터', cs_note: '1학기 기말 82점', test_by: PARK, test_by_name: '박언호대표님', test_at: '2027-02-10T07:30:00Z', test_score: '', test_result: '', test_note: '', result_note: '', cs_log: [], done_note: '', student_id: null },
    { id: 2, kind: '예비', name: '이지난', year: 2027, grade: '중1', school: '화정초', phone_parent: '', memo: '', status: '입테탈락', started_on: '2026-11-01', author_name: '', cs_stage: '결과 안내', cs_log: [] }
  ],
  res: [], students: [{ id: 9, seq: 40, name: '김재원', school: '화정중', grade: '2026 중등 1학년', student_id: '11112222', enrolled: '재원', code: 'aaaaaaaaaa' }],
  tt: [{ book: '정규', class_id: 'r200', name: '중1 가', day: '토', start_time: '11:00', teacher: '은지', location: '정리정독', roster: '김재원', cap: 9 },
    { book: '정규', class_id: 'r201', name: '중1 나', day: '수', start_time: '5:30', teacher: '은지', location: '정리정독', roster: '', cap: 9 },
    { book: '내신', class_id: 'n201', name: '중1 진도(화정)', day: '금', start_time: '5:30', teacher: '은지', location: '정리정독', roster: '', cap: 9 },
    { book: '내신', class_id: 'n202', name: '중1 확인', day: '일', start_time: '2:00', teacher: '은지', location: '정리정독', roster: '', cap: 9 },
       { book: '내신', class_id: 'n200', name: '중1 진도', day: '수', start_time: '5:30', teacher: '은지', location: '정리정독', roster: '', cap: null }],
  plan: [{ plan: '27전체-정규', classes: [{ id: 'jj-1', grade: '중1', part: '가', center: '정리정독', name: '중1 가', day: '토', start: '11:00', teacher: '예솔' }, { id: '__meta' }] }],
  planStu: [], subs: [], intakes: []
};
const calls = { dm: [], push: 0, gas: [], ttlog: [], waitPatch: [], hwq: [] };
let nextRes = 100;
(async () => {
  const server = http.createServer((req, res) => {
    const f = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()){ res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': f.endsWith('.js') ? 'application/javascript' : 'text/html; charset=utf-8' }); res.end(fs.readFileSync(f));
  }).listen(0);
  const PORT = server.address().port, BASE = 'http://127.0.0.1:' + PORT;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 950 } });
  await ctx.addInitScript(() => { localStorage.setItem('shueguk_teacher_session_v2', JSON.stringify({ access_token: 'tok', refresh_token: 'r', expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: '11111111-1111-1111-1111-111111111111' } })); window.confirm = () => true; if (localStorage.getItem('adm_unfold') == null) localStorage.setItem('adm_unfold', '1'); });
  await ctx.route('**/*', async route => {
    const req = route.request(), url = req.url(), m = req.method();
    const H = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    const json = (obj, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: H, body: JSON.stringify(obj) });
    if (m === 'OPTIONS') return route.fulfill({ status: 204, headers: H });
    if (url.startsWith(BASE)) return route.continue();
    if (url.startsWith('https://script.google.com')){ const g = JSON.parse(req.postData() || '{}'); calls.gas.push(g); return route.fulfill({ status: 200, headers: H, body: g.action === 'alimSend' ? JSON.stringify({ result: 'success', sent: [{ ok: true }] }) : '{}' }); }
    if (/activity\.js/.test(url)) return route.fulfill({ status: 200, contentType: 'application/javascript', body: 'window.shuegukActivity=function(){(window.__act=window.__act||[]).push([].slice.call(arguments))}' });
    if (!url.startsWith(SB)) return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
    const p = decodeURIComponent(url.slice(SB.length)), body = req.postData() && !p.startsWith('/storage/') ? JSON.parse(req.postData()) : null;
    const id = (/[?&]id=eq\.(\d+)/.exec(p) || [])[1];
    if (p.startsWith('/rest/v1/teacher_accounts')) return json([{ user_id: ME, login_id: 'tester', display_name: '고희주', role: 'teacher', active: true }]);
    if (p.startsWith('/rest/v1/rpc/msg_members')) return json([{ user_id: ME, name: '고희주', role: 'teacher' }, { user_id: PARK, name: '박언호대표님', role: 'teacher' }, { user_id: '3', name: '조교', role: 'assistant' }]);
    if (p.startsWith('/storage/v1/object/msg-files/')){ (calls.sto = calls.sto || []).push({ p, m, len: (req.postDataBuffer() || []).length, ct: req.headers()['content-type'] }); if (SHOT && m === 'POST') require('fs').writeFileSync(path.join(SHOT, 'talk-' + calls.sto.length + '.jpg'), req.postDataBuffer()); return json({ Key: p }); }
    if (p.startsWith('/rest/v1/rpc/msg_send')){ (calls.msg = calls.msg || []).push(body); return json({ message: { id: 901 }, tasks: [] }); }
    if (p.startsWith('/rest/v1/rpc/msg_note_send')){ calls.dm.push(body); return json([{ id: 77 }]); }
    if (p.startsWith('/functions/v1/msg-push')){ calls.push++; return json({}); }
    if (p.startsWith('/rest/v1/adm_intakes')){ if (m === 'POST'){ const x = Object.assign({ id: 700 + DB.intakes.length, created_at: '2026-12-06T04:00:00Z' }, body); DB.intakes.push(x); return route.fulfill({ status: 201, headers: H }); }
      const w = +(/wait_id=eq\.(\d+)/.exec(p) || [])[1]; return json(DB.intakes.filter(x => x.wait_id === w).slice().reverse()); }
    if (p.startsWith('/rest/v1/hwork_homeworks')) return json([{ data: { items: KEY } }]);
    if (p.startsWith('/rest/v1/hwork_submissions')){ calls.hwq.push(p); const nm = (/name=eq\.([^&]+)/.exec(p) || [])[1]; return json(DB.subs.filter(x => x.name === nm)); }
    if (p.startsWith('/rest/v1/student_waitlist')){
      if (m === 'GET') return json(DB.wait);
      if (m === 'PATCH'){ calls.waitPatch.push(body); const w = DB.wait.find(x => x.id === +id); Object.assign(w, body); return json([w]); }
      if (m === 'POST'){ const w = Object.assign({ id: 3, status: '대기', started_on: '2026-12-06', cs_log: [] }, body); DB.wait.push(w); return json([w]); }
    }
    if (p.startsWith('/rest/v1/adm_tests')){
      if (/select=items/.test(p)) return json([{ items: ITEMS }]);
      if (/key=eq/.test(p)) return json([{ title: '중1 입학 테스트', areas: AREAS }]);
      return json([{ key: 'm1', title: '중1 입학 테스트', grade: '중1', areas: AREAS, items: ITEMS, paper_id: 31, hw_teacher: '이수경', hw_code: '입학 테스트 · 중1', ord: 0 }, { key: 'h1', title: '고1 입학 테스트', grade: '고1', areas: AREAS, items: ITEMS, paper_id: 47, hw_teacher: '이수경', hw_code: '입학 테스트 · 고1', ord: 1 }]);
    }
    if (p.startsWith('/rest/v1/adm_results')){
      if (m === 'GET'){ if (id) return json(DB.res.filter(x => x.id === +id)); const w = +(/wait_id=eq\.(\d+)/.exec(p) || [])[1]; return json(DB.res.filter(x => x.wait_id === w).slice().reverse()); }
      if (m === 'POST'){ const r = Object.assign({ id: nextRes++, status: '응시 중', answers: {}, areas: [], wrong: [], comment: '', started_at: '2026-12-06T05:00:00Z' }, body); DB.res.push(r); return json([r]); }
      if (m === 'PATCH'){ const r = DB.res.find(x => x.id === +id); Object.assign(r, body); return json([r]); }
      if (m === 'DELETE'){ DB.res = DB.res.filter(x => x.id !== +id); return route.fulfill({ status: 204, headers: H }); }
    }
    if (p.startsWith('/rest/v1/students')){
      if (m === 'GET'){ const sid = (/[?&]id=eq\.(\d+)/.exec(p) || [])[1]; if (sid) return json(DB.students.filter(s => s.id === +sid)); return json(/offset=0/.test(p) ? DB.students : []); }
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
  await pg.waitForSelector('#startBtn');
  console.log('⓪ 과정 안내');
  ok(await pg.evaluate(() => { const q = document.getElementById('quickReg'), q2 = document.getElementById('quickReg2'); return !!q && /superstar\.html#new$/.test(q.href) && q.offsetParent !== null && !!q2 && /superstar\.html#new$/.test(q2.href); }), '안내 화면·목록에 [바로 등록] → 슈퍼스타 관리 신입 등록 폼');
  ok(await pg.evaluate(() => document.body.classList.contains('intro') && getComputedStyle(document.querySelector('.cols')).display === 'none'), '처음엔 안내만 · 목록 숨김');
  ok((await pg.$$('.isteps li')).length === 5 && (await pg.$$('.isteps li.here')).length === 3 && /대기 슈스/.test(await pg.textContent('#intro')) && /슈퍼스타 관리/.test(await pg.textContent('a.back')), '전체 흐름 다섯 단계 · 이 화면은 2~4단계 · 슈퍼스타 관리로 돌아가기');
  await pg.click('#startBtn');
  await pg.waitForSelector('.row');
  ok(await pg.isVisible('#newBtn') && await pg.isVisible('#q'), '[시작하기] 뒤 학생 찾기·[+ 새 학생]');
  console.log('① 목록');
  ok(await pg.evaluate(() => document.querySelector('#fil [data-fil=예정]').classList.contains('on')) && !(await pg.$('#fil [data-fil=진행]')) && !(await pg.isVisible('#sortSel')) && /전체 목록 보기 · 2명/.test(await pg.textContent('#moreBtn')), '처음엔 예약 일정만 · 전체 목록·정렬은 접힘');
  if (SHOT){ const vs = pg.viewportSize(); await pg.setViewportSize({ width: 390, height: 760 }); await pg.screenshot({ path: path.join(SHOT, 'adm-list-lite.png') }); await pg.click('#moreBtn'); await pg.screenshot({ path: path.join(SHOT, 'adm-list-more.png') }); await pg.click('#moreBtn'); await pg.setViewportSize(vs); }
  await pg.fill('#q', DB.wait[0].name.slice(0, 1)); ok((await pg.$$('.row')).length >= 1, '접힌 채 찾기는 모든 학생에서'); await pg.fill('#q', '');
  await pg.click('#moreBtn'); ok(await pg.isVisible('#sortSel') && /전체 목록 접기/.test(await pg.textContent('#moreBtn')), '[전체 목록 보기] → 다른 묶음·정렬');
  await pg.click('#fil [data-fil=진행]');
  ok((await pg.$$('.row')).length === 1 && /진행 중 1/.test(await pg.textContent('#fil')), '진행 중 1명만 · 거르기 숫자');
  ok(/문의/.test(await pg.textContent('.row .tags')), '단계 알약');
  await pg.click('#fil [data-fil=전체]'); ok((await pg.$$('.row')).length === 2, '전체 보기 2명');
  await pg.click('#fil [data-fil=진행]');
  await pg.click('.row[data-w="1"]'); await pg.waitForSelector('.step');
  ok(await pg.evaluate(() => document.body.classList.contains('stu') && getComputedStyle(document.querySelector('.side')).display === 'none'), '학생을 고르면 목록 대신 학생 화면');
  ok(/\S/.test(await pg.textContent('#backWho')), '위 줄에 학생 이름');
  await pg.click('#backBtn'); ok(await pg.isVisible('.row[data-w="1"]') && !(await pg.$('.step')), '[← 학생 목록]으로 돌아감');
  ok(!/start=/.test(pg.url()), '목록으로 돌아와도 주소에 start 를 남기지 않음');
  await pg.reload(); await pg.waitForSelector('#startBtn');
  ok(await pg.evaluate(() => document.body.classList.contains('intro')), '새로 열면 다시 과정 안내부터');
  await pg.click('#startBtn'); await pg.waitForSelector('.row[data-w="1"]');
  await pg.click('.row[data-w="1"]'); await pg.waitForSelector('.step');
  ok((await pg.$$('.step')).length === 7, '일곱 단계가 보임');
  console.log('② 상담 · 입테 일정 (이 화면에서 잡고 고친다)');
  r = await pg.evaluate(() => { const st = document.querySelectorAll('.step')[1]; return { h: st.querySelector('h2').textContent, wt: !!st.querySelector('#wtLink'), card: (st.querySelector('.schedcard') || {}).textContent || '', form: !!st.querySelector('#t-date'), cs: st.querySelector('#csFold').open, cby: st.querySelector('#c-by').value, note: st.querySelector('#c-note').value, mode: (st.querySelector('#c-mode .pill.on') || {}).textContent }; });
  ok(/상담 · 입학테스트 일정/.test(r.h) && !r.wt, '2단계 (대기 슈스 링크 없음)');
  ok(/2\/10 \(수\) 오후 4:30/.test(r.card) && /화정센터/.test(r.card) && !r.form, '잡아 둔 일정은 요약 카드로 (입력 칸은 숨김)', r.card);
  ok(r.cs && r.cby === PARK && r.note === '1학기 기말 82점' && r.mode === '전화', '상담 기록이 있으면 상담 칸이 펼쳐져 값이 채워짐');
  ok(/2\/10 \(수\) 오후 4:30 · 화정센터/.test(await pg.textContent('.step:nth-of-type(3)')), '3단계에 일정 요약');
  ok(!(await pg.$('#callBox')) && /안내 전화 기록 없음/.test(await pg.textContent('.callline')), '일정이 있는 학생은 통화 상자 대신 통화 줄');
  await pg.click('[data-morecall]'); await pg.fill('#call-memo', '토요일 가능'); await pg.click('[data-call="1"]');
  await pg.waitForFunction(() => /✓ 안내 전화/.test((document.querySelector('.callline') || {}).textContent || ''));
  let wp2 = calls.waitPatch[calls.waitPatch.length - 1];
  ok(/^통화 · 토요일 가능$/.test(wp2.cs_log[wp2.cs_log.length - 1].what) && /토요일 가능/.test(await pg.textContent('.callline')), '[통화 기록 남기기] = cs_log 통화 줄 · 통화 줄에 표시');
  await pg.click('[data-esched="1"]');
  r = await pg.evaluate(() => ({ d: document.getElementById('t-date').value, tm: document.getElementById('t-time').value, loc: document.getElementById('t-loc').value, by: document.getElementById('t-by').value }));
  ok(r.d === '2027-02-10' && r.tm === '16:30' && r.loc === '화정센터' && r.by === PARK, '[일정 바꾸기] → 잡아 둔 값이 칸에');
  const dm0 = calls.dm.length;
  await pg.fill('#t-date', '2027-02-12'); await pg.selectOption('#t-time', '15:00'); await pg.click('[data-save="test"]');
  await pg.waitForFunction(() => /저장했습니다/.test((document.getElementById('m-test') || {}).textContent || ''));
  wp2 = calls.waitPatch.filter(x => x.test_at).pop();
  ok(wp2.test_at === '2027-02-12T15:00:00+09:00' && wp2.test_loc === '화정센터' && wp2.test_by === PARK && wp2.cs_stage === '입테 예정', '일정 저장 — 시각·장소·담당·단계', JSON.stringify(wp2));
  ok(calls.dm.length === dm0 + 1 && /\[입학상담\] 박보검 입학테스트 2\/12 \(금\) 오후 3:00 · 화정센터/.test(calls.dm[calls.dm.length - 1].p_text), '바뀐 일정 → 담당자께 슈톡 DM');
  ok(!(await pg.$('#t-date')) && /2\/12 \(금\) 오후 3:00/.test(await pg.textContent('.schedcard')), '저장하면 다시 요약 카드');
  ok(!calls.gas.filter(x => x.action === 'alimSend').some(x => /^A:1\|2027-02-12T15:00/.test(x.items[0].date)) && /알림톡 보내기\]를 눌러/.test(await pg.textContent('#m-test')), '일정을 바꿔도 알림톡은 저절로 가지 않고 버튼 안내');
  ok(!(await pg.$('#t-alim')) && await pg.$eval('[data-admalim]', b => b.classList.contains('main')), '보내기 버튼 강조 · 저절로 보내기 칸 없음');
  ok(await pg.$('[data-admalim]') && /입학테스트 일정 안내/.test(await pg.textContent('.step:nth-of-type(2)')), '입테 일정 알림톡 버튼·미리보기');
  await pg.click('[data-admalim]');
  await pg.waitForFunction(() => /보냈습니다/.test((document.getElementById('m-alim') || {}).textContent || ''));
  const al = calls.gas.filter(x => x.action === 'alimSend').pop();
  ok(al && al.kind === 'admtest' && al.items[0].to === '01012345678' && al.items[0].vars['학생명'] === '박보검' && /2\/12/.test(al.items[0].vars['일시']) && /화정/.test(al.items[0].vars['장소']) && al.items[0].vars['학원번호'] === '031-979-4497' && /^A:1\|2027-02-12T15:00/.test(al.items[0].date), '알림톡 본문 — kind·받는 분·변수·중복 키');
  wp2 = calls.waitPatch[calls.waitPatch.length - 1];
  ok(/^알림톡 · 입테 일정 2027-02-12T15:00/.test(wp2.cs_log[wp2.cs_log.length - 1].what), '보낸 뒤 cs_log 기록');
  console.log('②-2 패드 입학 신청서');
  ok(/아직 받지 않음/.test(await pg.textContent('.intk')), '신청서 아직 없음 표시');
  ok(await pg.evaluate(() => { const st = document.querySelectorAll('.step')[2]; return /입학상담 및 입학테스트/.test(st.querySelector('h2').textContent) && !!st.querySelector('.intk') && /입학 카드 작성[\s\S]*입학 시험지 인쇄[\s\S]*입학테스트 응시/.test(st.textContent) && !document.querySelectorAll('.step')[0].querySelector('.intk'); }), '3단계 = 입학상담 및 입학테스트(입학 카드 작성 · 입학 시험지 인쇄 · 응시)');
  const [ik] = await Promise.all([ctx.waitForEvent('page'), pg.click('[data-intake="1"]')]);
  await ik.waitForSelector('#s-name');
  ok(await ik.inputValue('#s-name') === '박보검' && await ik.inputValue('#s-school') === '화정초', '대기 줄 값으로 미리 채움');
  ok(await ik.isVisible('#toMenu') && /입학 메뉴/.test(await ik.textContent('#prev')), '신청서에 [← 입학 메뉴] 뒤로 가기');
  ok(!(await ik.$('#s-birth')), '학생 정보에 생년월일 칸 없음');
  await ik.selectOption('#s-grade', '중1'); await ik.fill('#s-phone', '01099998888'); await ik.click('#next');
  await ik.waitForSelector('#p1-phone'); ok(!(await ik.$('#p1-name')) && !(await ik.$('#p2-name')), '학부모님 성함 칸 없음'); await ik.fill('#p1-phone', ''); await ik.click('#next');
  ok(/학부모님 휴대전화/.test(await ik.textContent('#msg')), '필수 칸 비면 다음으로 못 감');
  await ik.fill('#p1-phone', '010-1234-5678'); await ik.selectOption('#p2-rel', '아버지'); await ik.fill('#p2-phone', '01077776666'); await ik.click('#next');
  await ik.waitForSelector('[data-pill=via]'); ok(!!(await ik.$('[data-pill=via][data-v="광고"]')) && !(await ik.$('[data-pill=via][data-v="전단·현수막"]')), '알게 된 경로 — 전단·현수막 → 광고'); await ik.click('[data-pill=via][data-v="지인 소개"]');
  ok((await ik.$$('.hwbox canvas')).length === 4 && !(await ik.$('#t-prev')), '학습 상황 네 칸 = 손글씨 칸');
  { const tx = await ik.textContent('.wrap'); ok(/학습적인 장단점/.test(tx) && /내신 성적 · 모의고사/.test(tx) && !/희망하는 수업 요일/.test(tx) && !/희망 시간/.test(tx) && !(await ik.$('[data-pill=days]')), '학습 상황 = 다닌 학원 · 장단점 · 내신·모의고사 · 알려 주실 점 (요일·시간 칸 없음)'); }
  { const b = await ik.$eval('.hwbox[data-hw=prev] canvas', c => { c.scrollIntoView({ block: 'center' }); const r = c.getBoundingClientRect(); return [r.left, r.top]; });
    await ik.mouse.move(b[0] + 30, b[1] + 40); await ik.mouse.down(); await ik.mouse.move(b[0] + 160, b[1] + 90, { steps: 6 }); await ik.mouse.up(); }
  ok(await ik.evaluate(() => { const c = document.querySelector('.hwbox[data-hw=pros] canvas'), r = c.getBoundingClientRect();
    ['pointerdown', 'pointermove', 'pointerup'].forEach((t, i) => c.dispatchEvent(new PointerEvent(t, { pointerType: 'touch', pointerId: 7, clientX: r.left + 40 + i * 30, clientY: r.top + 40, bubbles: true })));
    return !F.hw.pros && document.querySelector('.hwbox[data-hw=pros] .warn').classList.contains('on') && getComputedStyle(document.querySelector('.hwbox[data-hw=pros]')).touchAction === 'pan-y' && document.querySelector('.hwbox[data-hw=prev]').offsetHeight >= 300; }), '손가락으로는 안 써짐 · 펜으로 써 주세요 안내 · 손가락은 스크롤 · 칸 높이 300px 넘음');
  ok(await ik.evaluate(() => /^data:image\/png/.test(F.hw.prev || '') && document.querySelector('.hwbox[data-hw=prev] .ph').classList.contains('hide')), '손글씨를 쓰면 그림으로 남음');
  if (SHOT){ await ik.setViewportSize({ width: 800, height: 1280 }); await ik.screenshot({ path: path.join(SHOT, 'adm-intake-study.png'), fullPage: true }); }
  await ik.click('[data-hwsw=score]'); await ik.waitForSelector('#t-score'); await ik.fill('#t-score', '1학기 기말 82점');
  ok(await ik.evaluate(() => !!F.hw.prev && !!document.querySelector('.hwbox[data-hw=prev] canvas')), '[자판으로 쓰기] — 그 칸만 글자, 다른 칸 손글씨 그대로');
  await ik.click('#next'); await ik.waitForSelector('.term'); await ik.click('#prev'); await ik.waitForSelector('.hwbox[data-hw=prev]');
  ok(await ik.inputValue('#t-score') === '1학기 기말 82점' && await ik.evaluate(() => !!F.hw.prev && document.querySelector('.hwbox[data-hw=prev] .ph').classList.contains('hide')), '이전으로 돌아와도 손글씨·글자 그대로');
  await ik.click('#next');
  await ik.waitForSelector('.term'); ok((await ik.$$('.term')).length === 3 && /무단 결석\)한 횟수가 3회가 되면 권고 퇴원/.test(await ik.textContent('.wrap')) && /① 담당 선생님 상담 → ② 학부모님께 경고 안내 → ③ 개선되지 않으면 권고 퇴원/.test(await ik.textContent('.wrap')), '동의 3항목(개인정보·환불·출결·태도)');
  await ik.click('[data-agree=privacy]'); await ik.click('#next');
  ok(/수강료 및 환불 규정/.test(await ik.textContent('#msg')), '모두 동의해야 넘어감');
  await ik.click('[data-all="1"]'); ok((await ik.$$('.term.ok')).length === 3, '모두 동의'); await ik.click('#next');
  await ik.waitForSelector('#pad'); await ik.fill('#g-name', '박엄마'); await ik.click('#next');
  ok(/서명 칸에 서명/.test(await ik.textContent('#msg')), '서명 없으면 제출 안 됨');
  const bx = await ik.$eval('#pad', c => { const r = c.getBoundingClientRect(); return [r.left, r.top]; });
  await ik.mouse.move(bx[0] + 40, bx[1] + 60); await ik.mouse.down(); await ik.mouse.move(bx[0] + 140, bx[1] + 120, { steps: 6 }); await ik.mouse.move(bx[0] + 220, bx[1] + 70, { steps: 6 }); await ik.mouse.up();
  if (SHOT) await ik.screenshot({ path: path.join(SHOT, 'adm-intake-sign.png') });
  await ik.click('#next'); await ik.waitForSelector('.center h2');
  const IK = DB.intakes[0];
  ok(/제출했습니다/.test(await ik.textContent('.center')) && IK && IK.wait_id === 1 && IK.signer_name === '박엄마' && /^data:image\/png;base64,/.test(IK.signature) && IK.terms.length === 3 && IK.terms_ver, '신청서 저장 · 서명 그림 · 문구 사본');
  ok(IK.data.student.grade === '중1' && IK.data.parent2.rel === '아버지' && !IK.data.parent1.name && !IK.data.student.birth && IK.data.via[0] === '지인 소개' && !IK.data.study.days && IK.agree.conduct.ok && IK.data.study.score === '1학기 기말 82점' && /^data:image\/png/.test(IK.data.study.hw.prev) && !IK.data.study.hw.score, '입력 내용·동의 기록 · 손글씨 그림');
  const wp = calls.waitPatch[calls.waitPatch.length - 1];
  ok(wp && wp.phone_parent === '01012345678' && wp.grade === '중1' && /패드 입학 카드/.test(wp.cs_log[wp.cs_log.length - 1].what), '대기 줄 학년·학부모님 연락처·기록');
  await ik.close();
  if (await pg.isVisible('#backBtn')) await pg.click('#backBtn');
  await pg.click('.row[data-w="1"]'); await pg.waitForSelector('[data-intakeview]');
  ok(/받음 .* 서명 박엄마\(어머니\)/.test(await pg.textContent('.intk')), '입학 메뉴에 받음 표시');
  await pg.click('[data-intakeview]'); await pg.waitForSelector('#rcModal.on .ik');
  ok(!(await pg.isVisible('#rcTalk')), '입학 카드 보기에는 [슈톡에 올리기] 없음');
  const ikt = (await pg.textContent('#rcPrev')).replace(/\s+/g, ' ');
  ok(/입학 카드 · 동의서/.test(ikt) && /010-7777-6666/.test(ikt) && /✓ 동의함/.test(ikt) && !!(await pg.$('#rcPrev .ik .sig img')), '신청서 보기(연락처·동의·서명)');
  ok(!!(await pg.$('#rcPrev .ik img.ikhw')), '신청서 보기에 손글씨 그림');
  if (SHOT) await pg.screenshot({ path: path.join(SHOT, 'adm-intake-view.png') });
  await pg.click('#rcClose');
  console.log('③ 입학테스트');
  ok(/shufit_reading\.html\?s=adm&paper=31$/.test(await pg.getAttribute('[data-paper]', 'href')), '시험지 인쇄 = 슈핏 문제지함 링크');
  ok(await pg.inputValue('#t-key') === 'm1', '중1 학생은 중1 시험이 기본');
  await pg.selectOption('#t-key', 'h1'); await pg.waitForTimeout(150);
  ok(/paper=47$/.test(await pg.getAttribute('[data-paper]', 'href')) && await pg.inputValue('#t-key') === 'h1', '시험을 바꾸면 그 시험지 링크로 (고1)');
  await pg.selectOption('#t-key', 'm1'); await pg.waitForTimeout(150);
  const [tab] = await Promise.all([ctx.waitForEvent('page'), pg.click('[data-take="1"]')]);
  await tab.waitForURL(/hwork\.html/).catch(() => {});
  ok(DB.res.length === 1 && DB.res[0].wait_id === 1 && DB.res[0].by_name === '고희주', '응시 기록 만들어짐');
  const tu = new URL(tab.url());
  ok(/shueguk-h-work\/hwork\.html$/.test(tu.pathname) && tu.searchParams.get('c') === '입학 테스트 · 중1' && tu.searchParams.get('t') === '이수경' && tu.searchParams.get('nm') === '박보검' && tu.searchParams.get('sc') === '화정초', 'H WORK 과제 주소(이름·학교 고정)');
  await tab.close();
  await pg.waitForSelector('[data-find]');
  await pg.click('[data-find]'); await pg.waitForFunction(() => /아직 제출이 없습니다/.test(document.getElementById('m-take').textContent));
  ok(true, '제출 전에는 안내만');
  if (process.env.ADM_SEED){   // 성적표 견본 — 20문항 중 12개 맞힘, 2순위 몇 개(확신 부족·매력적인 오답)
    const W = [2, 6, 8, 9, 12, 15, 18, 20], det = {}, alt = {};
    ITEMS.forEach(i => { const a = +KEY[i.no].ans, w = W.includes(i.no); det[i.no] = { ok: !w, mine: String(w ? (a % 5) + 1 : a) }; });
    alt[2] = KEY[2].ans; alt[9] = KEY[9].ans; alt[15] = String((+KEY[15].ans + 1) % 5 + 1); alt[5] = String(+KEY[5].ans % 5 + 1); alt[11] = String(+KEY[11].ans % 5 + 1);
    DB.subs.push({ id: 900, ts: '2026-12-06 14:05', name: '박보검', school: '화정초등학교', detail: det, timelog: { act: 1500, alt } });
  } else {
  DB.subs.push({ id: 899, ts: '2026-12-06 14:01', name: '박보검', school: '서정초', detail: { 1: { ok: false, mine: '1' } } });   // 학교가 다른 동명이인 — 잇지 않는다
  DB.subs.push({ id: 900, ts: '2026-12-06 14:05', name: '박보검', school: '화정초', detail: { 1: { ok: true, mine: '5' }, 2: { ok: false, mine: '3' }, 3: { ok: true, mine: '2' }, 4: { ok: false, mine: '' } }, timelog: { act: 600, alt: { 2: 1 } } }); }
  await pg.click('[data-find]'); await pg.waitForSelector('.res .big');
  ok(/50/.test(await pg.textContent('.res .big')) && /2번/.test(await pg.textContent('.wrongs')) && /4번/.test(await pg.textContent('.wrongs')), 'H WORK 제출로 결과: 50점 · 틀린 2·4번');
  ok((await pg.$$('.bar')).length === 2 && DB.res[0].sub_id === 900 && JSON.stringify(DB.res[0].areas) === JSON.stringify([{ name: '사고', correct: 1, total: 2 }, { name: '문법', correct: 1, total: 2 }]), '영역별 막대 · 제출 번호 이음');
  ok(/teacher=eq\.이수경/.test(calls.hwq[0]) && /code=eq\.입학 테스트 · 중1/.test(calls.hwq[0]) && /ts=gte\.2026-12-06 13:59/.test(calls.hwq[0]), '제출 찾기 = 강사·과제·이름·시작 뒤');
  ok(DB.wait[0].test_score === '50점' && DB.wait[0].cs_stage === '입테 완료', '대기 슈스 줄에 점수·단계');
  ok(DB.res[0].solve && DB.res[0].solve.alt && String(DB.res[0].solve.alt[2]) === '1', 'H WORK 2순위 답(timelog.alt)을 응시 기록에');
  if (!process.env.ADM_SEED){
  console.log('④ 답 직접 입력(고치기)');
  await pg.click('.res [data-omr]'); await pg.waitForSelector('.omr');
  await pg.click('[data-pk="2:1"]'); await pg.click('[data-pk="3:3"]'); await pg.click('[data-pk="4:4"]'); await pg.click('[data-omrsave="1"]');
  await pg.waitForFunction(() => /100/.test((document.querySelector('.res .big') || {}).textContent || ''));
  ok(DB.res.length === 1 && DB.res[0].score === 100 && DB.res[0].sub_id === 900, '같은 응시를 H WORK 정답으로 다시 채점(복수 정답)');
  await pg.click('.res [data-omr]'); await pg.click('[data-pk="2:3"]'); await pg.click('[data-pk="4:4"]');
  await pg.click('[data-omr2="1"]'); await pg.click('[data-pk="4:4"]');
  ok(await pg.$eval('[data-pk="4:4"]', b => b.classList.contains('a2')), '답 직접 입력 — 2순위 답 표시');
  await pg.click('[data-omrsave="1"]');
  await pg.waitForFunction(() => /50/.test((document.querySelector('.res .big') || {}).textContent || ''));
  }
  console.log('⑤ 성적표');
  await pg.fill('#r-cm', '독서 기초부터 다지면 좋겠습니다.');
  await pg.click('[data-mark="focus:상"]'); await pg.click('[data-mark="diff:중"]'); await pg.click('[data-mark="time:모자람"]');
  await pg.fill('#r-slot', '정규 가 토 11:00 (12/16부터)'); await pg.click('[data-save=cm]');
  await pg.waitForFunction(() => /저장했습니다/.test(document.getElementById('m-cm').textContent));
  ok(DB.res[0].comment === '독서 기초부터 다지면 좋겠습니다.' && DB.res[0].slot_note === '정규 가 토 11:00 (12/16부터)' && JSON.stringify(DB.res[0].marks) === JSON.stringify({ focus: '상', diff: '중', time: '모자람' }), '종합 의견·표시·배정 예정 시간 저장');
  await pg.click('[data-rc]'); await pg.waitForSelector('#rcModal.on .rp');
  ok((await pg.$$('#rcPrev .rp')).length === 2, '성적표 2쪽');
  const p1 = (await pg.textContent('#rcPrev .rp:nth-child(1)')).replace(/\s+/g, ' '), p2 = (await pg.textContent('#rcPrev .rp:nth-child(2)')).replace(/\s+/g, ' ');
  ok(/문항 분석표 · 정오표/.test(p1) && (await pg.$$('#rcPrev .rp:nth-child(1) table.an tr.x')).length === 2 && !/학생 답/.test(p1) && (process.env.ADM_SEED || (/매력적인 오답/.test(p1) && /2순위 체크/.test(p1) && /2순위 정오/.test(p1) && /매력적인 오답.*4번/.test(p1))), '1쪽: 평가 요소·정오·2순위 답(맞았을지)');
  ok(/풀이 관찰 진단/.test(p1) && /집중도/.test(p1) && /체감 난도/.test(p1) && /응시 시간 \(30분\)/.test(p1) && !/화면을 벗어난|멈췄다가|응시 방법|답을 고르지 않은/.test(p1) && !(await pg.$('#rcPrev .rp:nth-child(1) .memo')), '1쪽: 풀이 관찰 진단 = 세 항목만');
  ok(/응시 시간 \(30분\)/.test(p1) && (await pg.$$eval('#rcPrev .rp:nth-child(1) .mo i.on', es => es.map(e => e.textContent.replace(/\W*✓/, '')).join(','))) === '상,중,모자람', '1쪽: 집중도·체감 난도·응시 시간 표시');
  { const rv = await pg.$$eval('#rcPrev .rp:nth-child(1) .rvw .rvi', xs => xs.map(x => x.textContent));
    ok(process.env.ADM_SEED || (rv.length === 2 && /조건에 맞는 표현\s*2번/.test(rv[0]) && /고쳐 쓰기\s*4번/.test(rv[1]) && /조건을 번호로 나눈 뒤/.test(rv[0]) && !/음운·표준 발음/.test(rv.join(''))), '1쪽: 다시 공부할 것 — 틀린 문항을 능력 기준별로·공부 방법', rv);
    ok(/<b class="skn">조건에 맞는 표현<\/b>조건 표현/.test(await pg.innerHTML('#rcPrev .rp:nth-child(1) table.an')), '1쪽: 평가 요소 앞에 능력 기준'); }
  ok(/상세 리포트/.test(p2) && /학생 · 학부모님용/.test(p2) && /2\s*\/ 4/.test(p2) && !!(await pg.$('#rcPrev .rp:nth-child(2) .nl .bd.on')), '2쪽: 총점·수준');
  ok(/사고 보통/.test(await pg.textContent('#rcPrev .rp:nth-child(2) .p2diag .dg .dd')) && (process.env.ADM_SEED || (/특히 약한 곳 조건에 맞는 표현\(2번\)/.test(p2) && /특히 약한 곳 고쳐 쓰기\(4번\)/.test(p2))) && /문항/.test(await pg.textContent('#rcPrev .rp:nth-child(2) .p2chart .cn small')) && !/붉은/.test(p2) && !!(await pg.$('#rcPrev .rp:nth-child(2) .radar svg polygon')), '2쪽: 영역 진단·특히 약한 곳(능력 기준·번호)·문항 수·그래프');
  ok(/독서 기초부터/.test(p2) && /배정 예정 시간\s*정규 가 토 11:00 \(12\/16부터\)/.test(p2) && !/추천 학습/.test(p2), '2쪽: 종합 의견·배정 예정 시간');
  if (fail) console.log(p1, '\n', p2);
  { const push0 = calls.push;
    ok(await pg.isVisible('#rcTalk'), '성적표 미리보기에 [슈톡에 올리기]');
    await pg.click('#rcTalk');
    await pg.waitForFunction(() => /슈톡 대화방에 올렸습니다|올리지 못했습니다/.test((document.getElementById('rcMsg') || {}).textContent || ''), null, { timeout: 30000 });
    const ms = (calls.msg || []).pop(), st = (calls.sto || []).filter(x => x.m === 'POST');
    ok(/슈톡 대화방에 올렸습니다/.test(await pg.textContent('#rcMsg')) && st.length === 2 && st.every(x => /^\/storage\/v1\/object\/msg-files\/m\/\d{6}\/[a-z0-9]{24}\.jpg$/.test(x.p) && x.ct === 'image/jpeg' && x.len > 20000), '쪽마다 JPEG 를 msg-files 에 올림');
    ok(ms && /^\[입학상담\] 박보검 입학테스트 성적표/.test(ms.p_body) && ms.p_files.length === 2 && /1쪽\.jpg$/.test(ms.p_files[0].name) && ms.p_mentions.length === 0, 'msg_send 본문·파일 두 장');
    await pg.waitForTimeout(300); ok(calls.push > push0, '슈톡 알림(msg-push send)');
    ok(await pg.evaluate(() => document.getElementById('rcshot').innerHTML === ''), '그림용 임시 칸 비움'); }
  if (SHOT){ await pg.evaluate(() => { document.getElementById('rcwrap').innerHTML = document.getElementById('rcPrev').innerHTML; document.body.classList.add('rc-print'); fitRc(document.getElementById('rcwrap')); });
    await pg.emulateMedia({ media: 'print' }); await pg.pdf({ path: path.join(SHOT, 'adm-report.pdf'), format: 'A4', printBackground: true, preferCSSPageSize: true });
    await pg.emulateMedia({ media: 'screen' }); await pg.evaluate(() => document.body.classList.remove('rc-print')); }
  await pg.click('#rcClose');
  console.log('⑥ 결과 안내 · 등록');
  await pg.click('[data-out=합격]'); await pg.waitForFunction(() => /저장했습니다/.test(document.getElementById('m-out').textContent));
  ok(DB.wait[0].test_result === '합격' && DB.wait[0].cs_stage === '결과 안내', '합격 · 단계 결과 안내');
  ok(!(await pg.$('#g-name')) && !(await pg.$('#g-pp1')) && /1단계 학생 정보와 입학 카드/.test(await pg.textContent('#m-reg')), '등록 칸 없이 1단계·입학 카드 값으로');
  { // 이미 등록된 같은 학생(이름·학부모님 번호·학교) — 막고 '그래도 등록하기'도 없다(2026-12-12)
    const w0 = DB.wait[0], dup = { id: 77, seq: 39, name: w0.name, school: w0.school + '등학교', grade: '2027 중등 1학년', student_id: String(w0.phone_parent).replace(/\D/g, '').slice(-8), enrolled: '', code: 'dupdupdup1' };
    DB.students.push(dup); const n0 = DB.students.length;
    await pg.click('[data-reg="1"]'); await pg.waitForFunction(() => /이미 등록된 학생/.test(document.getElementById('g-warn').textContent));
    ok(DB.students.length === n0 && !(await pg.$('[data-reg="force"]')) && !!(await pg.$('[data-reg="link:77"]')), '같은 학생은 새로 등록하지 않고 [이미 등록된 학생으로 입학 처리]만');
    DB.students.splice(DB.students.indexOf(dup), 1); await pg.evaluate(() => { document.getElementById('g-warn').innerHTML = ''; }); }
  { // 동명이인(다른 학교) — 다음 비어 있는 알파벳으로 등록하기 단추(퇴원생 B 도 건너뜀, 2026-12-18)
    const w0 = DB.wait[0], o1 = { id: 78, seq: 38, name: w0.name, school: '다른중', grade: '2026 중등 2학년', student_id: '99990000', enrolled: '', code: 'samename01' },
      o2 = { id: 79, seq: 37, name: w0.name + 'B', school: '먼중', grade: '2026 중등 1학년', student_id: '99990001', enrolled: '퇴원', code: 'samename02' };
    DB.students.push(o1, o2); const n0 = DB.students.length;
    await pg.click('[data-reg="1"]'); await pg.waitForFunction(() => /확인해 주세요/.test(document.getElementById('g-warn').textContent));
    ok(DB.students.length === n0 && !!(await pg.$('[data-reg="as:' + w0.name + 'C"]')) && !!(await pg.$('[data-reg="force"]')), '동명이인이면 [' + w0.name + 'C(으)로 등록하기] — 퇴원생 B 를 건너뜀');
    DB.students.splice(DB.students.indexOf(o1), 2); await pg.evaluate(() => { document.getElementById('g-warn').innerHTML = ''; }); }
  await pg.click('[data-reg="1"]'); await pg.waitForSelector('#pl-box select');
  const st = DB.students.find(s => s.name === '박보검');
  ok(st && /^[a-z0-9]{10}$/.test(st.code) && st.student_id === '12345678' && st.seq === 41 && st.grade === '2027 중등 1학년' && st.phone_parent1 === '01012345678' && st.phone_student === '01099998888', '학생 등록 · 접근코드·학생ID·순서·연락처(입학 카드)');
  const add = calls.gas.find(g => g.action === 'addStudent');
  ok(add && add.token === st.code && add.force === '1', '시트 사본에 같은 접근코드');
  ok(DB.wait[0].status === '입학' && DB.wait[0].student_id === 50, '대기 슈스 줄 입학 · 등록한 학생 번호(student_id)');
  if (SHOT) await pg.screenshot({ path: path.join(SHOT, 'adm-detail.png'), fullPage: true });
  console.log('⑦ 시간표 배치');
  const kinds = await pg.evaluate(() => ['p-a', 'p-b', 'p-p', 'p-c'].map(id => [].map.call(document.querySelectorAll('#' + id + ' option'), o => o.value).filter(Boolean).join(',')));
  ok(kinds.join(' / ') === '정규|r200 / 정규|r201 / 내신|n201,내신|n200 / 내신|n202', '드롭다운마다 그 종류 반만 (가·나·진도·확인) — ' + kinds.join(' / '));
  await pg.selectOption('#p-a', '정규|r200'); const hasP27 = !!(await pg.$('#p27g')); if (hasP27) await pg.selectOption('#p27g', 'jj-1');   // 12/14 개편 뒤엔 2027 계획 칸이 없다
  await pg.click('[data-place="1"]'); await pg.waitForTimeout(200);
  ok(/첫 등원일/.test(await pg.textContent('#m-pl')), '첫 등원일 없으면 막음');
  const plq = await pg.$$eval('[data-plq]', a => a.map(b => b.getAttribute('data-plq')));
  ok(plq.length === 1, '고른 반의 다음 수업 날짜 빠른 고르기 — ' + plq.join());
  await pg.evaluate(() => { const t = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10); document.getElementById('p-start').value = t; });
  await pg.click('[data-place="1"]'); await pg.waitForFunction(() => /넣었습니다/.test(document.getElementById('m-pl').textContent));
  ok(DB.tt[0].roster === '김재원 박보검', '반 명단에 붙임 (첫 등원 오늘 → 표기 없음)');
  ok(calls.ttlog[0] && calls.ttlog[0].kind === '추가' && calls.ttlog[0].to_class_id === 'r200', '시간표 기록');
  ok(calls.gas.some(g => g.action === 'timetableAdd' && g.toId === 'r200'), '시트 사본 timetableAdd');
  ok(calls.stuPatch && calls.stuPatch.body.class_a === '토11:00' && /id=eq\.50/.test(calls.stuPatch.q), '학생정보 정규 가 시간');
  if (hasP27) ok(DB.planStu[0] && DB.planStu[0].ga === 'jj-1' && DB.planStu[0].student === '박보검', '2027 계획에도');
  { // 이미 넣은 반 안내 · '응시 중' 기록이 남아 있어도 바뀐 것이 없으면 고르던 칸을 지우지 않는다(2026-12-27)
    const keep = await pg.evaluate(async () => {
      const id = S.sel, L0 = loadResults, R0 = loadRows, old = S.res[id], add = { id: 9999, status: '응시 중', test_key: 'm1' };
      S.res[id] = [add].concat(old || []);
      loadResults = () => { S.res[id] = JSON.parse(JSON.stringify([add].concat(old || []))); return Promise.resolve(S.res[id]); }; loadRows = () => Promise.resolve();
      document.getElementById('p-b').value = '정규|r201'; if (document.activeElement) document.activeElement.blur();
      const drew = await pollDet(); await new Promise(z => setTimeout(z, 200));
      const v = document.getElementById('p-b').value; loadResults = L0; loadRows = R0; S.res[id] = old;
      S.tt = null; fillPlace(cur()); await new Promise(z => setTimeout(z, 300));
      const n = document.getElementById('pl-had'); return { drew, v, had: n ? n.textContent : '' };
    });
    ok(keep.drew === false && keep.v === '정규|r201', '응시 중이어도 바뀐 것이 없으면 고르던 반이 남음 — ' + keep.v);
    ok(/이미 시간표에 들어 있습니다/.test(keep.had), '이미 넣은 반 안내 — ' + keep.had.slice(0, 60)); }
  console.log('⑦-2 신입생 안내 알림톡');
  await pg.waitForSelector('[data-nssend]');
  const ns = await pg.evaluate(() => ({ first: document.getElementById('ns-first').value, place: document.getElementById('ns-place').value,
    whos: [].map.call(document.querySelectorAll('.ns-w'), x => x.value + ':' + x.checked + ':' + x.disabled).join(','), pv: document.getElementById('ns-pv').textContent }));
  ok(/^\d{1,2}\/\d{1,2}\(토\) 11:00 중1 가$/.test(ns.first), '첫 수업 = 넣은 반 다음 수업 — ' + ns.first);
  ok(/^정리정독 중등센터/.test(ns.place), '장소 = 그 반 센터 주소');
  ok(ns.whos === '학생:true:false,학부모1:true:false,학부모2:true:false', '받는 분 — 번호 있는 분만 체크 · ' + ns.whos);
  ok(/박보검 학생의 등록이 완료되었습니다/.test(ns.pv) && /첫 수업: /.test(ns.pv), '미리보기');
  const n0 = calls.gas.filter(x => x.action === 'alimSend').length;
  await pg.click('[data-nssend]'); await pg.waitForFunction(() => /보냈습니다/.test((document.getElementById('m-ns') || {}).textContent || ''));
  const nsb = calls.gas.filter(x => x.action === 'alimSend').slice(n0)[0];
  ok(nsb && nsb.kind === 'newstu' && nsb.items.length === 3 && nsb.items[0].vars['접근코드'] === st.code && nsb.items[0].cls === '신입' && /^N:\d{4}-\d{2}-\d{2}\|신입$/.test(nsb.items[0].date), 'alimSend newstu 본문 (접근코드·중복 키)');
  ok((DB.wait[0].cs_log || []).some(l => /^알림톡 · 신입생 안내/.test(l.what)), '기록 · 신입생 안내');
  ok(/보냄 ·/.test(await pg.textContent('#ns-box')), '보냄 표시');
  console.log('⑧ 새 학생');
  if (await pg.isVisible('#backBtn')) await pg.click('#backBtn');
  await pg.click('#newBtn'); await pg.fill('#n-name', '새학생'); await pg.selectOption('#n-via', '카카오톡'); await pg.click('#n-save');
  await pg.waitForSelector('.row.on', { state: 'attached' }); await pg.waitForSelector('.step');
  ok(DB.wait[2] && DB.wait[2].cs_stage === '문의' && DB.wait[2].author_name === '고희주' && DB.wait[2].year >= 2027, '문의 접수');
  await pg.setViewportSize({ width: 390, height: 800 }); await pg.waitForTimeout(200);
  ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), '휴대폰 가로 넘침 없음');
  console.log('⑨ 오늘 일정 · 정렬');
  {
    const t = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
    DB.wait.push({ id: 91, kind: '예비', name: '가오늘', year: 2027, grade: '중1', school: '화정초', status: '대기', started_on: '2026-11-01', cs_stage: '입테 예정', test_at: t + 'T08:00:00+09:00', test_loc: '본원', cs_log: [] });
    DB.wait.push({ id: 92, kind: '예비', name: '나오늘', year: 2027, grade: '중1', school: '화정초', status: '대기', started_on: '2026-12-01', cs_stage: '상담 예정', cs_at: t + 'T07:30:00+09:00', cs_log: [] });
    await pg.setViewportSize({ width: 1200, height: 900 });
    await pg.goto(BASE + '/admission.html'); await pg.click('#startBtn'); await pg.waitForSelector('.row');
    ok(/오늘 일정 2/.test(await pg.textContent('#fil')) && await pg.evaluate(() => document.querySelector('#fil [data-fil=오늘]').classList.contains('on')), '오늘 일정이 있으면 오늘 일정부터');
    const names = await pg.$$eval('.row .n', a => a.map(x => x.textContent));
    if (SHOT) await pg.screenshot({ path: path.join(SHOT, 'adm-today.png') });
    ok(names.join() === '나오늘,가오늘' && /오늘 오전 8:00 입테 · 본원/.test(await pg.textContent('.row[data-w="91"]')) && /시간 순/.test(await pg.textContent('.dayhd')), '오늘 목록 = 시간 순 · 오늘 시각·장소', names.join());
    await pg.fill('#q', '가오늘'); await pg.dispatchEvent('#q', 'input'); await pg.waitForTimeout(150);
    { const hd = await pg.textContent('.dayhd'); ok(/전체 학생 검색 결과 · 1명/.test(hd) && !/오늘 상담/.test(hd), '접힌 채 찾으면 제목은 전체 학생 검색 결과(오늘 일정 제목 아님)', hd); }
    await pg.fill('#q', ''); await pg.dispatchEvent('#q', 'input'); await pg.waitForTimeout(150);
    ok(/시간 순/.test(await pg.textContent('.dayhd')), '찾기를 비우면 오늘 일정 제목으로 돌아온다');
    await pg.click('#moreBtn'); await pg.click('#fil [data-fil=전체]'); await pg.selectOption('#sortSel', 'name');
    const nm2 = await pg.$$eval('.row .n', a => a.map(x => x.textContent));
    ok(nm2.slice().sort((x, y) => x.localeCompare(y, 'ko')).join() === nm2.join() && await pg.evaluate(() => localStorage.getItem('adm_sort')) === 'name', '가나다 정렬 · 이 기기에 기억');
    await pg.selectOption('#sortSel', 'new');
    { const n3 = await pg.$$eval('.row .n', a => a.map(x => x.textContent)); ok(n3.indexOf('나오늘') < n3.indexOf('가오늘'), '최근 등록 순'); }
  }
  console.log('⑩ 통화하며 입테 일정 한 번에');
  { const w = DB.wait[0]; w.cs_log = []; w.test_at = null; w.test_loc = ''; w.test_by = null; w.test_by_name = ''; w.cs_stage = '문의';
    const dm0 = calls.dm.length, al0 = calls.gas.filter(x => x.action === 'alimSend').length;
    await pg.goto(BASE + '/admission.html?w=1&call=1'); await pg.waitForSelector('#callBox');
    ok(await pg.waitForFunction(() => document.activeElement && document.activeElement.id === 'cb-memo', null, { timeout: 4000 }).then(() => true, () => false), '?call=1 → 통화 메모 칸에 커서', await pg.evaluate(() => (document.activeElement || {}).id + '|' + location.search));
    ok((await pg.$$('#callBox .qp[data-qd]')).length === 4 && (await pg.$$('#callBox .qp[data-qt]')).length === 4, '빠른 날짜 4·시간 4');
    ok(await pg.$eval('#cbSave', b => b.disabled) && !(await pg.isVisible('#cb-date')), '결과를 고르기 전엔 저장 잠김 · 일정 칸 숨김');
    ok((await pg.$$eval('#callBox .cres .pill', a => a.map(x => x.textContent))).join() === '입테 일정 잡기,계속 대기,대기하지 않음,입학 제한', '통화 결과 알약 넷');
    await pg.fill('#cb-memo', '일요일 오후 가능');
    await pg.click('#callBox .cres [data-cres="sched"]');
    ok(await pg.isVisible('#cb-date') && /일정 저장/.test(await pg.textContent('#cbSave')) && !(await pg.$eval('#cbSave', b => b.disabled)), '[입테 일정 잡기] → 일정 칸 · 버튼 이름');
    await pg.click('#callBox .qp[data-qd]');
    ok(await pg.evaluate(() => !!document.getElementById('cb-date').value && !document.getElementById('cb-time').value), '빠른 날짜 → 날짜 칸');
    await pg.click('[data-save="callsched"]');
    ok(/날짜와 시간/.test(await pg.textContent('#m-cb')), '날짜만 있으면 막음');
    await pg.click('#callBox .qp[data-qt="16:00"]'); await pg.selectOption('#cb-loc', '');
    await pg.click('[data-save="callsched"]');
    ok(/장소/.test(await pg.textContent('#m-cb')), '장소 없으면 막음');
    await pg.selectOption('#cb-loc', '본원'); await pg.selectOption('#cb-by', PARK);
    await pg.waitForFunction(() => document.querySelectorAll('#cb-pla option').length > 1, null, { timeout: 4000 }).catch(() => {});
    const gaOpts = await pg.$$eval('#cb-pla option', a => a.map(o => o.value).filter(Boolean));
    ok(gaOpts.join() === 'r200', '일정 칸에 정규 가 반 드롭다운 (그 학년 가 반만) — ' + gaOpts.join());
    const ckOpts = await pg.$$eval('#cb-plc option', a => a.map(o => o.value).filter(Boolean));
    ok(ckOpts.join() === 'n202', '내신 확인 반 드롭다운 (확인 반만) — ' + ckOpts.join());
    await pg.selectOption('#cb-pla', 'r200'); await pg.selectOption('#cb-plc', 'n202');
    if (SHOT) await (await pg.$('#callBox')).screenshot({ path: path.join(SHOT, 'adm-callbox.png') });
    await pg.click('[data-save="callsched"]');
    await pg.waitForFunction(() => /알림톡 보내기\]를 눌러/.test((document.getElementById('m-test') || {}).textContent || ''));
    const wp = calls.waitPatch.filter(x => x.test_at).pop();
    ok(wp && wp.test_loc === '본원' && wp.test_by === PARK && wp.cs_stage === '입테 예정' && /T16:00:00\+09:00$/.test(wp.test_at), '한 번 저장 = 일정·담당·입테 예정');
    ok(/^통화 · 일요일 오후 가능$/.test(wp.cs_log[0].what) && /^입학테스트 예약 .*본원/.test(wp.cs_log[1].what), 'cs_log 통화·예약');
    ok(wp.want_book === '정규' && wp.want_class_id === 'r200' && wp.want_class_name === '중1 가' && wp.cs_log.some(l => /^반 배치 예정 · 정규 가 중1 가 토 11:00.* \/ 내신 확인 중1 확인/.test(l.what) && l.cls && l.cls.a === 'r200' && l.cls.c === 'n202' && !l.cls.b), '가 반 배치 예정 저장 (희망 반 · 기록)');
    await pg.waitForFunction(() => /중1 가/.test((document.querySelector('.schedcard .gal') || {}).textContent || ''), null, { timeout: 4000 }).then(() => ok(true, '일정 카드에 가 반 표시'), () => ok(false, '일정 카드에 가 반 표시'));
    ok(calls.dm.length === dm0 + 1 && /\[입학상담\] 박보검 입학테스트 .*본원/.test(calls.dm[calls.dm.length - 1].p_text), '담당자 DM');
    const al = calls.gas.filter(x => x.action === 'alimSend');
    ok(al.length === al0 && !(await pg.$('#cb-alim')), '학부모님 알림톡은 저절로 가지 않음');
    await pg.click('[data-admalim]'); await pg.waitForFunction(() => /보냈습니다/.test((document.getElementById('m-alim') || {}).textContent || ''));
    const al2 = calls.gas.filter(x => x.action === 'alimSend');
    ok(al2.length === al0 + 1 && al2[al2.length - 1].items[0].vars['학원번호'] === '031-973-4497', '[학부모님께 알림톡 보내기]를 눌러야 감');
    ok(!(await pg.$('#callBox')) && !!(await pg.$('.schedcard')), '결과 안내 · 상자 닫히고 요약 카드');
    ok(await pg.evaluate(() => localStorage.getItem('adm_loc')) === '본원', '장소를 이 기기에 기억');
    // 계속 대기 · 대기하지 않음 · 블랙
    const reset = () => { const x = DB.wait[0]; x.want_class_id = ''; x.want_class_name = ''; x.want_book = ''; x.cs_log = []; x.test_at = null; x.test_loc = ''; x.test_by = null; x.test_by_name = ''; x.cs_stage = '문의'; x.status = '대기'; x.done_note = ''; };
    reset(); await pg.goto(BASE + '/admission.html?w=1&call=1'); await pg.waitForSelector('#callBox');
    ok(await pg.$eval('#cb-loc', e => e.value) === '본원', '장소 기본값 = 마지막에 쓴 곳');
    await pg.fill('#cb-memo', '1월에 다시'); await pg.click('#callBox .cres [data-cres="wait"]');
    ok(!(await pg.isVisible('#cb-date')) && !(await pg.isVisible('#cb-why')) && !(await pg.isVisible('.cb-send')), '[계속 대기] → 일정·사유·보낼 것 숨김');
    await pg.click('#cbSave'); await pg.waitForFunction(() => /계속 대기/.test((document.getElementById('m-test') || {}).textContent || ''));
    let lp = calls.waitPatch[calls.waitPatch.length - 1];
    ok(!lp.test_at && !lp.status && /^통화 · 1월에 다시$/.test(lp.cs_log[lp.cs_log.length - 1].what) && !!(await pg.$('.callline')), '계속 대기 = 통화 기록만');
    reset(); await pg.goto(BASE + '/admission.html?w=1'); await pg.waitForSelector('#callBox');
    await pg.click('#callBox .cres [data-cres="stop"]');
    ok(await pg.isVisible('#cb-why') && /선택/.test(await pg.textContent('#cb-whyl')), '[대기하지 않음] → 사유(선택)');
    await pg.fill('#cb-why', '다른 학원 등록'); await pg.click('#cbSave');
    await pg.waitForFunction(() => /대기를 마쳤습니다/.test((document.getElementById('m-test') || {}).textContent || ''));
    lp = calls.waitPatch[calls.waitPatch.length - 1];
    ok(lp.status === '의사없음' && lp.done_note === '다른 학원 등록' && /대기 종료 · 입학 의사 없음/.test(lp.cs_log[lp.cs_log.length - 1].what) && /입학 의사 없음/.test(await pg.textContent('#step2')), '대기하지 않음 = 입학 의사 없음 상태');
    reset(); await pg.goto(BASE + '/admission.html?w=1'); await pg.waitForSelector('#callBox');
    await pg.click('#callBox .cres [data-cres="black"]'); await pg.click('#cbSave');
    ok(/입학 제한 사유/.test(await pg.textContent('#m-cb')) && calls.waitPatch[calls.waitPatch.length - 1] === lp, '블랙은 사유가 없으면 막음');
    await pg.fill('#cb-why', '상담 중 폭언'); await pg.click('#cbSave');
    await pg.waitForFunction(() => /입학 제한으로 처리/.test((document.getElementById('m-test') || {}).textContent || ''));
    lp = calls.waitPatch[calls.waitPatch.length - 1];
    ok(lp.status === '블랙' && lp.done_note === '상담 중 폭언', '블랙 처리');
    reset(); }
  console.log('⑪ 지금 할 단계만 펼치기 · 학생 정보 한 줄');
  { await pg.evaluate(() => localStorage.setItem('adm_unfold', '0'));
    await pg.goto(BASE + '/admission.html?w=1'); await pg.waitForSelector('#callBox', { state: 'attached' }); await pg.waitForTimeout(300);
    const st = await pg.evaluate(() => [...document.querySelectorAll('#det .step')].map(x => (x.classList.contains('fold') ? 'f' : x.classList.contains('now') ? 'n' : 'o')).join(''));
    ok(/^o[fn]{6}$/.test(st) && st.split('n').length === 2, '지금 할 단계 하나만 펼침 · 나머지는 머리만', st);
    const nowN = st.indexOf('n') + 1;
    ok(!(await pg.$('#i-name')) && /박보검/.test(await pg.textContent('.sum1')) && /010-1234-5678/.test(await pg.textContent('.sum1')), '학생 정보는 한 줄 요약');
    ok(!(await pg.evaluate(() => document.getElementById('csFold').open)) || !!DB.wait[0].cs_note, '상담 칸은 접힘(기록 없을 때)');
    await pg.click('[data-einfo="1"]'); ok(!!(await pg.$('#i-name')), '[고치기] → 학생 정보 칸');
    await pg.click('[data-einfo="0"]'); ok(!(await pg.$('#i-name')), '[닫기] → 다시 한 줄');
    { const fi = st.indexOf('f'); await pg.click('#det .step:nth-of-type(' + (fi + 1) + ') h2'); ok(await pg.evaluate(i => !document.querySelectorAll('#det .step')[i].classList.contains('fold'), fi), '접힌 단계 머리를 누르면 펼침'); }
    ok(await pg.evaluate(() => document.querySelector('#flow span.now').getAttribute('data-jump')) === String(nowN), '위 단계 알약에 지금 단계 표시');
    if (SHOT) await pg.screenshot({ path: path.join(SHOT, 'adm-step2-new.png'), fullPage: true });
    await pg.evaluate(() => localStorage.setItem('adm_unfold', '1')); }
  ok(perr === 0, '페이지 오류 없음');
  await browser.close(); server.close();
  console.log(`\n${pass} 통과 · ${fail} 실패`); process.exit(fail ? 1 : 0);
})();
