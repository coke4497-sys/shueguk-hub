/* 알림톡 보내기(alimtalk.html) 브라우저 E2E (2026-09-29)
 * 가짜 수파베이스·가짜 리포트 백엔드로 실제 페이지를 띄워
 *   탭 세 개(보내기·발송 내역·설정, #settings 해시) · 설정 상태·종류 드롭다운(준비 전 잠금) · 반/학년/개인 고르기 · 받는 분 체크 · 연락처/접근코드 없는 학생 안내 ·
 *   동명이인·미등록 안내 · 미리보기 · 확인 창 뒤 alimSend 본문(받는 분마다 한 건, 중복 키 N:날짜|제목, 50건씩) · 결과 · 최근 기록
 * 을 검사한다. 원격에는 아무것도 보내지 않는다.
 *   실행: NODE_PATH=$(npm root -g) node tools/alimtalk-e2e-test.js
 */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const PORT = 8943;
const SB = 'https://bangdbhqpphqqdwcledg.supabase.co';
let n = 0, bad = 0;
function ok(cond, label){ n++; if (!cond){ bad++; console.error('  ✗', label); } else console.log('  ✓', label); }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const location_ = u => { const i = u.indexOf('#'); return i < 0 ? '' : u.slice(i); };

const STUDENTS = [
  { id: 1, name: '김철수', school: '화정고', grade: '2026 고등 1학년', code: 'tok-kim', enrolled: '재원', phone_student: '010-1111-0001', phone_parent1: '01022220001', phone_parent2: '' },
  { id: 2, name: '박민수', school: '화정고', grade: '2026 고등 1학년', code: 'tok-park', enrolled: '재원', phone_student: '', phone_parent1: '01022220002', phone_parent2: '01033330002' },
  { id: 3, name: '한동명', school: '화정고', grade: '2026 고등 1학년', code: 'tok-h1', enrolled: '재원', phone_student: '01011110003', phone_parent1: '', phone_parent2: '' },
  { id: 4, name: '한동명', school: '능곡고', grade: '2026 고등 1학년', code: 'tok-h2', enrolled: '재원', phone_student: '01011110004', phone_parent1: '', phone_parent2: '' },
  { id: 5, name: '코드없음', school: '화정고', grade: '2026 고등 1학년', code: '', enrolled: '재원', phone_student: '01011110005', phone_parent1: '', phone_parent2: '' },
  { id: 6, name: '번호없음', school: '화정고', grade: '2026 고등 1학년', code: 'tok-none', enrolled: '재원', phone_student: '', phone_parent1: '', phone_parent2: '' },
  { id: 7, name: '퇴원생', school: '화정고', grade: '2026 고등 1학년', code: 'tok-out', enrolled: '퇴원', phone_student: '01011110007', phone_parent1: '', phone_parent2: '' },
  { id: 8, name: '이중등', school: '화수중', grade: '2026 중등 2학년', code: 'tok-mid', enrolled: '재원', phone_student: '01011110008', phone_parent1: '01022220008', phone_parent2: '' },
];
for (let i = 0; i < 60; i++) STUDENTS.push({ id: 100 + i, name: '고이' + i, school: '능곡고', grade: '2026 고등 2학년', code: 'c' + i, enrolled: '재원', phone_student: '0104444' + String(1000 + i), phone_parent1: '', phone_parent2: '' });
const CLASSES = [
  { book: '정규', class_id: 'r001', day: '금', start_time: '5:30', teacher: '슈', name: '고1 가', roster: '김철수 박민수(8/30부터) 한동명 (화정)새친구 코드없음 번호없음' },
  { book: '정규', class_id: 'w260912a', day: '토', start_time: '9:30', teacher: '슈', name: '이 주만', roster: '유령' },
];
const tpl = (label, ready) => ({ label, notice: true, ready, vars: ['학생명', '제목', '접근코드'],
  text: '[이수경국어학원] ' + label + '\n#{학생명} 학생에게 ' + label + '가 도착했어요.\n\n▶ #{제목}\n\n학생 페이지에서 내용을 확인해 주세요.',
  buttons: [{ name: '학생 페이지 링크', type: 'WL' }] });
const CFG = { result: 'success', ready: true, smsFallback: true, templates: {
  notice_sched: tpl('수업 일정 안내', true), notice_mock: tpl('주말 실전 모의고사 신청 안내', false),
  // 출석 알림 네 종류 — 백엔드 ALIM_TPL_ 과 같은 변수·문구(options 는 결석 예고만)
  absent: { label: '결석 안내', ready: true, vars: ['학생명', '수업일', '반이름'], text: '[이수경국어학원] 결석 안내\n#{학생명} 학생이 #{수업일} #{반이름} 수업에 결석했습니다.' },
  preabsent: { label: '결석 예고 안내', ready: true, vars: ['학생명', '수업일', '반이름', '알린분', '사유', '보충안내'],
    text: '[이수경국어학원] 결석 예고 안내\n#{학생명} 학생이 #{수업일} #{반이름} 수업에 결석한다는 연락을 #{알린분} 받았습니다.\n사유: #{사유}\n#{보충안내}\n내용이 다르면 학원으로 연락 부탁드립니다.',
    options: { '알린분': ['학부모님께', '학생에게'], '보충안내': ['보충 일정은 별도 안내드립니다.', '당일 결석이므로 보충을 진행하지 않습니다.'] } },
  noshow: { label: '미등원 안내', ready: true, vars: ['학생명', '수업일', '반이름', '학원번호'],
    text: '[이수경국어학원] 미등원 안내\n#{학생명} 학생이 #{수업일} #{반이름} 수업 시간에 아직 등원하지 않았습니다.\n학생과 학부모님께 연락을 드렸으나 연결되지 않았습니다.\n확인 후 학원(#{학원번호})으로 연락 부탁드립니다.' },
  arrived: { label: '지각 등원 안내', ready: false, vars: ['학생명', '수업일', '반이름', '등원시각'],
    text: '[이수경국어학원] 지각 등원 안내\n#{학생명} 학생이 #{수업일} #{반이름} 수업에 지금 등원했습니다. (#{등원시각} 도착)\n앞서 보내 드린 미등원 안내는 확인하지 않으셔도 됩니다.' } } };
const sends = [], getsCalled = [], posts = [];
let AV_S = [], AV_T = [], AV_R = [];
const GLITCH = { n: 0, down: 0 };
const KD = n => new Date(Date.now() + 9 * 3600e3 + n * 86400e3).toISOString().slice(0, 10);   // 한국 날짜 — 발송 내역은 최근 7일만 보인다
const DOWK = ['일', '월', '화', '수', '목', '금', '토'], dowOf = y => DOWK[new Date(y + 'T00:00:00Z').getUTCDay()];
// 출석 알림 검사용 — 오늘 요일(미등원)·내일 요일(결석 예고) 반, 지난 금요일(결석)은 r001
CLASSES.push({ book: '정규', class_id: 'r002', day: dowOf(KD(0)), start_time: '7:30', teacher: '은지', name: '고2 나', roster: '김철수 고이0 고이1', location: '화정센터' });
CLASSES.push({ book: '정규', class_id: 'r003', day: dowOf(KD(1)), start_time: '5:00', teacher: '선주', name: '정리정독 중2', roster: '이중등', location: '정리정독' });
let LAST_FRI = KD(0); for (let i = 0; i < 7; i++) if (dowOf(KD(-i)) === '금'){ LAST_FRI = KD(-i); break; }
const mdOf = y => (+y.slice(5, 7)) + '/' + (+y.slice(8, 10));
const cancels = [], LOG_FROM = [];
let LOG = [{ ts: KD(-1) + ' 18:00', kind: 'notice_sched', student: '김철수', who: '학부모1', to: '01022220001', cls: '공지', date: 'N:2026-09-28|지난 안내', ok: true, message: '' },
  { ts: KD(-1) + ' 18:00', kind: 'notice_sched', student: '새친구', who: '학생', to: '01099990001', cls: '공지', date: 'N:2026-09-28|지난 안내', ok: true, message: '' },
  { ts: KD(-1) + ' 18:00', kind: 'notice_sched', student: '한동명', who: '학생', to: '01011110003', cls: '공지', date: 'N:2026-09-28|지난 안내', ok: true, message: '' }];

