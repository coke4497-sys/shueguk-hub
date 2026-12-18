// wkly shueguk(wkly.html) 브라우저 검사 — 가짜 수파베이스, 실제 shufit_reading.html·shufit_grammar.html 을 iframe 엔진으로 씀.
// github.io 주소를 이 컨테이너의 저장소 파일로 돌려 같은 출처로 연다(iframe 안 SFEMBED 를 부르려면 같은 출처여야 한다).
// LC_ALL=C.UTF-8 NODE_PATH=$(npm root -g) node tools/wkly-e2e.js [캡처 폴더]
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
const SHOT = process.argv[2] || process.env.SHOT || '';
let ok = 0, bad = 0;
function t(name, cond, extra) { if (cond) ok++; else { bad++; console.log('  실패:', name, extra === undefined ? '' : extra); } }

const ch = () => '<div class="ch">' + [1, 2, 3, 4, 5].map(n => `<div class="c"><span class="cn" data-d="${n}">${'①②③④⑤'[n - 1]}</span><span class="ct">선지 ${n}</span></div>`).join('') + '</div>';
const GB = [
  { id: 101, area: '음운', lvl: '심화', src: '2026 사설 1회 · 고3', kind: '사설', year: '2026', pid: 'p7', ord: 1, html: '<div class="qh"><div class="stem">문법 지문 첫 문항</div></div>' + ch(), ans: 2, qtype: 'choice5', answer: '', good: '해설 일', bad: ['① 오답 일'], plain: '' },
  { id: 102, area: '음운', lvl: '심화', src: '2026 사설 1회 · 고3', kind: '사설', year: '2026', pid: 'p7', ord: 2, html: '<div class="qh"><div class="stem">문법 지문 둘째 문항</div></div>' + ch(), ans: 4, qtype: 'choice5', answer: '', good: '해설 이', bad: [], plain: '' },
  { id: 103, area: '품사', lvl: '기본', src: '2026학년도 3월 교육청 · 고1', kind: '교육청', year: '2026', pid: '', ord: 3, html: '<div class="qh"><div class="stem">문법 혼자 문항</div></div><div class="oxr"><span class="cn" data-d="O">O</span><span class="cn" data-d="X">X</span></div>', ans: 2, qtype: 'ox', answer: 'X', good: '해설 삼', bad: [], plain: '' },
];
const GPAS = [{ pid: 'p7', html: '<p class="pp">문법 지문 본문 글입니다.</p>' }];
const ochoice = (stem, ans) => ({ stem, opts: ['가', '나', '다', '라', '마'], ans, expl: '해설입니다.' });
const RP = [{ id: 'r1', subject: '독서', title: '가상 시장 이야기', src: '2306고2', srcname: '2023학년도 6월 고2', kind: '교육청', area: '사회', grade: '고2', ord: 0, plain: '',
  data: { passage: { blocks: [{ p: '시장에는 <u>가격</u>이 있다.' }, { p: '한계비용을 생각한다.' }] }, notes: [{ p: '[1문단] 시장과 가격' }, { p: '문단 요약: 시장에는 가격이 있음' }], blanks: { lines: [], answers: {} }, levels: ['기본'] }, imgs: {} },
  { id: 'l1', subject: '문학', title: '가상 시', src: '2409고3', srcname: '2024학년도 9월 고3', kind: '평가원', area: '현대시', grade: '고3', ord: 0, plain: '',
  data: { passage: { blocks: [{ p: '별을 노래하는<br>마음으로' }] }, works: [{ title: '가상 시', author: '시인 갑', genre: '현대시' }], notes: [{ p: '주제: 별' }], blanks: { lines: [], answers: {} }, levels: ['교과서'] }, imgs: {} }];
