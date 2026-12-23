/* 어휘 테스트 메뉴(voca.html) — 켜고 바로 참여 안내 알림톡 (2026-12-18 원장님)
 * 가짜 수파베이스·가짜 리포트 백엔드로 실제 페이지를 띄워 검사한다. 원격에는 아무것도 보내지 않는다.
 *   실행: LC_ALL=C.UTF-8 NODE_PATH=$(npm root -g) node tools/voca-alim-e2e-test.js [캡처 폴더]
 */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..'), PORT = 8951, SB = 'https://bangdbhqpphqqdwcledg.supabase.co', SHOT = process.argv[2];
let n = 0, bad = 0;
const ok = (c, m) => { n++; if (!c){ bad++; console.error('  ✗', m); } else console.log('  ✓', m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const S = (id, name, grade, o) => Object.assign({ id, name, school: '화정중', grade, code: 'c' + id, enrolled: '재원', phone_student: '0101111' + (1000 + id), phone_parent1: '0102222' + (1000 + id), phone_parent2: '' }, o || {});
const STUDENTS = [
  S(1, '중일', '2027 중등 1학년'), S(2, '중이', '2027 중등 2학년'), S(3, '중삼', '2027 중등 3학년'),
  S(4, '형', '2027 중등 2학년', { phone_parent1: '01099990000' }), S(5, '동생', '2027 중등 1학년', { phone_parent1: '01099990000' }),
  S(6, '코드없음', '2027 중등 2학년', { code: '' }), S(7, '번호없음', '2027 중등 2학년', { phone_student: '', phone_parent1: '' }),
  S(8, '퇴원생', '2027 중등 2학년', { enrolled: '퇴원' }),
  S(9, '고일', '2027 고등 1학년'), S(10, '고삼', '2027 고등 3학년'),
];
const CFG = { result: 'success', ready: true, templates: { notice_voca: { label: '어휘 테스트 참여 안내', ready: true, vars: ['학생명', '제목', '접근코드'],
  text: '[이수경국어학원] 어휘 테스트 참여 안내\n#{학생명} 학생에게 어휘 테스트 참여 안내가 도착했어요.\n\n▶ #{제목}\n\n학생 페이지의 어휘 테스트 메뉴에서 이번 주 테스트에 참여해 주세요.' } } };
const STATE = { 중등: { open: false, week: 10 }, 고등: { open: false, week: 10 } };
const sends = [], mirror = [];
(async () => {
  const server = http.createServer((req, res) => {
    const f = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()){ res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': f.endsWith('.html') ? 'text/html; charset=utf-8' : 'text/javascript' }); res.end(fs.readFileSync(f));
  }).listen(PORT);
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 760, height: 1000 } });
  await ctx.addInitScript(() => { localStorage.setItem('shueguk_teacher_session_v2', JSON.stringify({ access_token: 'tok', refresh_token: 'r', expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: '1' } })); window.__alRetryWait = 30; });
  ctx.setDefaultTimeout(8000);
  const dialogs = [];
  ctx.on('dialog', d => { dialogs.push(d.message()); d.type() === 'prompt' ? d.accept('sh') : d.accept(); });
  await ctx.route('**/*', route => {
    const req = route.request(), url = req.url();
    const json = (o, st = 200) => route.fulfill({ status: st, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: o === null ? '' : JSON.stringify(o) });
    if (req.method() === 'OPTIONS') return json(null, 204);
    if (url.includes('fonts.g') || url.includes('activity.js')) return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
    if (url.startsWith(SB)){
      const p = url.slice(SB.length);
      if (p.startsWith('/auth/v1/token')) return json({ access_token: 'tok', refresh_token: 'r', expires_in: 3600, user: { id: '1' } });
      if (p.startsWith('/rest/v1/teacher_accounts')) return json([{ user_id: '1', login_id: 't', display_name: '이수경', active: true, role: 'admin' }]);
      if (p.startsWith('/rest/v1/report_config')){ mirror.push(req.postData()); return json(null, 201); }
      if (p.startsWith('/rest/v1/students')) return json(+(new URL(url).searchParams.get('offset') || 0) ? [] : STUDENTS);
      return json([]);
    }
    if (url.includes('script.google.com')){
      if (req.method() === 'POST'){
        const b = JSON.parse(req.postData());
        if (b.action === 'alimSend'){ sends.push(b);
          const sent = b.items.map(it => ({ student: it.student, who: it.who, ok: true, dup: it.student === '중삼' && it.who === '학부모1' }));
          return json({ result: 'success', sent, okCount: sent.filter(x => !x.dup).length }); }
        return json({ result: 'error' });
      }
      const u = new URL(url), a = u.searchParams.get('action'), lv = u.searchParams.get('level');
      if (a === 'vocaStatus') return json({ result: 'success', open: false, week: 10, levels: STATE });
      if (a === 'setVoca'){ STATE[lv].open = u.searchParams.get('open') === '1'; return json({ result: 'success', open: STATE[lv].open, level: lv }); }
      if (a === 'alimConfig') return json(CFG);
      return json({ result: 'error' });
    }
    return route.continue();
  });
  const pg = await ctx.newPage();
  await pg.goto(`http://localhost:${PORT}/voca.html`);
  await pg.waitForFunction(() => document.getElementById('vocaBtn-중등').textContent === '켜기');

  console.log('① 꺼져 있으면 알림톡 버튼 없음');
  ok(!(await pg.isVisible('#alOpen-중등')), '꺼진 중등 — 알림톡 버튼 숨김');

  console.log('② 켜면 바로 알림톡 상자');
  await pg.click('#vocaBtn-중등');
  await pg.waitForSelector('#al-중등 [data-al-send]');
  ok((await pg.textContent('#al-중등')).includes('켰습니다. 학생들에게 알림톡을 보낼까요?'), '켠 뒤 안내 문구');
  ok(sends.length === 0, '켜기만으로는 보내지 않음');
  ok(await pg.inputValue('#al-중등 [data-al-t]') === '10주차 어휘 테스트', '제목 기본값 = 10주차 어휘 테스트');
  const sum = await pg.textContent('#al-중등 .sum');
  ok(sum.includes('학생 7명'), '중등 재원 7명(퇴원 제외, 고등 제외): ' + sum);
  const t = await pg.textContent('#al-중등');
  ok(t.includes('형제는 한 통만') && t.includes('코드없음') && t.includes('번호없음'), '같은 번호 한 통·접근코드 없음·연락처 없음 안내');
  ok((await pg.textContent('#al-중등 .pv')).includes('▶ 10주차 어휘 테스트'), '미리보기에 제목');

  console.log('③ 학년·받는 분·제목 바꾸기');
  await pg.uncheck('#al-중등 [data-al-g="중3"]');
  ok((await pg.textContent('#al-중등 .sum')).includes('학생 6명'), '중3 빼면 6명');
  await pg.check('#al-중등 [data-al-g="중3"]');
  await pg.uncheck('#al-중등 [data-al-w="학부모1"]');
  ok((await pg.textContent('#al-중등 .sum')).includes('알림톡 5건'), '학생만 = 5건(코드·번호 없는 학생 제외)');
  await pg.check('#al-중등 [data-al-w="학부모1"]');
  await pg.fill('#al-중등 [data-al-t]', '10주차 어휘 테스트 (이번 주)');
  ok((await pg.textContent('#al-중등 .pv')).includes('(이번 주)'), '제목을 쓰면 미리보기가 따라옴');

  console.log('④ 보내기');
  const btnTxt = await pg.textContent('#al-중등 [data-al-send]');
  await pg.click('#al-중등 [data-al-send]');
  await pg.waitForSelector('#al-중등 .res');
  ok(dialogs.some(d => d.includes("'어휘 테스트 참여 안내' 알림톡")), '확인 창');
  const b = sends[0];
  ok(b && b.kind === 'notice_voca' && b.pw === 'sh', 'alimSend notice_voca');
  ok(b && b.items.length === +btnTxt.match(/\d+/)[0], '보낸 건수 = 버튼 숫자 (' + btnTxt + ')');
  ok(b && b.items.every(it => /^N:\d{4}-\d{2}-\d{2}\|10주차 어휘 테스트 \(이번 주\)$/.test(it.date)), '중복 키 N:오늘|제목');
  ok(b && b.items.every(it => it.vars['제목'] === '10주차 어휘 테스트 (이번 주)' && it.vars['접근코드']), '변수 제목·접근코드');
  ok(b && b.items.filter(it => it.to === '01099990000').length === 1, '형제 같은 번호 한 통');
  ok(b && !b.items.some(it => ['퇴원생', '코드없음', '고일'].includes(it.student)), '퇴원·접근코드 없음·고등 학생 없음');
  ok(b && b.by === '이수경', '보낸 사람 = 로그인 이름');
  const res = await pg.textContent('#al-중등 .res');
  ok(res.includes('건을 보냈습니다') && res.includes('건너뛰었어요'), '결과: ' + res);
  if (SHOT){ fs.mkdirSync(SHOT, { recursive: true }); await pg.screenshot({ path: path.join(SHOT, 'voca-alim.png'), fullPage: true }); }

  console.log('⑤ 닫기 · 다시 열기 · 고등 기본 학년');
  await pg.click('#al-중등 [data-al-close]');
  ok(await pg.isVisible('#alOpen-중등'), '닫으면 [알림톡 보내기] 버튼');
  await pg.click('#vocaBtn-고등');
  await pg.waitForSelector('#al-고등 [data-al-send]');
  ok(!(await pg.isChecked('#al-고등 [data-al-g="고3"]')) && await pg.isChecked('#al-고등 [data-al-g="고1"]'), '고등은 고3 기본 해제(자율 참여)');
  await pg.click('#vocaBtn-고등');   // 끄기
  await sleep(300);
  ok(!(await pg.isVisible('#al-고등')) && !(await pg.isVisible('#alOpen-고등')), '끄면 알림톡 상자·버튼 사라짐');

  await browser.close(); server.close();
  console.log(`\n${n - bad} 통과 / ${bad} 실패`); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