function applyFilter(rows, url){
  const u = new URL(url);
  u.searchParams.forEach((v, k) => {
    if (['select', 'order', 'limit', 'offset'].includes(k)) return;
    const m = v.match(/^(eq|not\.like)\.(.*)$/); if (!m) return;
    if (m[1] === 'eq') rows = rows.filter(r => String(r[k]) === m[2]);
    else rows = rows.filter(r => !String(r[k]).startsWith(m[2].replace('*', '')));
  });
  return rows;
}

(async () => {
  const server = http.createServer((req, res) => {
    const f = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()){ res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': f.endsWith('.html') ? 'text/html; charset=utf-8' : 'text/javascript' }); res.end(fs.readFileSync(f));
  }).listen(PORT);
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 } });
  await ctx.addInitScript(() => localStorage.setItem('shueguk_teacher_session_v2', JSON.stringify({
    access_token: 'tok', refresh_token: 'refresh-tok', expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: '11111111-1111-1111-1111-111111111111' } })));
  ctx.setDefaultTimeout(8000);
  let confirmMsg = '';
  ctx.on('dialog', d => { confirmMsg = d.message(); d.accept(); });
  await ctx.route('**/*', async route => {
    const req = route.request(), url = req.url();
    const json = (obj, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: obj === null ? '' : JSON.stringify(obj) });
    if (req.method() === 'OPTIONS') return json(null, 204);
    if (url.includes('fonts.g')) return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
    if (url.startsWith(SB)){
      const p = url.slice(SB.length), auth = req.headers()['authorization'] || '';
      if (p.startsWith('/auth/v1/token')) return json({ access_token: 'tok', refresh_token: 'refresh-tok', expires_in: 3600, user: { id: '1' } });
      if (p.startsWith('/rest/v1/teacher_accounts')) return json([{ user_id: '11111111-1111-1111-1111-111111111111', login_id: 't', display_name: '테스트', active: true }]);
      if (auth !== 'Bearer tok') return json({ error: 'need teacher' }, 401);
      const tbl = p.slice(9).split('?')[0], M = { students: STUDENTS, tt_classes: CLASSES, avail_surveys: AV_S, avail_targets: AV_T, avail_responses: AV_R };
      if (!M[tbl]) return json({ error: 'unhandled' }, 404);
      const off = +(new URL(url).searchParams.get('offset') || 0);
      return json(off ? [] : applyFilter(M[tbl], url));
    }
    if (url.includes('script.google.com')){
      if (GLITCH.down > 0 && req.method() === 'POST'){ GLITCH.down--; return route.abort(); }
      if (req.method() === 'POST'){
        const b = JSON.parse(req.postData());
        if (b.action === 'alimSend'){
          sends.push(b);
          const sent = b.items.map(it => ({ student: it.student, who: it.who, ok: it.to !== '01011110004', dup: it.student === '고이0' || LOG.some(r => r.ok && r.student === it.student && r.who === it.who && r.date === it.date), message: it.to === '01011110004' ? '수신 불가' : '보냈어요' }));
          sent.forEach((x, i) => { if (x.ok && !x.dup) LOG.unshift(b.schedule
            ? { ts: KD(0) + ' 10:0' + (i % 10), kind: b.kind, student: x.student, who: x.who, to: b.items[i].to, cls: b.items[i].cls, date: b.items[i].date, ok: false, res: '예약', sched: b.schedule, groupId: 'GS9', message: '', by: b.by || '' }
            : { ts: KD(0) + ' 10:0' + (i % 10), kind: b.kind, student: x.student, who: x.who, to: b.items[i].to, cls: b.items[i].cls, date: b.items[i].date, ok: true, message: '', by: b.by || '', text: '실제로 보낸 글 · ' + x.student }); });
          if (GLITCH.n > 0){ GLITCH.n--; return json({ result: 'error', message: 'id 파라미터가 없습니다. 예: ?id=서정고3화작' }); }
          return json({ result: 'success', sent, okCount: sent.filter(x => x.ok && !x.dup).length, failCount: sent.filter(x => !x.ok).length });
        }
        if (b.action === 'alimCancel'){ cancels.push(b); let c = 0; LOG.forEach(r => { if (r.groupId === b.groupId && r.res === '예약'){ r.res = '예약 취소'; c++; } }); return json({ result: 'success', canceled: c }); }
        if (b.action === 'alimConfigSet'){ posts.push(b); return json({ result: 'success', saved: Object.keys(b).filter(k => k !== 'action' && k !== 'pw') }); }
        if (b.action === 'alimDiscover'){ posts.push(b); return json({ result: 'success', savedPfId: 'KA01PFtest', channels: [{ pfId: 'KA01PFtest', name: '이수경국어' }],
          templates: { notice_mock: { label: '주말 실전 모의고사 신청 안내', saved: 'KA01TPmock' } }, notes: ['심사 중인 템플릿 1개'] }); }
        return json({ result: 'error' });
      }
      const u = new URL(url); getsCalled.push(u.searchParams.get('action') + '|' + (u.searchParams.get('to') || '')); if (u.searchParams.get('action') === 'alimLog') LOG_FROM.push(u.searchParams.get('from'));
      if (u.searchParams.get('action') === 'alimConfig') return json(CFG);
      if (u.searchParams.get('action') === 'alimLog') return json({ result: 'success', rows: LOG });
      return json({ result: 'error' });
    }
    return route.continue();
  });

  await ctx.addInitScript(() => { window.__alimRetryWait = 50; });
  const pg = await ctx.newPage();
  pg.on('pageerror', e => { bad++; console.error('  ✗ pageerror', e.message); });
  await pg.goto(`http://localhost:${PORT}/alimtalk.html`);
  await pg.waitForFunction(() => document.querySelectorAll('#clsSel option[value*="|"]').length > 0 && /보낼 수 있는/.test(document.getElementById('cfgState').textContent));

  console.log('① 설정·종류');
  const opts = await pg.$$eval('#kindSel option', els => els.map(o => o.value + ':' + o.textContent + ':' + o.disabled));
  ok(opts.join('|') === 'notice_sched:수업 일정 안내:false|notice_mock:주말 실전 모의고사 신청 안내 (준비 전):true|absent:결석 안내:false|preabsent:결석 예고 안내:false|noshow:미등원 안내:false|arrived:지각 등원 안내 (준비 전):true',
     '공지 묶음 뒤에 출석 알림 묶음(결석·예고·미등원·지각 등원 — 2026-10-30), 준비 전은 잠금 — ' + opts.join('|'));
  ok((await pg.$$eval('#kindSel optgroup', els => els.map(o => o.label))).join('|') === '공지 알림|출석 알림 — 수업·학생을 골라 보냅니다', '드롭다운이 공지·출석 두 묶음');
  ok(await pg.inputValue('#kindSel') === 'notice_sched', '기본 = 준비된 첫 종류');
  ok(/4개 \/ 6개/.test(await pg.textContent('#cfgState')), '상태 줄에 보낼 수 있는 종류 수(출석 알림 포함) — ' + (await pg.textContent('#cfgState')));
  ok(!(await pg.$$eval('#clsSel option', els => els.map(o => o.value))).some(v => v.includes('w260912a')), "'이 주만' 반은 목록에 없음");
  ok((await pg.$$eval('.who', els => els.map(e => e.checked))).every(Boolean), '받는 분 학생·학부모1·학부모2 기본 체크');
  await pg.waitForSelector('.log-row', { state: 'attached' });   // 발송 내역 탭은 접혀 있어도 표는 만들어 둔다
  ok(/지난 안내/.test(await pg.textContent('#log')) && /수업 일정 안내/.test(await pg.textContent('#log')), '최근 기록 — 종류 이름·제목으로 묶음');
  ok(getsCalled.some(x => x === 'alimLog|'), '기록 조회에 to를 넘기지 않음(공지 키가 걸러지지 않게)');
  const tips = await pg.$$eval('.log-row .nm', els => els.map(e => e.textContent + '§' + e.title + '§' + e.className));
  const tip = tips.find(x => x.indexOf('김철수') === 0) || '';
  ok(/김철수 · 화정고 고1/.test(tip), '받은 분 이름에 마우스 설명 — 학교·학년 (' + tip.split('§')[1].split('\n')[0] + ')');
  ok(/학생 010-1111-0001/.test(tip) && /학부모님1 010-2222-0001/.test(tip) && /학부모님2 없음/.test(tip), '설명에 학생·학부모님 연락처 전부');
  ok(/학부모님1 010-2222-0001  ← 이 알림톡을 받은 분/.test(tip), '그 알림톡을 받은 분 표시');
  ok(/재원 명단에서 찾지 못했어요/.test(tips.find(x => x.indexOf('새친구') === 0) || '') && /miss/.test(tips.find(x => x.indexOf('새친구') === 0) || ''), '명단 밖 이름은 그렇다고 알림');
  ok(/같은 이름이 둘 이상이라 가리지 못했어요/.test(tips.find(x => x.indexOf('한동명') === 0) || ''), '동명이인은 가리지 못했다고 알림');
  ok(/보낸 사람 기록 없음/.test(await pg.textContent('#log')), '보낸 사람이 없는 옛 기록은 그렇다고 표시');
  { // 보낸 내용 (2026-11-11) — 글이 없는 옛 기록은 템플릿으로 다시 만든다
    const m = await pg.$eval('.log-row details.msg', d => ({ sum: d.querySelector('summary').textContent, box: d.querySelector('.msgbox').textContent, note: d.querySelector('.msgnote').textContent }));
    ok(m.sum === '보낸 내용 보기' && /김철수 학생에게/.test(m.box) && /▶ 지난 안내/.test(m.box) && /템플릿으로 다시 만든/.test(m.note), '옛 기록의 보낸 내용 — 템플릿에 학생명·제목을 넣어 다시 만듦: ' + m.box.split('\n')[1]);
  }

  console.log('①-2 탭 (2026-10-03 디자인 시안)');
  ok(await pg.isVisible('#tab-send') && !(await pg.isVisible('#tab-log')) && !(await pg.isVisible('#tab-settings')), '처음엔 [알림톡 보내기] 탭만 보임');
  await pg.click('#tabs [data-tab="log"]');
  ok(await pg.isVisible('#tab-log') && !(await pg.isVisible('#tab-send')) && location_(await pg.url()) === '#log', '[발송 내역] 탭 — 주소 해시 #log');
  ok((await pg.$$eval('.logtbl thead th', els => els.map(e => e.textContent))).join('|') === '날짜|종류 · 제목|받을 학생|인원|상태', '표 머리 — 날짜·종류·제목·받을 학생·인원·상태');
  ok(/최근 7일 · 3건 · 3명/.test(await pg.textContent('#logSum')), '요약 n건 · m명 — ' + (await pg.textContent('#logSum')));
  ok((await pg.$$eval('.log-row .spill.ok', els => els.length)) === 1 && /전송 완료/.test(await pg.textContent('.log-row .st')), '상태 알약 전송 완료');
  { // 기간·내가 보낸 것만 (2026-12-06 수정 요청 1277)
    console.log('①-3 발송 내역 기간·내가 보낸 것만');
    const extra = [{ ts: KD(-20) + ' 15:00', kind: 'notice_sched', student: '김철수', who: '학생', to: '01011110001', cls: '공지', date: 'N:' + KD(-20) + '|이십일 전 안내', ok: true, message: '', by: '테스트' },
                   { ts: KD(-20) + ' 16:00', kind: 'notice_sched', student: '김철수', who: '학생', to: '01011110001', cls: '공지', date: 'N:' + KD(-20) + '|다른 선생님 안내', ok: true, message: '', by: '다른쌤' }];
    LOG.push(...extra);
    ok(await pg.$eval('#logDays button.on', b => b.textContent) === '최근 7일' && !/이십일 전/.test(await pg.textContent('#log')), '기본은 최근 7일 — 20일 전 기록 안 보임');
    await pg.click('#logDays button[data-d="30"]'); await pg.waitForFunction(() => /최근 30일/.test(document.getElementById('logSum').textContent));
    ok(/이십일 전 안내/.test(await pg.textContent('#log')) && /다른 선생님 안내/.test(await pg.textContent('#log')), '최근 30일 — 20일 전 기록이 보임');
    ok(LOG_FROM[LOG_FROM.length - 1] === KD(-31), '30일도 예약 때문에 31일치를 받음 — from ' + LOG_FROM[LOG_FROM.length - 1]);
    ok(/테스트 선생님/.test(await pg.textContent('#logMineLb')), '내가 보낸 것만 옆에 로그인 이름 — ' + (await pg.textContent('#logMineLb')));
    await pg.check('#logMine'); await pg.waitForFunction(() => /내가 보낸 것/.test(document.getElementById('logSum').textContent));
    ok(/이십일 전 안내/.test(await pg.textContent('#log')) && !/다른 선생님 안내/.test(await pg.textContent('#log')) && !/지난 안내/.test(await pg.textContent('#log')), '내가 보낸 것만 — 다른 선생님·보낸 사람 없는 기록은 빠짐');
    await pg.click('#logDays button[data-d="0"]'); await pg.waitForFunction(() => /전체 기간/.test(document.getElementById('logSum').textContent));
    ok(LOG_FROM[LOG_FROM.length - 1] === KD(-3650), '전체 — 오래전부터 받음');
    ok(await pg.evaluate(() => JSON.parse(localStorage.getItem('al_logv')).days) === 0, '고른 기간은 이 기기에 기억');
    LOG.splice(LOG.indexOf(extra[0]), 2);
    await pg.uncheck('#logMine'); await pg.click('#logDays button[data-d="7"]'); await pg.waitForFunction(() => /최근 7일 · /.test(document.getElementById('logSum').textContent));
  }
  await pg.click('#tabs [data-tab="send"]');
  ok(await pg.isVisible('#tab-send') && location_(await pg.url()) === '', '[알림톡 보내기]로 돌아오면 해시 없음');
  ok(await pg.isVisible('#prevFold .prev') && !(await pg.isVisible('#prevFold summary')), '넓은 화면 — 미리보기는 오른쪽에 늘 펼침(요약 줄 없음)');

  console.log('② 반으로 고르기');
  ok(await pg.isDisabled('#goBtn'), '아무것도 안 고르면 보내기 잠김');
  await pg.selectOption('#clsSel', '정규|r001');
  await pg.fill('#title', '10월 일정 안내');
  let sum = await pg.textContent('#sum');
  ok(/학생 2명/.test(sum) && /4건/.test(sum), '반 명단 → 연락처 있는 2명 · 받는 분 합 4건 (' + sum.slice(0, 50) + ')');
  ok(/연락처가 없는 학생 1명: 번호없음/.test(sum), '번호 없는 학생 안내');
  ok(/접근코드\)가 없는 학생 1명: 코드없음/.test(sum), '접근코드 없는 학생 안내');
  ok(/재원 명단에 없는 이름 1명: 새친구/.test(sum) && /동명이인이라 못 가린 이름 1명: 한동명/.test(sum), '미등록·동명이인 안내');
  const prev = await pg.textContent('#prev');
  ok(/김철수 학생에게 수업 일정 안내가 도착했어요/.test(prev) && /▶ 10월 일정 안내/.test(prev) && /학생 페이지 링크/.test(prev), '미리보기 = 학생명·제목·버튼');
  ok(/받는 분 3명 × 학생 2명 → 4건/.test(await pg.textContent('#goNote')), '버튼 아래 받는 분 × 학생 → 건수 (' + (await pg.textContent('#goNote')) + ')');
  ok(/학생 2명/.test(await pg.textContent('#pickCount')) && /고1 가 담김/.test(await pg.$eval('#clsSel option', o => o.textContent)), '고르기 상자 아래 학생 수 · 드롭다운 자리글에 담은 반');
  await pg.click('#whos label:has(.who[value="학부모2"])');
  ok(/3건/.test(await pg.textContent('#sum')) && !(await pg.isChecked('.who[value="학부모2"]')) && !(await pg.$eval('#whos label:has(.who[value="학부모2"])', l => l.classList.contains('on'))), '학부모2 알약을 누르면 빠져 3건');
  await pg.click('#whos label:has(.who[value="학부모2"])');
  await pg.fill('#title', '');
  ok(await pg.isDisabled('#goBtn') && /제목을 넣어/.test(await pg.textContent('#goNote')), '제목이 없으면 잠김');
  await pg.fill('#title', '10월 일정 안내');
  ok(!(await pg.isDisabled('#goBtn')), '제목·대상이 있으면 열림');

  console.log('③ 보내기');
  await pg.click('#goBtn');
  await pg.waitForFunction(() => /보냈습니다/.test(document.getElementById('result').textContent));
  ok(/학생 2명에게 4건/.test(confirmMsg) && /10월 일정 안내/.test(confirmMsg), '확인 창에 인원·건수·제목');
  ok(sends.length === 1 && sends[0].kind === 'notice_sched', 'alimSend 1번 · 고른 종류');
  const its = sends[0].items;
  ok(its.map(x => x.student + ':' + x.who + ':' + x.to).join(',') === '김철수:학생:01011110001,김철수:학부모1:01022220001,박민수:학부모1:01022220002,박민수:학부모2:01033330002',
     '받는 분마다 한 건 · 번호 숫자만 — ' + its.map(x => x.student + ':' + x.who).join(','));
  ok(/^N:\d{4}-\d{2}-\d{2}\|10월 일정 안내$/.test(its[0].date) && its[0].cls === '공지', '중복 키 = N:오늘|제목 (공지 화면과 같음)');
  ok(its[0].vars['학생명'] === '김철수' && its[0].vars['제목'] === '10월 일정 안내' && its[0].vars['접근코드'] === 'tok-kim', '변수 학생명·제목·접근코드');
  ok(sends[0].pw === 'sh', '백엔드 교사용 값 동봉');
  ok(sends[0].by === '테스트', '보낸 사람(로그인한 선생님) 동봉 — ' + sends[0].by);
  await pg.waitForFunction(() => /테스트 선생님/.test(document.getElementById('log').textContent)).catch(() => {});
  ok(/테스트 선생님/.test(await pg.textContent('#log')), '보낸 기록 줄에 보낸 사람 이름');
  await pg.waitForFunction(() => /10월 일정 안내/.test(document.getElementById('log').textContent));
  ok(true, '보낸 뒤 최근 기록 새로고침');
  { // 보낸 내용 (2026-11-11) — 기록에 남은 실제 글
    const m = await pg.$$eval('.log-row', rows => { const r = rows.find(x => /10월 일정 안내/.test(x.textContent)); const d = r && r.querySelector('details.msg'); return d ? { box: d.querySelector('.msgbox').textContent, note: d.querySelector('.msgnote').textContent } : null; });
    ok(m && /^실제로 보낸 글 · /.test(m.box) && /께 보낸 글입니다/.test(m.note) && !/템플릿으로/.test(m.note), '새 기록의 보낸 내용 = 기록에 남은 실제 글 — ' + (m && m.box) + ' / ' + (m && m.note));
  }

  console.log('④ 학년 · 50건 나누기 · 실패/중복 안내');
  sends.length = 0;
  await pg.click('#modeSeg [data-m="grade"]');
  await pg.click('#gradePills [data-g="고2"]');
  await pg.fill('#title', '고2 안내');
  ok(/학생 60명/.test(await pg.textContent('#sum')) && /50건씩/.test(await pg.textContent('#sum')), '고2 60명 · 50건씩 나눔 안내');
  await pg.click('#goBtn');
  for (let i = 0; i < 50 && !(sends.length === 2 && /고2|건너뛰/.test(await pg.textContent('#result'))); i++) await sleep(100);
  await sleep(200);
  ok(sends.length === 2 && sends[0].items.length === 50 && sends[1].items.length === 10, 'alimSend 2번(50·10건)');
  ok(/이미 받은 1건은 건너뛰었어요/.test(await pg.textContent('#result')), '중복 건 안내');

  console.log('④-2 답이 이상해도 멈추지 않음(2026-10-22) · 연결 끊김도 다시 보냄');
  sends.length = 0; GLITCH.n = 1; GLITCH.down = 1;
  await pg.fill('#title', '고2 안내 둘');
  await pg.click('#goBtn');
  for (let i = 0; i < 80 && !/건을 보냈습니다/.test(await pg.textContent('#result')); i++) await sleep(100);
  await sleep(200);
  const r42 = await pg.textContent('#result');
  ok(sends.length === 3 && sends[1].items.length === 50 && sends[2].items.length === 10, '첫 묶음을 다시 보낸 뒤 둘째 묶음까지 — alimSend ' + sends.length + '번');
  const L42 = LOG.filter(x => x.date && /고2 안내 둘/.test(x.date)), K42 = new Set(L42.map(x => x.student + '|' + x.who));
  ok(/알림톡 \d+건을 보냈습니다/.test(r42) && !/못했습니다/.test(r42) && +r42.match(/알림톡 (\d+)건/)[1] >= L42.length, '앞 시도에서 나간 건도 보냄으로 셈 · 멈춤 없음 — ' + r42 + ' / 기록 ' + L42.length);
  ok(L42.length > 50 && K42.size === L42.length, '같은 분에게 두 번 가지 않음 (' + L42.length + '건)');
  sends.length = 0; GLITCH.n = 3;
  await pg.fill('#title', '고2 안내 셋');
  await pg.click('#goBtn');
  for (let i = 0; i < 80 && !/습니다/.test(await pg.textContent('#result')); i++) await sleep(100);
  await sleep(200);
  const r43 = await pg.textContent('#result');
  ok(sends.length === 4 && /알림톡 10건을 보냈습니다/.test(r43) && /50건 \(id 파라미터/.test(r43) && /한 번 더 누르면/.test(r43), '세 번 다 실패한 묶음만 적고 다음 묶음은 보냄 — ' + r43);

  console.log('⑤ 개인 · 동명이인 구분');
  sends.length = 0;
  await pg.click('#modeSeg [data-m="stu"]');
  await pg.fill('#stuQ', '한동명');
  await pg.press('#stuQ', 'Enter');
  ok((await pg.$$('#chips .fchip')).length === 0, '이름만으로는 동명이인이 담기지 않음');
  await pg.fill('#stuQ', '한동명 · 능곡고 고1');
  await pg.press('#stuQ', 'Enter');
  await pg.fill('#title', '개별 안내');
  ok(/학생 1명/.test(await pg.textContent('#sum')), '학교까지 고르면 담김');
  await pg.click('#goBtn');
  await pg.waitForFunction(() => /실패/.test(document.getElementById('result').textContent));
  ok(sends[0].items.length === 1 && sends[0].items[0].to === '01011110004', '능곡고 한동명 번호로');
  ok(/한동명 학생 \(수신 불가\)/.test(await pg.textContent('#result')), '실패 사유 안내');
  ok(!/퇴원생/.test(await pg.$eval('#stuList', e => e.innerHTML)), '퇴원생은 목록에 없음');

  console.log('⑦ 모의고사 — 신청일 칸 (2026-09-29)');
  sends.length = 0;
  await pg.setViewportSize({ width: 1100, height: 900 });
  CFG.templates.notice_mock = Object.assign(tpl('주말 실전 모의고사 신청 안내', true), { vars: ['학생명', '제목', '장소', '신청일', '정원', '접근코드'],
    text: '[이수경국어학원] 주말 실전 모의고사 신청 안내\n#{학생명} 학생에게 주말 실전 모의고사 신청 안내가 도착했어요.\n\n▶ #{제목}\n\n1. #{장소}에서 실시합니다.\n3. #{신청일} 중 택1하여 신청합니다.\n4. 각 요일 #{정원}명 선착순으로 마감합니다.' });
  await pg.reload();
  await pg.waitForFunction(() => document.querySelectorAll('#clsSel option[value*="|"]').length > 0 && /보낼 수 있는/.test(document.getElementById('cfgState').textContent));
  ok((await pg.$$('.xvar')).length === 0, '추가 변수 없는 종류는 칸 없음');
  await pg.selectOption('#kindSel', 'notice_mock');
  ok((await pg.$$eval('.xvar', els => els.map(e => e.dataset.var + '=' + e.value))).join() === '장소=대감빌딩 5층 이수경 국어 본원,신청일=,정원=35', '모의고사를 고르면 장소(기본값)·신청일 칸');
  await pg.selectOption('#clsSel', '정규|r001');
  await pg.fill('#title', '2027학년도 수능대비 실전 모의고사');
  ok(await pg.isDisabled('#goBtn') && /신청일을\(를\) 넣어/.test(await pg.textContent('#goNote')), '신청일이 비면 잠김');
  await pg.fill('.xvar[data-var="장소"]', '화정센터');
  await pg.fill('.xvar[data-var="신청일"]', '3/14(토), 3/15(일)');
  await pg.fill('.xvar[data-var="정원"]', '30');
  ok(!(await pg.isDisabled('#goBtn')) && /3\/14\(토\), 3\/15\(일\) 중 택1/.test(await pg.textContent('#prev')) && /1\. 화정센터에서 실시합니다/.test(await pg.textContent('#prev')) && /각 요일 30명 선착순/.test(await pg.textContent('#prev')), '채우면 미리보기에 들어가고 열림');
  await pg.click('#goBtn');
  await pg.waitForFunction(() => /보냈습니다/.test(document.getElementById('result').textContent));
  ok(sends.length === 1 && sends[0].kind === 'notice_mock' && sends[0].items.every(x => x.vars['신청일'] === '3/14(토), 3/15(일)' && x.vars['장소'] === '화정센터' && x.vars['정원'] === '30' && x.vars['제목'] === '2027학년도 수능대비 실전 모의고사'), '보낸 변수에 신청일');

  console.log('⑧ 알림톡 설정 탭 — 슈국 스케쥴 [알림톡] 창을 옮겨 옴 (2026-10-01) · 카드 두 장 (2026-10-03)');
  await pg.click('#tabs [data-tab="settings"]');
  ok(await pg.isVisible('#tab-settings') && !(await pg.isVisible('#tab-send')), '[알림톡 설정] 탭');
  const bd = await pg.$$eval('#cfgBadges .bdg', els => els.map(e => e.textContent + (e.classList.contains('no') ? '!' : '')));
  ok(bd.join('|') === '없음!|없음!' && /솔라피 API 키 · Secret/.test(await pg.textContent('#cfgBadges')) && /문자 대체 발신번호/.test(await pg.textContent('#cfgBadges')), '솔라피 연결 카드 — API 키·발신번호 저장 상태 (' + bd.join('|') + ')');
  const tp = await pg.$$eval('#tplPills .bdg', els => els.map(e => e.textContent + (e.classList.contains('wait') ? '!' : '')));
  ok(tp.join('|') === '결석 안내 승인됨|결석 예고 안내 승인됨|미등원 안내 승인됨|지각 등원 안내 준비 전!|수업 일정 안내 승인됨|주말 실전 모의고사 신청 안내 승인됨' && /승인 5 \/ 6/.test(await pg.textContent('#tplCount')) && (await pg.textContent('#pfBadge')) === '없음', '카카오 채널·템플릿 카드 — 채널 없음 · 템플릿 승인 5/6 (' + tp.join('|') + ')');
  ok(!(await pg.isVisible('#tplTexts')), '템플릿 문구는 접혀 있음');
  await pg.click('#tplFold summary');
  ok(/학생 페이지 링크/.test(await pg.textContent('#tplTexts')) && (await pg.$$('#tplTexts .tpl-h')).length === 6, '펼치면 출석·공지 종류 문구와 버튼');
  await pg.click('#cfgFold summary');
  await pg.click('#cfgFold .go-row .btn.lav');
  ok(/채운 칸이 없습니다/.test(await pg.textContent('#cfErr')) && !posts.length, '빈 칸이면 저장 안 함');
  await pg.fill('#cfKey', 'NCSKEY'); await pg.fill('#cfFrom', '010-7151-4497');
  await pg.click('#cfgFold .go-row .btn.lav');
  await pg.waitForFunction(() => /저장했습니다/.test(document.getElementById('cfMsg').textContent));
  ok(posts[0].action === 'alimConfigSet' && posts[0].apiKey === 'NCSKEY' && posts[0].from === '010-7151-4497' && posts[0].pw === 'sh' && !('apiSecret' in posts[0]), '채운 칸만 저장 — ' + JSON.stringify(posts[0]));
  ok(await pg.inputValue('#cfKey') === '', '저장 뒤 칸 비움');
  ok(await pg.inputValue('#kindSel') === 'notice_mock', '설정을 다시 읽어도 고른 종류 유지');
  await pg.click('#discBtn');
  await pg.waitForFunction(() => /템플릿 ID 저장/.test(document.getElementById('disc').textContent));
  ok(posts[1].action === 'alimDiscover' && /KA01PFtest/.test(await pg.textContent('#disc')) && /심사 중/.test(await pg.textContent('#disc')), '솔라피에서 가져오기 결과');
  await pg.click('#manFold summary');
  await pg.fill('.tplId[data-kind="notice_mock"]', 'KA01TPx');
  await pg.click('#manFold .btn.lav');
  for (let i = 0; i < 30 && posts.length < 3; i++) await sleep(100);
  ok(posts[2] && posts[2].tpl && posts[2].tpl.notice_mock === 'KA01TPx', '직접 입력 템플릿 ID — 종류 키로');

  console.log('⑨ #settings 해시로 열면 설정 탭 (슈국 스케쥴 [알림톡] 버튼)');
  await pg.goto(`http://localhost:${PORT}/alimtalk.html#settings`);
  await pg.waitForFunction(() => /보낼 수 있는/.test(document.getElementById('cfgState').textContent));
  ok(await pg.isVisible('#tab-settings') && !(await pg.isVisible('#tab-send')) && await pg.$eval('#tabs [data-tab="settings"]', b => b.classList.contains('on')), '#settings → 설정 탭이 열림');

  console.log('⑥ 휴대폰 폭');
  await pg.setViewportSize({ width: 390, height: 800 });
  await pg.goto(`http://localhost:${PORT}/alimtalk.html`);
  await pg.waitForFunction(() => document.querySelectorAll('#clsSel option[value*="|"]').length > 0 && /보낼 수 있는/.test(document.getElementById('cfgState').textContent));
  ok(await pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), '가로 스크롤 없음 (보내기)');
  ok((await pg.$$eval('#tabs .tab', els => els.map(e => e.innerText.trim()))).join('|') === '보내기|발송 내역|설정', '휴대폰 탭 글자 줄임 — ' + (await pg.$$eval('#tabs .tab', els => els.map(e => e.innerText.trim()))).join('|'));
  ok(await pg.isVisible('#prevFold summary') && !(await pg.isVisible('#prevFold .prev')), '휴대폰 — 미리보기는 접혀 있고 요약 줄만');
  await pg.click('#prevFold summary');
  ok(await pg.isVisible('#prevFold .prev') && /수업 일정 안내/.test(await pg.textContent('#prevFold summary')), '요약 줄을 누르면 펼쳐짐 · 요약에 첫 줄');
  await pg.click('#tabs [data-tab="log"]');
  await pg.waitForSelector('.log-row');
  ok(!(await pg.isVisible('.logtbl thead')) && await pg.evaluate(() => getComputedStyle(document.querySelector('.log-row td')).display === 'block'), '휴대폰 — 표가 줄마다 카드로 쌓임');
  ok(await pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), '가로 스크롤 없음 (발송 내역)');
  await pg.click('#tabs [data-tab="settings"]');
  ok(await pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), '가로 스크롤 없음 (설정)');
  await pg.click('#tabs [data-tab="send"]');
  await pg.setViewportSize({ width: 1100, height: 900 });
  await pg.waitForFunction(() => document.getElementById('prevFold').open === true);
  await pg.setViewportSize({ width: 390, height: 800 });
  await pg.waitForFunction(() => document.getElementById('prevFold').open === false);
  ok(true, '넓게 → 다시 좁게 돌리면 미리보기가 다시 접힘 (Codex P2)');
  const heavy = await pg.evaluate(() => Array.from(document.querySelectorAll('.tab.on,.pill.on,.pills .btn.on,#whos label.on,details.fold > summary,#pickCount,.sum b'))
    .filter(el => { const cs = getComputedStyle(el); return +cs.fontWeight >= 600 && !/Gowun Batang/.test(cs.fontFamily); }).map(el => el.className || el.tagName));
  ok(heavy.length === 0, '고운돋움에 700 굵기 없음 (굵은 곳은 고운 바탕) — ' + (heavy.join(',') || '없음'));

  console.log('⑪ 예약 보내기 (2026-10-18)');
  await pg.setViewportSize({ width: 1100, height: 900 });
  await pg.goto(`http://localhost:${PORT}/alimtalk.html`);
  await pg.waitForFunction(() => document.querySelectorAll('#clsSel option[value*="|"]').length > 0 && /보낼 수 있는/.test(document.getElementById('cfgState').textContent));
  sends.length = 0;
  await pg.selectOption('#clsSel', '정규|r001');
  await pg.fill('#title', '11월 일정 안내');
  ok(!(await pg.isVisible('#schDay')) && /알림톡 보내기/.test(await pg.textContent('#goBtn')), '기본은 바로 보내기 — 날짜 칸 숨김');
  await pg.click('#whenSch');
  ok(await pg.isVisible('#schDay') && await pg.isVisible('#schTime') && await pg.isVisible('#whenNote'), '[예약 보내기] → 날짜·시각 칸과 안내');
  const days = await pg.$$eval('#schDay option', els => els.map(o => o.value));
  ok(days.length >= 29 && days.length <= 30 && days[0] >= KD(0) && days[days.length - 1] <= KD(29), '날짜 = 오늘부터 30일 안 (' + days[0] + ' ~ ' + days[days.length - 1] + ')');
  await pg.selectOption('#schDay', KD(2));
  const times = await pg.$$eval('#schTime option', els => els.map(o => o.value));
  ok(times[0] === '07:00' && times[times.length - 1] === '22:00' && times.length === 31 && times.every(t => /:(00|30)$/.test(t)), '시각 = 07:00~22:00 30분 단위 31칸');
  await pg.selectOption('#schTime', '18:30');
  ok(/예약하기 · .+ 오후 6:30/.test(await pg.textContent('#goBtn')), '버튼에 예약 시각 — ' + (await pg.textContent('#goBtn')));
  if (days[0] === KD(0)){
    const t0 = await pg.evaluate(() => { const s = document.getElementById('schDay'); s.value = s.options[0].value; s.dispatchEvent(new Event('change')); return Array.from(document.getElementById('schTime').options).map(o => o.value); });
    const nowMin = (() => { const d = new Date(Date.now() + 9 * 3600e3); return d.getUTCHours() * 60 + d.getUTCMinutes(); })();
    ok(t0.every(t => +t.slice(0, 2) * 60 + +t.slice(3) >= nowMin + 10), '오늘은 지금부터 10분 뒤 칸부터');
    await pg.selectOption('#schDay', KD(2)); await pg.selectOption('#schTime', '18:30');
  } else ok(true, '오늘은 남은 칸이 없어 내일부터');
  await pg.click('#goBtn');
  await pg.waitForFunction(() => /예약했습니다/.test(document.getElementById('result').textContent));
  ok(/예약할까요/.test(confirmMsg) && /오후 6:30/.test(confirmMsg), '확인 창에 예약 시각 — ' + confirmMsg.split('\n')[0]);
  ok(sends.length === 1 && sends[0].schedule === KD(2) + ' 18:30', 'alimSend 에 schedule — ' + (sends[0] && sends[0].schedule));
  ok(sends[0].items[0].date === 'N:' + KD(2) + '|11월 일정 안내', '중복 키 = N:보낼 날짜|제목');
  ok(/오후 6:30에 보낼 알림톡 4건을 예약했습니다/.test(await pg.textContent('#result')), '결과 문구');
  await pg.click('#tabs [data-tab="log"]');
  await pg.waitForFunction(() => /예약 ·/.test(document.getElementById('log').textContent));
  const row = await pg.$eval('.log-row:has(.spill.sch)', r => r.textContent);
  ok(/11월 일정 안내/.test(row) && /예약 · .+ 오후 6:30/.test(row) && /4건/.test(row), '발송 내역에 예약 알약·시각·건수');
  await pg.click('.log-row .cxbtn');
  await pg.waitForFunction(() => /예약 취소 4/.test(document.getElementById('log').textContent));
  ok(cancels.length === 1 && cancels[0].groupId === 'GS9' && cancels[0].by === '테스트' && cancels[0].pw === 'sh', 'alimCancel — 묶음 번호·보낸 사람');
  ok(/예약을 취소할까요/.test(confirmMsg), '취소 확인 창');
  ok(!(await pg.$('.log-row .cxbtn')), '취소한 뒤엔 [예약 취소] 버튼 없음');
  await pg.click('#tabs [data-tab="send"]');
  await pg.click('#whenNow');
  ok(!(await pg.isVisible('#schDay')) && /알림톡 보내기/.test(await pg.textContent('#goBtn')), '[바로 보내기]로 돌리면 날짜 칸 숨김');

  console.log('⑫ 같은 번호는 한 통만 (2026-10-22 — 형제가 학부모님 번호를 같이 씀)');
  STUDENTS.push({ id: 99, name: '김영희', school: '화정고', grade: '2026 고등 1학년', code: 'tok-kim2', enrolled: '재원', phone_student: '', phone_parent1: '01022220001', phone_parent2: '' });
  await pg.goto(`http://localhost:${PORT}/alimtalk.html`);
  await pg.waitForFunction(() => document.querySelectorAll('#clsSel option').length > 1);
  await pg.click('#modeSeg [data-m="stu"]');
  for (const q of ['김철수', '김영희']){ await pg.fill('#stuQ', q); await pg.press('#stuQ', 'Enter'); }
  await pg.fill('#title', '형제 안내');
  const s12 = await pg.textContent('#sum');
  ok(/학생 2명/.test(s12) && /2건/.test(s12) && /같은 번호라 한 통만 보냅니다 1건 — 김영희 학부모님1\(김철수 학부모님1 쪽으로 한 통\)/.test(s12), '같은 학부모님 번호는 한 통 — ' + s12.slice(0, 120));
  ok(/같은 번호 1건은 한 통으로/.test(await pg.textContent('#goNote')), '버튼 아래 안내');
  sends.length = 0;
  await pg.click('#goBtn');
  await pg.waitForFunction(() => /보냈습니다/.test(document.getElementById('result').textContent));
  const tos = sends[0].items.map(i => i.to);
  ok(sends.length === 1 && tos.length === 2 && new Set(tos).size === 2 && sends[0].items.some(i => i.student === '김철수' && i.who === '학부모1'), '보낸 묶음에 같은 번호 없음 — ' + JSON.stringify(sends[0].items.map(i => i.student + i.who)));

  console.log('⑬ 출석 알림 — 결석·결석 예고·미등원을 여기서 (2026-10-30 원장님 "모든 알림톡을 여기서")');
  await pg.goto(`http://localhost:${PORT}/alimtalk.html`);
  await pg.waitForFunction(() => document.querySelectorAll('#clsSel option[value*="|"]').length > 0 && /보낼 수 있는/.test(document.getElementById('cfgState').textContent));
  await pg.selectOption('#kindSel', 'absent');
  ok(await pg.isVisible('#attBox') && !(await pg.isVisible('#noticeBox')) && !(await pg.isVisible('#modeSeg')) && !(await pg.isVisible('#pickMain')) && !(await pg.isVisible('#when')),
     '결석 안내 — 수업 상자가 열리고 제목·받을 학생 고르기·예약 줄은 숨김');
  ok(await pg.inputValue('#attDate') === KD(0) && (await pg.getAttribute('#attDate', 'max')) === KD(0) && !(await pg.getAttribute('#attDate', 'min')), '날짜 기본 오늘 · 오늘까지(지난 날짜도 됨)');
  ok(await pg.isDisabled('#goBtn') && /수업\(반\)을 골라/.test(await pg.textContent('#sum')), '반을 안 고르면 잠김');
  await pg.fill('#attDate', LAST_FRI); await pg.dispatchEvent('#attDate', 'change');
  const co = await pg.$$eval('#atClsSel option', els => els.map(o => o.value + ':' + o.textContent));
  ok(co.some(x => /^정규\|r001:금 5:30 · 고1 가 · 이수경T \(6명\)/.test(x)) && !co.some(x => /r002|r003|w2609/.test(x)) || dowOf(KD(0)) === '금', '그 요일(금)의 반만 — ' + co.join(' / '));
  await pg.selectOption('#atClsSel', '정규|r001');
  const sb = await pg.$$eval('#atStus button', els => els.map(b => b.textContent + (b.disabled ? '!' : '') + (b.dataset.all ? '*' : '')));
  ok(sb.join('|') === '모두 담기*|모두 빼기*|김철수|박민수|한동명!|새친구!|코드없음|번호없음', '반 명단 → 학생 알약(동명이인·미등록은 눌리지 않음) — ' + sb.join('|'));
  ok(/보낼 학생을 눌러/.test(await pg.textContent('#sum')), '학생을 안 담으면 안내');
  await pg.click('#atStus [data-s="1"]'); await pg.click('#atStus [data-s="2"]'); await pg.click('#atStus [data-s="5"]');
  sum = await pg.textContent('#sum');
  ok(/학생 3명/.test(sum) && /5건/.test(sum) && !/접근코드/.test(sum), '담은 3명 · 접근코드 없는 학생도 보냄 · 5건 — ' + sum.slice(0, 60));
  ok(/학생 3명/.test(await pg.textContent('#atCount')), '상자 아래 학생 수');
  const pv13 = await pg.textContent('#prev');
  ok(pv13.indexOf('김철수 학생이 ' + mdOf(LAST_FRI) + '(금) 5:30 고1 가 수업에 결석했습니다.') >= 0, '미리보기 = 수업일(M/D(요일) 시작)·반이름 — ' + pv13.split('\n')[1]);
  ok(!(await pg.isDisabled('#goBtn')) && /받는 분 3명 × 학생 3명 → 5건/.test(await pg.textContent('#goNote')), '보내기 열림');
  if (process.env.SHOT) await pg.screenshot({ path: path.join(process.env.SHOT, 'alim-absent.png'), fullPage: true });
  await pg.click('#atStus [data-all="1"]');
  ok(/학생 4명/.test(await pg.textContent('#atCount')) && (await pg.$$('#atStus .btn.on')).length === 4, '[모두 담기] — 가릴 수 있는 4명');
  await pg.click('#atStus [data-all="0"]');
  ok(await pg.isDisabled('#goBtn') && !(await pg.textContent('#atCount')), '[모두 빼기] — 잠김');
  await pg.click('#atStus [data-s="1"]'); await pg.click('#atStus [data-s="2"]');
  sends.length = 0;
  await pg.click('#goBtn');
  await pg.waitForFunction(() => /보냈습니다/.test(document.getElementById('result').textContent));
  ok(/“결석 안내” 알림톡을 학생 2명에게 4건/.test(confirmMsg) && confirmMsg.indexOf(mdOf(LAST_FRI) + '(금) 5:30 고1 가') > 0 && /김철수, 박민수/.test(confirmMsg), '확인 창 — 종류·수업·학생 이름 (' + confirmMsg.replace(/\n/g, ' / ') + ')');
  ok(sends.length === 1 && sends[0].kind === 'absent' && !sends[0].schedule, 'alimSend kind=absent · 예약 없음');
  const it13 = sends[0].items;
  ok(it13.length === 4 && it13.every(x => x.date === LAST_FRI && x.cls === '고1 가'), '중복 키 = 수업일 yyyy-MM-dd · 반이름(슈국 스케쥴 출석 창과 같음)');
  ok(it13[0].vars['학생명'] === '김철수' && it13[0].vars['수업일'] === mdOf(LAST_FRI) + '(금) 5:30' && it13[0].vars['반이름'] === '고1 가' && !('제목' in it13[0].vars) && !('접근코드' in it13[0].vars), '변수 학생명·수업일·반이름만');
  await pg.click('#tabs [data-tab="log"]');
  await pg.waitForFunction(() => /결석 안내/.test(document.getElementById('log').textContent));
  const lr = await pg.$eval('.log-row', r => r.textContent);
  ok(/결석 안내/.test(lr) && lr.indexOf(mdOf(LAST_FRI) + ' (금) · 고1 가') > 0 && /4건/.test(lr), '발송 내역 줄 — 종류·수업일·반 (' + lr.slice(0, 60) + ')');
  await pg.click('#tabs [data-tab="send"]');

  console.log('⑬-2 결석 예고 — 오늘부터(당일 가능) · 알린 분·사유·보충 안내 · 예약 가능');
  await pg.selectOption('#kindSel', 'preabsent');
  ok(await pg.inputValue('#attDate') === KD(1) && (await pg.getAttribute('#attDate', 'min')) === KD(0) && await pg.isVisible('#when'), '날짜 기본 내일 · 오늘부터 · 예약 줄 보임');
  ok((await pg.$$('#atStus button')).length === 0 && (await pg.$$eval('#atClsSel option', els => els.map(o => o.value))).includes('정규|r003'), '수업을 바꾸면 담은 학생은 비우고 내일 요일 반 목록');
  await pg.selectOption('#atClsSel', '정규|r003');
  await pg.click('#atStus [data-s="8"]');
  ok(/누가 알렸는지·결석 사유을\(를\) 골라 주세요/.test(await pg.textContent('#goNote')) && await pg.isDisabled('#goBtn'), '알린 분·사유 없으면 잠김(보충 안내는 첫째가 기본) — ' + (await pg.textContent('#goNote')));
  ok((await pg.$$eval('[data-opt="mk"] .btn', els => els.map(b => b.textContent + (b.classList.contains('on') ? '*' : '')))).join('|') === '보충 일정은 별도 안내드립니다.*|당일 결석이므로 보충을 진행하지 않습니다.', '보충 안내 알약 — 첫째 기본');
  ok((await pg.$$('[data-opt="from"] .btn.on')).length === 0, '알린 분은 기본값 없음');
  await pg.click('[data-opt="from"] .btn:has-text("학부모님께")');
  await pg.fill('#atReason', '병원 진료');
  await pg.click('[data-opt="mk"] .btn:has-text("당일 결석")');
  const pv13b = await pg.textContent('#prev');
  ok(/이중등 학생이 .*\(.\) 5:00 정리정독 중2 수업에 결석한다는 연락을 학부모님께 받았습니다\./.test(pv13b) && /사유: 병원 진료/.test(pv13b) && /당일 결석이므로 보충을 진행하지 않습니다\./.test(pv13b), '미리보기 — 알린 분·사유·보충 안내');
  ok(!(await pg.isDisabled('#goBtn')) && /받는 분 3명 × 학생 1명 → 2건/.test(await pg.textContent('#goNote')), '다 채우면 열림');
  if (process.env.SHOT) await pg.screenshot({ path: path.join(process.env.SHOT, 'alim-preabsent.png'), fullPage: true });
  sends.length = 0;
  await pg.click('#goBtn');
  await pg.waitForFunction(() => /보냈습니다/.test(document.getElementById('result').textContent));
  const v13b = sends[0].items[0].vars;
  ok(sends[0].kind === 'preabsent' && sends[0].items[0].date === KD(1) && v13b['알린분'] === '학부모님께' && v13b['사유'] === '병원 진료' && v13b['보충안내'] === '당일 결석이므로 보충을 진행하지 않습니다.' && v13b['반이름'] === '정리정독 중2', 'alimSend preabsent — 변수 전부 · 수업일 내일');

  console.log('⑬-3 미등원 — 오늘만 · 학원 번호는 그 수업 센터');
  await pg.selectOption('#kindSel', 'noshow');
  ok(await pg.inputValue('#attDate') === KD(0) && (await pg.getAttribute('#attDate', 'min')) === KD(0) && (await pg.getAttribute('#attDate', 'max')) === KD(0) && !(await pg.isVisible('#when')), '날짜 오늘로 고정 · 예약 없음');
  await pg.selectOption('#atClsSel', '정규|r002');
  ok((await pg.$eval('[data-opt="center"] .btn.on', b => b.textContent)) === '화정센터 031-979-4497', '반을 고르면 학원 번호 = 그 수업 센터(화정센터)');
  await pg.click('#atStus [data-s="100"]');
  ok(/학원\(031-979-4497\)으로 연락/.test(await pg.textContent('#prev')) && /고이0 학생이 .* 7:30 고2 나 수업 시간에 아직 등원하지/.test(await pg.textContent('#prev')), '미리보기 — 센터 번호');
  await pg.click('[data-opt="center"] .btn:has-text("본원")');
  ok(/학원\(031-973-4497\)/.test(await pg.textContent('#prev')), '센터를 바꾸면 번호도');
  if (process.env.SHOT) await pg.screenshot({ path: path.join(process.env.SHOT, 'alim-noshow.png'), fullPage: true });
  sends.length = 0;
  await pg.click('#goBtn');
  await pg.waitForFunction(() => /보냈습니다/.test(document.getElementById('result').textContent));
  ok(sends[0].kind === 'noshow' && sends[0].items[0].vars['학원번호'] === '031-973-4497' && sends[0].items[0].date === KD(0) && sends[0].items[0].cls === '고2 나', 'alimSend noshow — 학원번호·오늘·반이름');
  ok(await pg.$eval('#kindSel option[value="arrived"]', o => o.disabled), '준비 전 종류(지각 등원)는 잠김');
  await pg.selectOption('#kindSel', 'notice_sched');
  ok(await pg.isVisible('#noticeBox') && await pg.isVisible('#modeSeg') && !(await pg.isVisible('#attBox')) && await pg.isVisible('#when'), '공지 종류로 돌아오면 제목·받을 학생·예약 줄이 다시');

  console.log('⑭ 시간표 조사에서 넘어오기 — 미제출 학생·종류·제목·마감일');
  CFG.templates.notice_avail = Object.assign(tpl('재원생 스케쥴 조사 안내', true), { vars: ['학생명', '제목', '마감일', '접근코드'] });
  CFG.templates.notice_avail_new = Object.assign(tpl('신입생 스케쥴 조사 안내', false), { vars: ['학생명', '제목', '마감일', '접근코드'] });
  const twoStu = STUDENTS.filter(x => x.code && !/퇴원/.test(x.enrolled || '')).slice(0, 3);
  AV_S = [{ id: 5, title: '화정고1 겨울 시간표 조사', due: '2026-11-12' }];
  AV_T = twoStu.map(x => ({ survey_id: 5, code: x.code })).concat([{ survey_id: 5, code: 'gone-code' }]);
  AV_R = [{ survey_id: 5, code: twoStu[0].code }];
  const pg2 = await ctx.newPage();
  pg2.on('pageerror', e => { bad++; console.error('  ✗ pageerror', e.message); });
  await pg2.goto(`http://localhost:${PORT}/alimtalk.html?avail=5&kind=notice_avail`);
  await pg2.waitForFunction(() => /시간표 조사/.test(document.getElementById('cfgState').textContent));
  ok(await pg2.inputValue('#kindSel') === 'notice_avail', '종류 = 재원생 스케쥴 조사 안내');
  ok(await pg2.inputValue('#title') === '화정고1 겨울 시간표 조사' && await pg2.inputValue('.xvar[data-var="마감일"]') === '11/12(목)', '제목·마감일 채움');
  const chips = await pg2.$$eval('#chips .fchip', a => a.map(e => e.textContent));
  ok(chips.length === 2 && !chips.some(c => c.indexOf(twoStu[0].name) >= 0), '제출한 학생 빼고 2명 담음: ' + chips.join(' / '));
  ok(/아직 제출하지 않은 학생 2명/.test(await pg2.textContent('#cfgState')) && /명단에 없는 1명/.test(await pg2.textContent('#cfgState')), '안내 줄');
  ok(/▶ 화정고1 겨울 시간표 조사/.test(await pg2.textContent('#prev')), '미리보기 제목');
  await pg2.close();

  console.log('⑮ 신입생 등록 안내 — 학생 한 명·첫 수업·장소');
  CFG.templates.newstu = { label: '신입생 등록 안내', ready: true, vars: ['학생명', '첫수업', '장소', '접근코드'],
    text: '[이수경국어학원] 신입생 등록 안내\n#{학생명} 학생의 등록이 완료되었습니다.\n\n▶ 첫 수업: #{첫수업}\n▶ 수업 장소: #{장소}\n\n학생 페이지에서 공지, 수업 리포트, 테스트를 확인할 수 있습니다.',
    buttons: [{ name: '학생 페이지 링크', type: 'WL' }] };
  STUDENTS.push({ id: 900, name: '신입이A', school: '화정초', grade: '2027 중등 1학년', code: 'tok-new', enrolled: '', reg_date: KD(0), phone_student: '01055550001', phone_parent1: '01055550002', phone_parent2: '' });
  const pg3 = await ctx.newPage();
  pg3.on('pageerror', e => { bad++; console.error('  ✗ pageerror', e.message); });
  await pg3.goto(`http://localhost:${PORT}/alimtalk.html`);
  await pg3.waitForFunction(() => /보낼 수 있는/.test(document.getElementById('cfgState').textContent));
  ok((await pg3.$$eval('#kindSel optgroup', els => els.map(o => o.label))).some(l => /신입생 알림/.test(l)), '드롭다운에 신입생 알림 묶음');
  await pg3.selectOption('#kindSel', 'newstu');
  ok(await pg3.isVisible('#nsBox') && !(await pg3.isVisible('#noticeBox')) && !(await pg3.isVisible('#modeSeg')) && !(await pg3.isVisible('#when')), '신입생 상자만 보이고 제목·받을 학생·예약은 숨김');
  const first = await pg3.$eval('#nsList option', o => o.value);
  ok(/^신입이A · 화정초 중1 · \d+\/\d+ 등록$/.test(first), '목록 맨 위 = 최근 등록 학생 — ' + first);
  await pg3.fill('#nsQ', first); await pg3.dispatchEvent('#nsQ', 'input');
  ok(await pg3.isDisabled('#goBtn') && /첫 수업·수업 장소/.test(await pg3.textContent('#goNote')), '첫 수업·장소가 없으면 잠김');
  await pg3.fill('#nsFirst', '12/20(일) 1:30 정리정독 중1');
  await pg3.selectOption('#nsPlace', { index: 2 });
  await pg3.click('#whos label:has(.who[value="학부모2"])');
  const pv3 = await pg3.textContent('#prev');
  ok(/신입이 학생의 등록이 완료/.test(pv3) && /12\/20\(일\) 1:30 정리정독 중1/.test(pv3) && /정리정독 중등센터/.test(pv3), '미리보기 — 끝 알파벳 뗀 이름·첫 수업·장소');
  sends.length = 0;
  await pg3.click('#goBtn');
  await pg3.waitForFunction(() => /보냈습니다/.test(document.getElementById('result').textContent));
  const it3 = sends[0] && sends[0].items;
  ok(sends.length === 1 && sends[0].kind === 'newstu' && it3.length === 2 && it3.map(x => x.who).join(',') === '학생,학부모1', 'alimSend newstu — 학생·학부모1 두 건');
  ok(it3[0].cls === '신입' && it3[0].date === 'N:' + KD(0) + '|신입' && it3[0].vars['학생명'] === '신입이' && it3[0].vars['접근코드'] === 'tok-new' && /^정리정독 중등센터/.test(it3[0].vars['장소']), '중복 키·변수 = 슈퍼스타 관리 신입 상자와 같음');
  await pg3.close();

  await browser.close(); server.close();
  console.log(bad ? `\n${bad}건 실패 / ${n}건` : `\n✓ ${n}건 모두 통과`);
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