const RI = [
  { id: 1000, passage_id: 'r1', level: '공통', code: '00', sec_name: '원 기출', v: 1, ord: 1, kind: 'choice', data: ochoice('독서 원 기출 문항?', '②') },
  { id: 1001, passage_id: 'r1', level: '기본', code: '02', sec_name: 'OX', v: 1, ord: 1, kind: 'ox', data: { stem: '시장에는 가격이 있다.', ans: 'O', expl: '맞다' } },
  { id: 2000, passage_id: 'l1', level: '교과서', code: '11', sec_name: 'OX 쉬움', v: 1, ord: 1, kind: 'ox', data: { stem: '화자는 별을 노래한다.', ans: 'O', expl: '' } },
  { id: 2001, passage_id: 'l1', level: '교과서', code: '15', sec_name: '고난도 보기형', v: 1, ord: 1, kind: 'choice', data: ochoice('문학 고난도 문항?', '④') }];
const GPAP = [{ id: 25, teacher: '이선생', title: 'Shuefit 문법: 음운 (3)', ids: [101, 102, 103], print_date: null, school: '', updated_at: '2026-11-28' }];
const RPAP = [{ id: 7, subject: '독서', teacher: '이선생', title: 'Shuefit 독서: 가상 시장 (2)', ids: [1000, 1001], seq: [1000, 'm:r1:notes', 1001], updated_at: '2026-11-28' },
  { id: 8, subject: '문학', teacher: '이선생', title: 'Shuefit 문학: 가상 시 (2)', ids: [2000, 2001], seq: [2000, 2001], updated_at: '2026-11-28' },
  { id: 9, subject: '문학', teacher: '이선생', title: 'Shuefit 문학: 작품 정리', ids: [], seq: ['m:l1:notes'], updated_at: '2026-11-28' },
  { id: 10, subject: '문학', teacher: '이선생', title: 'WKLY SHUEGUK 고2 1주차 · DAY04 문학', ids: [2000], seq: [2000], updated_at: '2026-11-28' },
  { id: 11, subject: '문학', teacher: '이선생', title: 'WKLY SHUEGUK 고1 2주차 · DAY04 문학', ids: [2000], seq: [2000], updated_at: '2026-11-28' }];
let ISSUES = [];
const CUR = [{ ga: '독서 02 · 경제 지문', na: '문학 01 · 현대시', note: '', exam: '' }];

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1280, height: 1000 } });
  await ctx.addInitScript(() => { try { localStorage.setItem('shueguk_teacher_session_v2', JSON.stringify({ access_token: 'tok', refresh_token: 'R', expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: 'u1' } })); } catch (e) {} });
  const pg = await ctx.newPage();
  const errs = [], writes = [], gas = [];
  pg.on('pageerror', e => errs.push(e.message));
  await ctx.route('**/*', async route => {
    const req = route.request(), u = req.url(), m = req.method();
    if (/fonts\.(googleapis|gstatic)\.com/.test(u)) return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
    const gh = u.match(/^https:\/\/coke4497-sys\.github\.io\/([^?#]+)/);
    if (gh) { const f = path.join(ROOT, decodeURIComponent(gh[1])); if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ path: f }); return route.fulfill({ status: 404, body: '' }); }
    if (/script\.google\.com/.test(u)) { gas.push(req.postData()); return route.fulfill({ json: { ok: true, result: 'success' } }); }
    if (/\/auth\/v1\//.test(u)) return route.fulfill({ json: { access_token: 'tok', refresh_token: 'R', expires_in: 3600, user: { id: 'u1' } } });
    if (/\/functions\/v1\//.test(u) || /\/rpc\/usage_tick/.test(u)) return route.fulfill({ json: {} });
    if (!/\/rest\/v1\//.test(u)) return route.fulfill({ status: 404, body: '' });
    const q = new URL(u), sp = q.searchParams, tb = q.pathname.split('/').pop();
    if (m !== 'GET') {
      const body = req.postData();
      writes.push({ m, tb, u: decodeURIComponent(u), b: body });
      if (tb === 'wkly_issues') {
        if (m === 'POST') { const r = JSON.parse(body)[0]; r.id = ISSUES.length + 1; ISSUES.push(r); return route.fulfill({ status: 201, json: [r] }); }
        if (m === 'PATCH') { const id = Number(sp.get('id').replace('eq.', '')); const r = ISSUES.find(x => x.id === id); Object.assign(r, JSON.parse(body)); return route.fulfill({ json: [r] }); }
        if (m === 'DELETE') { const id = Number(sp.get('id').replace('eq.', '')); ISSUES = ISSUES.filter(x => x.id !== id); return route.fulfill({ status: 204, body: '' }); }
      }
      return route.fulfill({ status: 201, body: '' });
    }
    const eq = k => (sp.get(k) || '').replace(/^eq\./, '');
    switch (tb) {
      case 'teacher_accounts': return route.fulfill({ json: [{ user_id: 'u1', login_id: 'lee', display_name: '이선생', role: 'teacher', active: true }] });
      case 'wkly_issues': return route.fulfill({ json: ISSUES.filter(x => String(x.year) === eq('year') && x.grade === eq('grade')).sort((a, c) => a.no - c.no) });
      case 'shufit_papers': return route.fulfill({ json: GPAP });
      case 'shufit_reading_papers': { const s = eq('subject'); return route.fulfill({ json: s ? RPAP.filter(p => p.subject === s) : RPAP }); }
      case 'gbank_items': return route.fulfill({ json: GB });
      case 'gbank_passages': return route.fulfill({ json: GPAS });
      case 'curriculum_weeks': return route.fulfill({ json: CUR });
      case 'reading_passages': { let rows = RP; if (eq('subject')) rows = rows.filter(p => p.subject === eq('subject')); if (eq('id')) rows = rows.filter(p => p.id === eq('id')); return route.fulfill({ json: rows }); }
      case 'reading_items': {
        if (/select=id,passage_id/.test(u)) { const ids = (sp.get('id') || '').replace(/^in\.\(|\)$/g, '').split(',').map(Number); return route.fulfill({ json: RI.filter(x => ids.includes(x.id)).map(x => ({ id: x.id, passage_id: x.passage_id })) }); }
        let rows = RI; if (eq('passage_id')) rows = rows.filter(r => r.passage_id === eq('passage_id')); return route.fulfill({ json: rows });
      }
      case 'students': return route.fulfill({ json: [{ name: '김중삼', school: '화정중', grade: '2026 중등 3학년', enrolled: '재원' }, { name: '박중삼', school: '서정중', grade: '2026 중등 3학년', enrolled: '재원' },
        { name: '이고일', school: '화정고', grade: '2026 고등 1학년', enrolled: '재원' }, { name: '최예비', school: '화수고', grade: '2027 고등 1학년', enrolled: '재원' }, { name: '정퇴원', school: '화정중', grade: '2026 중등 3학년', enrolled: '퇴원' }] });
      default: return route.fulfill({ json: [] });
    }
  });

  await pg.goto('https://coke4497-sys.github.io/shueguk-hub/wkly.html');
  await pg.waitForSelector('#issues .empty');
  t('처음 = 만든 호 없음 안내', /아직 만든 호가 없습니다/.test(await pg.textContent('#issues')));
  t('학년 알약 · 기본 고1', await pg.$eval('#grades .pill.on', e => e.textContent) === '고1');

  // 새 호 → 칸 7개
  await pg.click('#newIss');
  await pg.waitForSelector('#slots .slot');
  t('칸 7개', await pg.$$eval('#slots .slot', x => x.length) === 7);
  const labels = await pg.$$eval('#slots .slot .sh input', x => x.map(e => e.value));
  t('칸 이름 = 정하신 구성', labels.join('|') === '문학 수업교재|독서 수업교재|문학 복습 + 어휘|독서 복습 + 문법|문학 + 독서|문학 + 독서|문학 + 독서', labels);
  t('수업교재 칸에는 H WORK 줄 없음', await pg.$$eval('#slots .slot.book .hwl', x => x.length) === 0);
  t('호 번호 1 · 출제 선생님 = 로그인 이름', await pg.inputValue('#no') === '1' && await pg.inputValue('#teacher') === '이선생');
  await pg.fill('#week', '2026-12-16'); await pg.dispatchEvent('#week', 'input');
  await pg.waitForFunction(() => !document.querySelector('#cur').hidden);
  t('그 주 커리큘럼 보임', /독서 02 · 경제 지문/.test(await pg.textContent('#cur')));

  const add = async (si, kind, val) => {
    await pg.selectOption(`[data-ak="${si}"]`, kind);
    if (kind === 'v') { await pg.selectOption(`[data-vw="${si}"]`, String(val.w)); await pg.selectOption(`[data-vm="${si}"]`, val.m); }
    else await pg.selectOption(`[data-ap="${si}"]`, String(val));
    await pg.click(`[data-add="${si}"]`);
    await pg.waitForFunction(([s, n]) => document.querySelectorAll(`[data-si="${s}"] .it`).length >= n, [si, 1]);
  };
  await add(0, 'r:문학', 9);                        // 문학 수업교재 = 작품 정리
  await add(4, 'r:문학', 8);                        // DAY03 문학 + 독서
  await add(4, 'r:독서', 7);
  await add(2, 'v', { w: 1, m: 'test' });          // DAY01 어휘
  await add(3, 'g', 25);                            // DAY02 문법
  // 다른 학년·다른 주차 문제지는 담기지 않는다 (2026-12-18 원장님 "절대절대")
  { const msgs = []; const h = d => { msgs.push(d.message()); d.accept(); }; pg.on('dialog', h);
    for (const [id, re] of [[10, /고2 문제지/], [11, /2주차 문제지/]]) {
      await pg.selectOption('[data-ak="5"]', 'r:문학'); await pg.selectOption('[data-ap="5"]', String(id)); await pg.click('[data-add="5"]'); await pg.waitForTimeout(150);
      t('섞임 막기 — 문제지 ' + id + ' 담기 거절', (await pg.$$eval('[data-si="5"] .it', x => x.length)) === 0 && re.test(msgs[msgs.length - 1] || ''), msgs); }
    await pg.selectOption('[data-ak="2"]', 'v'); await pg.selectOption('[data-vw="2"]', '2'); await pg.click('[data-add="2"]'); await pg.waitForTimeout(150);
    t('섞임 막기 — 다른 주차 어휘 담기 거절', (await pg.$$eval('[data-si="2"] .it', x => x.length)) === 1 && /2주차 어휘/.test(msgs[msgs.length - 1] || ''), msgs);
    // 이미 섞여 저장된 칸(옛 기록)은 빨간 줄 + 출제·미리보기 거절
    await pg.evaluate(() => { ISS.slots[5].items.push({ kind: 'r', subject: '문학', paper: 10, title: 'WKLY SHUEGUK 고2 1주차 · DAY04 문학' }); drawSlots(); });
    t('섞인 칸 빨간 줄', (await pg.$$eval('[data-si="5"] .it.mix .mixw', x => x.length)) === 1);
    const before = msgs.length; await pg.click('[data-si="5"] [data-hw]'); await pg.waitForTimeout(200);
    t('섞인 칸 출제 거절', msgs.length === before + 1 && /출제할 수 없습니다/.test(msgs[msgs.length - 1]), msgs.slice(before));
    await pg.click('[data-si="5"] [data-pv]'); await pg.waitForTimeout(200);
    t('섞인 칸 미리보기 거절', /미리보기할 수 없습니다/.test(msgs[msgs.length - 1]) && !(await pg.$('#pvov')));
    await pg.evaluate(() => { ISS.slots[5].items = []; drawSlots(); });
    pg.off('dialog', h); }
  t('DAY03에 두 문제지', await pg.$$eval('[data-si="4"] .it', x => x.length) === 2);
  t('어휘 줄 이름', /고1 1주차 어휘/.test(await pg.textContent('[data-si="2"] .it')));
  t('저장 전 안내', /저장하지 않은 고침/.test(await pg.textContent('#dirty')));

  await pg.click('#save');
  await pg.waitForFunction(() => /저장했습니다/.test(document.querySelector('#msg').textContent));
  const w0 = writes.find(x => x.tb === 'wkly_issues' && x.m === 'POST');
  const row = w0 && JSON.parse(w0.b)[0];
  t('저장 본문 — 학년·호·주·칸', row && row.grade === '고1' && row.no === 1 && row.week === '2026-12-16' && row.slots.length === 7 && row.slots[4].items.length === 2, row);
  t('저장 본문 — 어휘 칸', row && row.slots[2].items[0].kind === 'v' && row.slots[2].items[0].code === 'h1' && row.slots[2].items[0].week === 1);
  t('호 목록에 1호', /1호/.test(await pg.textContent('#issues')) && /칸 4 \/ 7/.test(await pg.textContent('#issues')));

  // 인쇄(학생용) — iframe 엔진의 쪽을 받아 한 권
  await pg.evaluate(() => { window.print = () => { window.__printed = (window.__printed || 0) + 1; }; });
  await pg.click('#prS');
  await pg.waitForFunction(() => window.__printed >= 1, null, { timeout: 120000 });
  const P = await pg.evaluate(() => {
    const pgs = [...document.querySelectorAll('#wkprint .wkpg')];
    return { n: pgs.length, cover: !!pgs[0].querySelector('.wkc .tt'), back: !!pgs[pgs.length - 1].querySelector('.wkc.back'),
      heads: [...document.querySelectorAll('#wkprint .wkh .d')].map(e => e.textContent),
      lit: !!document.querySelector('#wkprint .wk-rlit #print'), dok: !!document.querySelector('#wkprint .wk-r #print'), gram: !!document.querySelector('#wkprint .wk-g #print'),
      voca: document.querySelectorAll('#wkprint .wkv .vq').length, gq: document.querySelectorAll('#wkprint .wk-g .gq').length,
      nos: [...document.querySelectorAll('#wkprint .bno .fl b')].map(e => e.textContent),
      over: [...document.querySelectorAll('#wkprint .bbody')].filter(b => b.scrollWidth > b.clientWidth + 2).length,
      pageCss: document.getElementById('pageStyle').textContent, txt: document.querySelector('#wkprint').textContent,
      scoped: [...document.styleSheets].some(s => { try { return [...s.cssRules].some(r => r.selectorText && /^\.wk-g /.test(r.selectorText)); } catch (e) { return false; } }) };
  });
  t('책자 쪽 수 = 4의 배수', P.n % 4 === 0, P.n);
  t('앞표지 · 뒤표지', P.cover && P.back);
  t('DAY 머리 차례', P.heads.join(',') === '교재,DAY01,DAY02,DAY03,DAY03', P.heads);
  t('문학·독서·문법 화면 조판이 그대로 들어옴', P.lit && P.dok && P.gram, P);
  t('문법 문항 3개', P.gq >= 3, P.gq);
  t('어휘 문항', P.voca > 5, P.voca);
  t('쪽 번호 이어짐', P.nos.length > 3 && P.nos.every((n, i, a) => i === 0 || Number(n) > Number(a[i - 1])), P.nos);
  t('넘친 쪽 없음', P.over === 0, P.over);
  t('A4 여백 0', /size:A4;margin:0/.test(P.pageCss));
  t('그 화면 CSS 를 .wk-g 아래로 묶어 실음', P.scoped);
  t('문항 글이 실림', /독서 원 기출 문항/.test(P.txt) && /문학 고난도 문항/.test(P.txt) && /문법 지문 첫 문항/.test(P.txt) && /주제: 별/.test(P.txt));
  t('학생용엔 정답·해설 머리 없음', !/정답과 해설/.test(P.txt));
  if (SHOT) { fs.mkdirSync(SHOT, { recursive: true }); await pg.emulateMedia({ media: 'print' }); await pg.pdf({ path: path.join(SHOT, 'wkly-student.pdf'), format: 'A4', printBackground: true, preferCSSPageSize: true }); await pg.emulateMedia({ media: 'screen' }); }
  await pg.evaluate(() => window.dispatchEvent(new Event('afterprint')));

  // 교사용
  await pg.click('#prT');
  await pg.waitForFunction(() => window.__printed >= 2, null, { timeout: 120000 });
  const T = await pg.evaluate(() => ({ n: document.querySelectorAll('#wkprint .wkpg').length, txt: document.querySelector('#wkprint').textContent,
    over: [...document.querySelectorAll('#wkprint .bbody')].filter(b => b.scrollWidth > b.clientWidth + 2).length }));
  t('교사용 = 정답과 해설 쪽', /DAY01 · 정답과 해설/.test(T.txt) && /DAY02 · 정답과 해설/.test(T.txt) && /DAY03 · 정답과 해설/.test(T.txt), T.txt.slice(0, 200));
  t('교사용 4의 배수 · 넘침 없음', T.n % 4 === 0 && T.over === 0, T);
  if (SHOT) { await pg.emulateMedia({ media: 'print' }); await pg.pdf({ path: path.join(SHOT, 'wkly-teacher.pdf'), format: 'A4', printBackground: true, preferCSSPageSize: true }); await pg.emulateMedia({ media: 'screen' }); }
  await pg.evaluate(() => window.dispatchEvent(new Event('afterprint')));

  // 학생 화면 미리보기(출제 전, 2026-12-02) — localStorage 로 H WORK hwork.html?preview=local 을 연다. 출제·기록 없음
  writes.length = 0; gas.length = 0;
  await pg.click('#hwPv'); await pg.waitForSelector('#pvov iframe', { timeout: 120000 });
  const pv = await (await pg.$('#pvov iframe')).contentFrame();
  t('미리보기는 이 화면 위 겹창(새 창 없음)', ctx.pages().length === 1 && !!pv);
  await pv.waitForSelector('.pvans', { timeout: 120000 });
  const PV = await pv.evaluate(() => ({ band: !!document.querySelector('#pvband'), days: [...document.querySelectorAll('.pvday .dn')].map(a => a.textContent), units: [...document.querySelectorAll('.pvlist a .tt')].map(a => a.textContent), n: document.querySelectorAll('.pvans').length,
    foot: getComputedStyle(document.getElementById('footer')).display, q: document.querySelectorAll('#qwrap .q').length, ok: document.querySelectorAll('.pvok').length, a1: (document.querySelector('.pvans .a') || {}).textContent, dnd: (document.getElementById('dndBox') || {}).style && document.getElementById('dndBox').style.display }));
  t('미리보기 — DAY 알약 3개(DAY01 · DAY02 · DAY03) · 첫 DAY 단원 1개', PV.days.length === 3 && /^DAY01/.test(PV.days[0]) && PV.units.length === 1 && PV.units[0].length > 0, PV);
  t('미리보기 — 첫 단원 문항마다 정답 · 정답 버튼 표시 · 제출 숨김 · 방해 금지 건너뜀', PV.band && PV.n === PV.q && PV.q > 5 && PV.foot === 'none' && PV.dnd === 'none', PV);
  t('미리보기는 아무것도 쓰지 않음', writes.length === 0 && gas.filter(Boolean).length === 0, writes.map(w => w.tb));
  await pv.click('.pvacc > a.pvday:nth-of-type(3)'); await pv.waitForSelector('.pvans');
  const PV3 = await pv.evaluate(() => ({ units: document.querySelectorAll('.pvlist a .tt').length, q: document.querySelectorAll('#qwrap .q').length, n: document.querySelectorAll('.pvans').length, ok: document.querySelectorAll('.pvok').length }));
  t('미리보기 — DAY03 단원 알약 2개 · 첫 단원 2문항 정답', PV3.units === 2 && PV3.q === 2 && PV3.n === 2 && PV3.ok >= 1, PV3);
  await pv.click('.pvacc > a.pvday:nth-of-type(2)'); await pv.waitForSelector('.pvans');
  t('미리보기 — 문법 단원 3문항 정답', await pv.$$eval('.pvans', x => x.length) === 3);
  await pv.click('#pvtog');
  t('정답 숨기기', await pv.$eval('.pvans', e => getComputedStyle(e).display) === 'none');
  t('겹창 안에서는 돌아가기 링크 숨김', await pv.$eval('#pvback', e => getComputedStyle(e.parentNode).display) === 'none');
  if (SHOT) await pg.screenshot({ path: path.join(SHOT, 'wkly-preview.png') });
  await pg.click('#pvClose');
  t('닫기 = 겹창 없어짐', !(await pg.$('#pvov')));

  // H WORK — 단원마다 과제 하나(2026-12-02), 번호는 단원마다 1번부터
  pg.on('dialog', d => d.accept());
  writes.length = 0; gas.length = 0;
  await pg.click('#hwAll');
  await pg.waitForFunction(() => /H WORK 과제 \d+개를 냈습니다/.test(document.querySelector('#msg').textContent), null, { timeout: 120000 });
  await pg.waitForFunction(() => /에게 배정했습니다/.test(document.querySelector('#msg').textContent), null, { timeout: 60000 });
  const G = gas.filter(Boolean).map(x => JSON.parse(x));
  const asg = G.filter(x => x.action === 'addAssignment');
  t('출제 뒤 이어서 학년 배정 4개(단원마다)', asg.length === 4, asg);
  t('배정 = 학년 · 2027학년도 고1 = 지금 중3 + 예비 고1 표기', asg[0] && asg[0].type === '학년' && asg[0].target === '2026 중등 3학년, 2027 고등 1학년' && asg[0].item === '이선생 / wkly shueguk 고1 1호 · DAY01 · 01 어휘 1주차' && asg[0].memo === 'wkly shueguk', asg[0]);
  t('배정 대상 안내 3명', /재원 3명/.test(await pg.textContent('#who')));
  t('DAY 줄에 배정 표시', /2026 중등 3학년, 2027 고등 1학년 배정/.test(await pg.textContent('[data-si="4"] .hwl')));
  t('호에 배정 기록(단원마다)', ISSUES[0].hw.d3.parts.every(p => p.asg && p.asg.target === '2026 중등 3학년, 2027 고등 1학년'));
  const hw = G.filter(x => x.action === 'saveHomework').map(x => x.data);
  t('과제 4개(DAY01 · DAY02 · DAY03 단원 2) · 수업교재 제외', hw.map(x => x.code).join('|') === 'wkly shueguk 고1 1호 · DAY01 · 01 어휘 1주차|wkly shueguk 고1 1호 · DAY02 · 01 Shuefit 문법: 음운 (3)|wkly shueguk 고1 1호 · DAY03 · 01 가상 시|wkly shueguk 고1 1호 · DAY03 · 02 가상 시장 이야기', hw.map(x => x.code));
  const d3 = hw[2], d3b = hw[3];
  t('DAY03 = 문학 단원 2문항 + 독서 단원 2문항, 단원마다 1번부터(학습 자료 제외)', d3 && d3.count === 2 && d3b && d3b.count === 2 && d3.items[1].type === 'ox' && d3.items[2].type === 'choice5' && d3.items[2].ans === '4' && d3b.items[1] && d3.wkly.unit === 1 && d3b.wkly.unit === 2, [d3, d3b]);
  const d7 = hw[1];
  t('DAY02 문법 — 5지·OX', d7 && d7.count === 3 && d7.items[1].ans === 2 && d7.items[3].type === 'ox' && d7.items[3].ans === 'X', d7 && d7.items);
  const d5 = hw[0];
  t('DAY01 어휘 문항', d5 && d5.count > 5 && ['text', 'ox', 'choice5'].includes(d5.items[1].type), d5 && d5.count);
  // 2026-12-02 — 어휘는 버튼으로: 단답은 이 주차 어휘(또는 〈보기〉 말)를, 고르기는 선지 말을 btns 로 (H WORK 단답 text)
  const vb = d5 && Object.values(d5.items).filter(x => x.btns);
  const vc = d5 && Object.values(d5.items).find(x => x.type === 'text' && x.btns && x.btns.length <= 3);
  t('DAY01 어휘 — 버튼 문항', vb && vb.length >= 5 && vc && vc.btns.includes(vc.ans) && !Object.values(d5.items).some(x => x.type === 'choice5'), vb && vb.length);
  const src = writes.filter(x => x.tb === 'hwork_src_items' && x.m === 'POST').map(x => JSON.parse(x.b));
  t('문제 원문 hwork_src_items 네 번', src.length === 4 && src[2].length === 2 && /화자는 별을 노래한다/.test(src[2][0].html), src.map(x => x.length));
  t('문법 원문은 .gq 로 감싸 지문 pid', src[1] && /^<div class="gq">/.test(src[1][0].html) && src[1][0].pid === 'gb:p7');
  t('미러 hwork_homeworks', writes.filter(x => x.tb === 'hwork_homeworks').length === 4);
  const last = ISSUES[0];
  t('호에 H WORK 기록', last && last.hw && last.hw.d3 && last.hw.d3.parts.length === 2 && last.hw.d3.parts[1].code === 'wkly shueguk 고1 1호 · DAY03 · 02 가상 시장 이야기' && last.hw.d2.n === 3, last && last.hw);
  t('DAY 줄 = 출제함', /출제함/.test(await pg.textContent('[data-si="4"] .hwl')));

  // 고치면 '다시 출제' 표시
  await pg.click('[data-si="3"] [data-rm="0"]');
  t('담은 것을 바꾸면 다시 출제 안내', /출제 뒤 고침/.test(await pg.textContent('[data-si="3"] .hwl')));

  // 다시 열기 — 같은 학년 목록에서
  await pg.click('#save'); await pg.waitForFunction(() => /저장했습니다/.test(document.querySelector('#msg').textContent));
  await pg.reload(); await pg.waitForSelector('#issues .iss');
  await pg.click('#issues .iss'); await pg.waitForSelector('#slots .slot');
  t('다시 열면 담은 것 그대로', await pg.$$eval('[data-si="4"] .it', x => x.length) === 2 && await pg.$$eval('[data-si="3"] .it', x => x.length) === 0);

  // 휴대폰 가로 넘침
  await pg.setViewportSize({ width: 390, height: 800 });
  const ov = await pg.evaluate(() => [...document.querySelectorAll('.wrap *')].filter(e => e.getBoundingClientRect().right > 392).slice(0, 5).map(e => e.tagName + '.' + e.className + ' ' + Math.round(e.getBoundingClientRect().right)));
  t('휴대폰 가로 넘침 없음', await pg.evaluate(() => document.documentElement.scrollWidth <= 392), ov);

  // 고3 — 원본 WKLY 고3 구성(2026-12-02 원장님 "고3은 현재 구성에 맞게, 고1과 고2는 구성이 동일")
  await pg.setViewportSize({ width: 1300, height: 900 });
  await pg.click('#grades .pill[data-g="고3"]'); await pg.waitForSelector('#issues .empty');
  await pg.click('#newIss'); await pg.waitForSelector('#slots .slot');
  const l3 = await pg.$$eval('#slots .slot .sh input', x => x.map(e => e.value));
  t('고3 칸 8개 = 수업교재 2 · DAY01 어휘+문법 · DAY02~06 문학+독서', l3.join('|') === '문학 수업교재|독서 수업교재|어휘 + 문법|문학 + 독서|문학 + 독서|문학 + 독서|문학 + 독서|문학 + 독서', l3);
  await pg.click('#grades .pill[data-g="고2"]'); await pg.waitForSelector('#issues .empty');
  await pg.click('#newIss'); await pg.waitForSelector('#slots .slot');
  t('고2 = 고1과 같은 7칸', await pg.$$eval('#slots .slot', x => x.length) === 7);

  t('화면 오류 없음', errs.length === 0, errs);
  console.log(`wkly-e2e: ${ok} 통과 / ${bad} 실패`);
  await b.close(); process.exit(bad ? 1 : 0);
})();
