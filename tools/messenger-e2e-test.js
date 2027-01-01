/* 슈톡 Shuetalk(messenger.html) 브라우저 E2E (2026-10-19)
 * 가짜 수파베이스(표·함수·저장소)로 실제 페이지를 띄워
 *   대화 그리기 · @부르기 목록 · 보내기(p_mentions) · 업무 카드(내 카드 먼저·진행률·지남 표시·체크 권한) ·
 *   체크 → msg_task_set · 다른 사람 메시지 새로 받기(폴링) · 파일 올리기/내려받기 · 지우기 · 할 일 → 메시지로 이동 ·
 *   거르기 · 휴대폰 탭 · 표 없음 안내 · 티쳐스 첫 화면 카드
 * 를 검사한다. 원격에는 아무것도 보내지 않는다.
 *   실행: LC_ALL=C.UTF-8 NODE_PATH=$(npm root -g) node tools/messenger-e2e-test.js
 *   (LC_ALL — 이 컨테이너는 로캘이 없어 크로미엄이 한글 파일 이름을 'download'로 바꾼다)
 *   SHOT=폴더 를 주면 컴퓨터·휴대폰 화면을 찍어 둔다
 */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const PORT = 8951;
const SB = 'https://bangdbhqpphqqdwcledg.supabase.co';
let n = 0, bad = 0;
function ok(cond, label){ n++; if (!cond){ bad++; console.error('  ✗', label); } else console.log('  ✓', label); }
const sleep = ms => new Promise(r => setTimeout(r, ms));

const ME = '11111111-1111-1111-1111-111111111111';     // 고희주 조교
const EUNJI = '22222222-2222-2222-2222-222222222222';  // 이은지 선생님
const BOSS = '33333333-3333-3333-3333-333333333333';   // 이수경 관리자
const NOWISO = () => new Date().toISOString();
const ago = h => new Date(Date.now() - h * 3600e3).toISOString();
const MEMBERS = [
  { user_id: ME, name: '고희주', role: 'assistant' },
  { user_id: EUNJI, name: '이은지', role: 'teacher' },
  { user_id: BOSS, name: '이수경', role: 'admin' },
  { user_id: '44444444-4444-4444-4444-444444444444', name: '김지원', role: 'teacher' },
];
const NAME = { [ME]: '고희주', [EUNJI]: '이은지', [BOSS]: '이수경' };
let missing = false, failSendOnce = false, failHand = 0;
let mid = 0, tid = 0, clock = 0;
const ts = () => new Date(Date.now() + (clock++)).toISOString();
const MSGS = [], TASKS = [], OBJECTS = {}, calls = [], PUSHSUBS = {}, PRESENCE = {}, PLOGS = [], READS = {};
let noReads = false;
let noPres = false, workClip = false, workAsk = false, workEarly = false;
const TT = [], TTP = [], TTLOG = [], NOTES = [], SHIFTS = [], HOMES = {};
let failTT = false;
const WAIT = []; let waitMissing = false;   // 대기생 등록(student_waitlist, 202610290001)
let noteMissing = false;   // 쪽지(202610290003)
let slowPlog = false;
let asRole = null, EARLYREC = [];   // 조기퇴근 확인(슈톡, 2027-01-01)      // 출퇴근 기록 추가 조회를 느리게(탭 전환 경주 검사)
const BOT = { tick: { msgs: [], summary: false } };
const STUDENTS = [
  { name: '김민준', school: '서정중', grade: '2026 중등 3학년', teacher: '이은지', enrolled: 'Y' }, { name: '박하늘', teacher: '김지원', enrolled: 'Y' },
  { name: '이준A', school: '화정고', grade: '2026 고등 1학년', teacher: '이은지', enrolled: 'Y' }, { name: '이준B', school: '백양고', grade: '2026 고등 1학년', teacher: '김지원', enrolled: 'Y' },
  { name: '고은비', teacher: '고희주', enrolled: 'Y' }, { name: '최퇴원', teacher: '이은지', enrolled: '퇴원' }];   // 시간표·기간·주간 기록·수업 기록 (오늘 수업 줄)
function addMsg(author, body, files, createdIso){
  const t = createdIso || ts();
  const m = { id: ++mid, author, author_name: NAME[author], body, files: files || [], created_at: t, updated_at: t, deleted_at: null, edited_at: null, reply_to: null, hearts: [] };
  MSGS.push(m); return m;
}
function addTask(m, assignee, text, createdIso){
  const t = createdIso || m.created_at;
  const k = { id: ++tid, message_id: m.id, assignee, assignee_name: NAME[assignee], requester: m.author, requester_name: m.author_name, text, status: '대기', done_by_name: null, done_at: null, seen_at: null, ack_only: false, cancel_reason: '', due_at: null, due_note: '', history: [], hand_push: null, created_at: t, updated_at: t };
  TASKS.push(k); return k;
}
// 어제 남은 일 · 4시간 지난 일 · 오늘 일
const m1 = addMsg(BOSS, '중3 허은재 퇴원. @고희주', [], ago(30));
addTask(m1, ME, '중3 허은재 퇴원.', ago(30));
const m2 = addMsg(ME, '지도중1 이주현 등원 문의입니다. 회신 부탁드립니다! @이은지T', [], ago(4));
addTask(m2, EUNJI, '지도중1 이주현 등원 문의입니다. 회신 부탁드립니다!', ago(4));
const m3 = addMsg(EUNJI, '중3 김민준 결석입니다 @고희주', [], ago(0.2));
const t3 = addTask(m3, ME, '중3 김민준 결석입니다', ago(0.2));
const m4 = addMsg(BOSS, '김지원T 피드백 확인 부탁 @김지원', [], ago(0.1));
TASKS.push({ id: ++tid, message_id: m4.id, assignee: '44444444-4444-4444-4444-444444444444', assignee_name: '김지원', requester: BOSS, requester_name: '이수경', text: '김지원T 피드백 확인 부탁', status: '대기', done_by_name: null, done_at: null, created_at: m4.created_at, updated_at: m4.created_at });
NAME['44444444-4444-4444-4444-444444444444'] = '김지원';

function filterRows(rows, u){
  let out = rows.slice();
  u.searchParams.forEach((v, k) => {
    if (['select', 'order', 'limit'].includes(k)) return;
    if (k === 'or'){   // or=(author.is.null,author.neq.X) 꼴만
      const parts = v.replace(/^\(|\)$/g, '').split(',').map(x => x.split('.'));
      out = out.filter(r => parts.some(([f, op, val]) => op === 'is' ? r[f] == null : op === 'neq' ? String(r[f]) !== val : op === 'eq' ? String(r[f]) === val : false));
      return;
    }
    if (v === 'not.is.null'){ out = out.filter(r => r[k] != null); return; }
    const m = v.match(/^(eq|neq|gt|gte|lt|in|is|ilike|like)\.(.*)$/); if (!m) return;
    const [, op, val] = m;
    if (op === 'eq') out = out.filter(r => String(r[k]) === val);
    if (op === 'neq') out = out.filter(r => String(r[k]) !== val);
    if (op === 'is' && val === 'null') out = out.filter(r => r[k] == null);
    if (op === 'gt') out = out.filter(r => r[k] != null && (k === 'id' ? r[k] > Number(val) : r[k] > val));
    if (op === 'gte') out = out.filter(r => r[k] != null && (k === 'id' ? r[k] >= Number(val) : Date.parse(r[k]) >= Date.parse(val)));
    if (op === 'lt') out = out.filter(r => r[k] != null && (k === 'id' ? r[k] < Number(val) : r[k] < val));
    if (op === 'ilike' || op === 'like'){ const re = new RegExp('^' + val.split('*').map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$', op === 'ilike' ? 'is' : 's'); out = out.filter(r => re.test(String(r[k] || ''))); }
    if (op === 'in') { const set = val.replace(/[()]/g, '').split(',').map(Number); out = out.filter(r => set.includes(r[k])); }
  });
  const ord = u.searchParams.get('order');
  if (ord === 'id.desc') out.sort((a, b) => b.id - a.id); else out.sort((a, b) => a.id - b.id);
  const lim = Number(u.searchParams.get('limit') || 0); if (lim) out = out.slice(0, lim);
  return out;
}


// 2026-10-21 리디자인 — 컴퓨터도 채팅과 업무 진행 상황을 메뉴로 바꿔 본다. 검사가 누르거나 입력하는 곳이
// 다른 보기에 있으면 그 메뉴를 먼저 누른다(사람이 하는 그대로). 보이는지 묻는 검사(isHidden 등)는 건드리지 않는다
const BOARD_RE = /#cards|\.pc\b|#pchips|\.pchip|\.ci\b|\.bx\b|#sum\b|\.fl\b|#flsel|\.pcnt|data-cx|data-uncx|data-open|\.det\b|\.gomsg|\.cxb|data-person|data-pick|data-tk|\.lk\b|\.more\b/;
const CHAT_RE = /#noteBtn|#waitBtn|#m\d|#msgs|#inp|#send\b|#tags|#composer|#mention|#results|#find\b|#fq|#ftags|#fclose|#rbar|#pend|#attach|#jump|#rcancel|#ctag|#ahint|\.tk\b|\.hrt|\.rc\b|data-reply|data-del|\.quote|#older|\.bopt|data-ack|#file\b/;
const STAFF_RE = /#staff|\.sw\b|data-sw|\.chloc|#presListBtn/;
async function ensureTab(pg, sel){
  if (typeof sel !== 'string' || /^#tab/.test(sel)) return;
  const want = BOARD_RE.test(sel) ? 'board' : CHAT_RE.test(sel) ? 'chat' : STAFF_RE.test(sel) ? 'staff' : '';
  if (!want) return;
  const st = await pg.evaluate(w => {
    const phone = matchMedia('(max-width:900px)').matches, t = document.body.dataset.tab;
    if (w === 'staff' && !phone) return '';
    return t === w ? '' : ({ chat: '#tabChat', board: '#tabBoard', staff: '#tabStaff' })[w];
  }, want).catch(() => '');
  if (st) await pg.click(st).catch(() => {});
}
const ACT = ['click', 'fill', 'type', 'press', 'check', 'hover', 'dblclick', 'focus', 'tap', 'setInputFiles', 'scrollIntoViewIfNeeded', 'selectOption', 'pressSequentially'];
function wrapLoc(pg, loc, sel){
  return new Proxy(loc, { get(t, k){
    const v = t[k];
    if (typeof v !== 'function') return v;
    if (['first', 'last', 'nth', 'filter'].includes(k)) return (...a) => wrapLoc(pg, v.apply(t, a), sel);
    if (k === 'locator') return (s2, ...a) => wrapLoc(pg, v.call(t, s2, ...a), sel + ' ' + s2);
    if (ACT.includes(k) || (k === 'waitFor' )) return async (...a) => { if (k !== 'waitFor' || !a[0] || !a[0].state || a[0].state === 'visible') await ensureTab(pg, sel); return v.apply(t, a); };
    return v.bind(t);
  } });
}
function autoTab(pg){
  return new Proxy(pg, { get(t, k){
    const v = t[k];
    if (typeof v !== 'function') return v;
    if (k === 'locator') return (sel, ...a) => wrapLoc(t, v.call(t, sel, ...a), sel);
    if (ACT.includes(k)) return async (sel, ...a) => { await ensureTab(t, sel); return v.call(t, sel, ...a); };
    if (k === 'waitForSelector') return async (sel, o) => { if (!o || !o.state || o.state === 'visible') await ensureTab(t, sel); return v.call(t, sel, o); };
    return v.bind(t);
  } });
}

// 출근·퇴근 — 오늘의 슈국의 내 줄(2026-10-21 리디자인)
async function presIn(pg, loc){
  const on = await pg.evaluate(() => !!document.querySelector('#staffList [data-sw="me"].on'));
  await pg.click('#staffList [data-chloc]');
  if (on) return pg.click('#presMenu [data-loc="' + loc + '"]');
  await pg.click('#homeMenu [data-home="' + loc + '"]');   // 출근 전 — 내 기본 센터를 고르고 스위치로 출근(202610220001)
  await pg.waitForFunction(l => { const r = document.querySelector('#staffList [data-sw="me"]'); return r && r.closest('.cc').dataset.loc === l; }, loc);
  await pg.click('#staffList [data-sw="me"]');
}
async function presOut(pg){ await pg.click('#staffList [data-sw="me"]'); }
function myLocIs(loc){ const sw = document.querySelector('#staffList [data-sw="me"]'); if (!sw) return false; const on = sw.classList.contains('on'); return loc ? on && sw.closest('.cc').dataset.loc === loc : !on; }
// 업무 목록은 고른 사람만 보인다(2026-10-21 화면 개선안) — 그 할 일의 사람 칩을 먼저 누른다
async function showTask(pg, sel){
  const k = await pg.locator(sel).first().evaluate(e => { const c = e.closest('.pc'); return c && !c.classList.contains('sel') ? c.dataset.person : ''; }).catch(() => '');
  if (k) await pg.click('#pchips [data-pick="' + k + '"]');
}
(async () => {
  const server = http.createServer((req, res) => {
    const f = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()){ res.writeHead(404); res.end(); return; }
    const type = f.endsWith('.html') ? 'text/html; charset=utf-8' : f.endsWith('.js') ? 'text/javascript' : f.endsWith('.png') ? 'image/png' : 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': type }); res.end(fs.readFileSync(f));
  }).listen(PORT);
  const browser = await chromium.launch();

  async function open(viewport, opts){
    opts = opts || {};
    const ctx = await browser.newContext({ viewport: viewport || { width: 1400, height: 900 }, acceptDownloads: true, userAgent: opts.ua });
    // 알림 허용 전에는 관문 창이 화면을 덮으므로 기본은 '이미 허용한 기기'로 연다(perm: 'default'면 처음 여는 기기)
    if (!opts.realPush) await ctx.addInitScript(perm => {
      // 헤드리스 크로미엄에는 실제 푸시 서비스가 없어 구독을 흉내 낸다
      window.__subscribed = null;
      Object.defineProperty(window, 'Notification', { configurable: true, value: { permission: perm, requestPermission(){ window.Notification.permission = 'granted'; return Promise.resolve('granted'); } } });
      const sub = { endpoint: 'https://fcm.googleapis.com/fcm/send/fake-1', toJSON(){ return { endpoint: this.endpoint, keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) } }; }, unsubscribe(){ window.__subscribed = null; return Promise.resolve(true); } };
      const reg = { pushManager: { getSubscription(){ return Promise.resolve(window.__subscribed); }, subscribe(o){ window.__subOpts = { uv: o.userVisibleOnly, keyLen: o.applicationServerKey.length }; window.__subscribed = sub; return Promise.resolve(sub); } } };
      if (!window.PushManager) window.PushManager = function(){};
      Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { register(){ return Promise.resolve(reg); }, getRegistrations(){ return Promise.resolve([reg]); }, addEventListener(){} } });
    }, opts.perm || 'granted');
    if (opts.now) await ctx.addInitScript(t => { const D = Date, off = t - D.now(); window.Date = class extends D { constructor(...a){ super(...(a.length ? a : [D.now() + off])); } static now(){ return D.now() + off; } }; }, opts.now);
    // 폴링 간격은 옛 값(3초·15초)으로 돌려 둔다 — 아래 절들이 그 간격을 기다린다. 실제 값은 ㉝에서 따로 본다(pollCfg)
    if (!opts.pollCfg) await ctx.addInitScript(() => { window.__msgPollCfg = { on: 3000, idle: 3000, off: 15000, idleAfter: 1e12, small: 0, home: 0 }; });
    await ctx.addInitScript(id => localStorage.setItem('shueguk_teacher_session_v2', JSON.stringify({
      access_token: 'tok', refresh_token: 'refresh-tok', expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id } })), ME);
    ctx.setDefaultTimeout(8000);
    ctx.on('dialog', d => d.accept());
    await ctx.route('**/*', async route => {
      const req = route.request(), url = req.url();
      const json = (obj, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: obj === null ? '' : JSON.stringify(obj) });
      if (req.method() === 'OPTIONS') return json(null, 204);
      if (url.includes('fonts.g')) return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
      if (!url.startsWith(SB)) return route.continue();
      const u = new URL(url), p = u.pathname, auth = req.headers()['authorization'] || '';
      if (/\/rpc\/msg_bot_/.test(p)) calls.push(['botrpc', p]);
      if (!/Bearer tok/.test(auth)) return json({ message: 'no auth' }, 401);
      if (p === '/rest/v1/teacher_accounts') return json([{ user_id: ME, login_id: asRole ? 'leesk' : 'heeju', display_name: '고희주', active: true, role: asRole || 'assistant' }]);
      if (p === '/rest/v1/work_records'){ calls.push(['earlyq', u.search]); return /ot_status/.test(u.search) ? json(EARLYREC.filter(r => r.ot_status === '대기')) : json(EARLYREC.filter(r => r.early_status === '대기')); }
      if (p === '/rest/v1/rpc/work_ot_decide'){ const b = JSON.parse(req.postData()); calls.push(['odec', b]); const r = EARLYREC.find(x => x.id === b.p_id); if (!r || r.ot_status !== '대기') return json({ message: 'not_waiting' }, 400); r.ot_status = b.p_ok ? '승인' : '반려'; const t = TASKS.find(x => x.id === r.ot_task_id); if (t){ t.status = '완료'; t.done_at = ts(); t.updated_at = ts(); } return json({ id: r.id, ot_status: r.ot_status }); }
      if (p === '/rest/v1/rpc/work_early_decide'){ const b = JSON.parse(req.postData()); calls.push(['edec', b]); const r = EARLYREC.find(x => x.id === b.p_id); if (!r || r.early_status !== '대기') return json({ message: 'not_waiting' }, 400); r.early_status = b.p_ok ? '확인' : '반려'; const t = TASKS.find(x => x.id === r.early_task_id); if (t){ t.status = '완료'; t.done_at = ts(); t.updated_at = ts(); } return json({ id: r.id, early_status: r.early_status }); }
      if (missing && p.startsWith('/rest/v1/rpc/msg')) return json({ code: 'PGRST202', message: 'Could not find the function' }, 404);
      if (p === '/rest/v1/rpc/msg_members') return json(MEMBERS);
      if (p === '/rest/v1/msg_reads'){ calls.push(['reads']); return noReads ? json({ code: 'PGRST205', message: 'Could not find the table public.msg_reads' }, 404) : json(Object.keys(READS).map(k => ({ user_id: k, last_id: READS[k] }))); }
      if (p === '/rest/v1/rpc/msg_read_mark'){ const b = JSON.parse(req.postData()); calls.push(['readmark', b]); READS[ME] = Math.max(READS[ME] || 0, Math.min(b.p_id, mid)); return json(READS[ME]); }
      if (p === '/rest/v1/rpc/msg_heart'){
        const b = JSON.parse(req.postData()); calls.push(['heart', b]);
        const m = MSGS.find(x => x.id === b.p_id); if (!m || m.deleted_at) return json({ message: 'deleted' }, 400);
        m.hearts = (m.hearts || []).filter(x => x !== ME); if (b.p_on) m.hearts.push(ME); m.updated_at = ts();
        return json(m);
      }
      if (p === '/rest/v1/msg_presence'){ calls.push(['presq']); return noPres ? json({ code: 'PGRST205', message: 'Could not find the table' }, 404) : json(Object.values(PRESENCE)); }
      if (p === '/rest/v1/msg_home_loc'){ calls.push(['homeq']); return json(Object.keys(HOMES).map(k => ({ user_id: k, loc: HOMES[k] }))); }
      if (p === '/rest/v1/rpc/msg_home_set'){ const b = JSON.parse(req.postData()); calls.push(['home', b]); if (b.p_loc) HOMES[b.p_user] = b.p_loc; else delete HOMES[b.p_user]; return json({ user_id: b.p_user, loc: b.p_loc }); }
      if (p === '/rest/v1/rpc/work_ensure'){ calls.push(['ensure', JSON.parse(req.postData())]); return json(null, 204); }
      if (p === '/rest/v1/work_shifts') return json(filterRows(SHIFTS, u));
      if (p === '/rest/v1/msg_presence_log'){ if (u.searchParams.has('user_id')) calls.push(['plog', u.search]); if (slowPlog && /at=lt\./.test(u.search)) await new Promise(r => setTimeout(r, 800)); return json(filterRows(PLOGS, u).sort((a, b) => a.at < b.at ? -1 : 1)); }
      if (p === '/rest/v1/rpc/msg_presence_set'){
        const b = JSON.parse(req.postData()); calls.push(['pres', b]);
        const old = PRESENCE[ME] || {};
        PRESENCE[ME] = { user_id: ME, name: '고희주', loc: b.p_on ? b.p_loc : (old.loc || ''), is_on: b.p_on, changed_at: NOWISO() };
        PLOGS.push({ id: PLOGS.length + 1, user_id: ME, is_on: b.p_on, at: NOWISO() });
        return json(Object.assign({}, PRESENCE[ME], { work: workEarly && !b.p_on ? { id: 7, event: 'out', sched: '22:00', actual: '21:00', end: '21:00', ask: false, diff: 0, early: true, early_diff: 60, minutes: 300, early_status: '대기', message_id: 92 } : workAsk && b.p_on ? { id: 5, event: 'in', sched: '16:00', actual: '15:10', start: '16:00', clipped: true, ask: true, diff: 50 } : workAsk ? { id: 5, event: 'out', sched: '22:00', actual: '23:20', end: '22:00', ask: true, diff: 80, minutes: 360 } : workClip && b.p_on ? { id: 1, event: 'in', sched: '16:00', start: '16:00', clipped: true } : (b.p_on ? null : { id: 1, event: 'out', start: '16:00', minutes: 362 }) }));
      }
      if (p === '/rest/v1/rpc/work_early'){ const b = JSON.parse(req.postData()); calls.push(['early', b]); if (!b.p_yes){ PRESENCE[ME] = Object.assign({}, PRESENCE[ME], { is_on: true, changed_at: NOWISO() }); return json({ id: b.p_id, out_at: null, presence: PRESENCE[ME] }); } return json({ id: b.p_id, early_out: true }); }
      if (p === '/rest/v1/rpc/work_overtime'){ const b = JSON.parse(req.postData()); calls.push(['ot', b]); return json({ id: b.p_id, minutes: 440, ot_status: '대기', message_id: 91 }); }
      if (p === '/rest/v1/rpc/msg_send'){
        const b = JSON.parse(req.postData()); calls.push(['send', b]);
        const m = addMsg(ME, b.p_body, b.p_files);
        if (b.p_reply) m.reply_to = b.p_reply;
        let text = b.p_body; (b.p_mentions || []).forEach(id => { text = text.split('@' + NAME[id]).join(''); });
        const all = /@(모두|전체|조교|선생님)/.test(b.p_body) || /^\[(결석|지각|이동)\]/.test(b.p_body);   // 결석·지각·이동도 확인만(202610200003)
        text = text.replace(/@(모두|전체|조교|선생님)/g, '').replace(/\s+/g, ' ').trim() || '메시지 확인';
        const tasks = [...new Set(b.p_mentions || [])].map(id => { const k = addTask(m, id, text); k.ack_only = all; return k; });
        return json({ message: m, tasks });
      }
      if (p === '/rest/v1/rpc/msg_task_seen'){
        const b = JSON.parse(req.postData()); calls.push(['seen', b]);
        const t = TASKS.find(x => x.id === b.p_id);
        t.seen_at = t.seen_at || ts(); if (t.ack_only && t.status !== '완료'){ t.status = '완료'; t.done_at = ts(); t.done_by_name = '고희주'; } t.updated_at = ts();
        return json(t);
      }
      if (p === '/rest/v1/rpc/msg_task_delegate'){
        const b = JSON.parse(req.postData()); calls.push(['deleg', b]);
        const t = TASKS.find(x => x.id === b.p_id), to = MEMBERS.find(m => m.user_id === b.p_to);
        t.history = (t.history || []).concat([{ kind: '넘김', from: t.assignee_name, to: to.name, by: '고희주', at: ts(), note: b.p_note || '' }]);
        t.assignee = to.user_id; t.assignee_name = to.name; t.seen_at = null; t.due_at = null; t.due_note = ''; t.hand_push = to.user_id; t.updated_at = ts();
        return json(t);
      }
      if (p === '/rest/v1/rpc/msg_task_defer'){
        const b = JSON.parse(req.postData()); calls.push(['defer', b]);
        const t = TASKS.find(x => x.id === b.p_id);
        if (b.p_until){ t.history = (t.history || []).concat([{ kind: '미룸', until: b.p_until, by: '고희주', at: ts(), note: b.p_note || '' }]); t.due_at = b.p_until; t.due_note = b.p_note || ''; }
        else { t.history = (t.history || []).concat([{ kind: '미룸 해제', by: '고희주', at: ts(), note: '' }]); t.due_at = null; t.due_note = ''; }
        t.updated_at = ts(); return json(t);
      }
      if (p === '/rest/v1/rpc/msg_task_progress'){
        const b = JSON.parse(req.postData()); calls.push(['prog', b]);
        const t = TASKS.find(x => x.id === b.p_id);
        t.progress_at = b.p_on ? ts() : null; t.progress_by = b.p_on ? '고희주' : '';
        t.history = (t.history || []).concat([{ kind: b.p_on ? '진행 중' : '진행 해제', by: '고희주', at: ts() }]);
        t.updated_at = ts(); return json(t);
      }
      if (p === '/rest/v1/rpc/msg_task_cancel'){
        const b = JSON.parse(req.postData()); calls.push(['cancel', b]);
        const t = TASKS.find(x => x.id === b.p_id);
        if (b.p_undo){ t.status = '대기'; t.cancel_reason = ''; t.done_by_name = null; t.done_at = null; }
        else { if (!String(b.p_reason || '').trim()) return json({ message: 'need_reason' }, 400); t.status = '취소'; t.cancel_reason = b.p_reason.trim(); t.done_by_name = '고희주'; t.done_at = ts(); }
        t.updated_at = ts(); return json(t);
      }
      if (p === '/rest/v1/rpc/msg_task_add'){   // 내 업무 직접 추가(202610250002)
        const b = JSON.parse(req.postData()); calls.push(['add', b]);
        const now = ts();
        const k = { id: ++tid, message_id: null, assignee: ME, assignee_name: NAME[ME], requester: ME, requester_name: NAME[ME], text: b.p_text.trim(), status: '대기', done_by_name: null, done_at: null, seen_at: null, ack_only: false, cancel_reason: '', due_at: null, due_note: '', history: [], hand_push: null, self_added: true, created_at: now, updated_at: now };
        TASKS.push(k); return json(k);
      }
      if (p === '/rest/v1/rpc/msg_note_send'){   // 쪽지(202610290003) — 받는 사람마다 확인만 하면 끝인 메시지 없는 할 일 + 알림 자리
        if (noteMissing) return json({ code: 'PGRST202', message: 'Could not find the function public.msg_note_send' }, 404);
        const b = JSON.parse(req.postData()); calls.push(['note', b]);
        const ids = [...new Set(b.p_to || [])].filter(id => id !== ME && MEMBERS.some(m => m.user_id === id));
        if (!ids.length) return json({ message: 'no_recipient' }, 400);
        if (b.p_files && !Array.isArray(b.p_files)) return json({ message: 'bad_files' }, 400);
        const rows = ids.map(id => { const now = ts(), m = MEMBERS.find(x => x.user_id === id); const k = { id: ++tid, message_id: null, assignee: id, assignee_name: m.name, requester: ME, requester_name: NAME[ME], text: b.p_text.trim() || '파일 확인', files: b.p_files || [], status: '대기', done_by_name: null, done_at: null, seen_at: null, ack_only: true, note: true, cancel_reason: '', due_at: null, due_note: '', history: [], hand_push: id, hand_by: ME, created_at: now, updated_at: now }; TASKS.push(k); return k; });
        return json(rows);
      }
      if (p === '/rest/v1/rpc/msg_task_set'){
        const b = JSON.parse(req.postData()); calls.push(['task', b]);
        const t = TASKS.find(x => x.id === b.p_id);
        t.status = b.p_done ? '완료' : '대기'; t.done_at = b.p_done ? ts() : null; t.done_by_name = b.p_done ? '고희주' : null; t.updated_at = ts();
        return json(t);
      }
      if (p === '/rest/v1/rpc/msg_edit'){   // 메시지 수정(202610290002) — 글쓴이 본인만, 글만 바꾸고 대기 중인 할 일 글을 새 글에 맞춤
        const b = JSON.parse(req.postData()); calls.push(['edit', b]);
        const m = MSGS.find(x => x.id === b.p_id);
        if (!m || m.author !== ME) return json({ code: '42501', message: 'not_allowed' }, 403);
        if (m.deleted_at) return json({ message: 'msg_deleted' }, 400);
        if (m.body !== b.p_body){
          m.body = b.p_body; m.edited_at = ts(); m.updated_at = m.edited_at;
          let text = b.p_body; Object.values(NAME).forEach(n => { text = text.split('@' + n).join(''); });
          text = text.replace(/@(모두|전체|조교|선생님)/g, '').replace(/\s+/g, ' ').trim() || '메시지 확인';
          TASKS.forEach(k => { if (k.message_id === m.id && k.status === '대기' && k.text !== text){ k.text = text; k.updated_at = m.updated_at; } });
        }
        return json({ message: m, tasks: TASKS.filter(k => k.message_id === m.id) });
      }
      if (p === '/rest/v1/rpc/msg_delete'){
        const b = JSON.parse(req.postData()); calls.push(['del', b]);
        const m = MSGS.find(x => x.id === b.p_id);
        m.body = ''; m.files = []; m.deleted_at = ts(); m.updated_at = m.deleted_at;
        for (let i = TASKS.length - 1; i >= 0; i--) if (TASKS[i].message_id === m.id && TASKS[i].status !== '취소') TASKS.splice(i, 1);
        return json(m);
      }
      if (p === '/rest/v1/rpc/msg_push_state'){ const b = JSON.parse(req.postData()); const x = PUSHSUBS[b.p_endpoint]; return json({ saved: !!x, mode: x ? x.mode : 'all', devices: Object.keys(PUSHSUBS).length }); }
      if (p === '/rest/v1/rpc/msg_push_save'){ const b = JSON.parse(req.postData()); calls.push(['psave', b]); PUSHSUBS[b.p_sub.endpoint] = { mode: b.p_mode }; return json({ id: 1, mode: b.p_mode }); }
      if (p === '/rest/v1/rpc/msg_push_remove'){ const b = JSON.parse(req.postData()); calls.push(['premove', b]); delete PUSHSUBS[b.p_endpoint]; return json({ removed: 1 }); }
      if (p === '/functions/v1/activity'){ const b = JSON.parse(req.postData() || '{}'); calls.push(['activity', b]); return json({ digest: 'none' }); }   // 티쳐스 활동 알림(202610270001) — 원장님이 열면 flush
      if (p === '/functions/v1/msg-push'){
        const b = JSON.parse(req.postData()); calls.push(['fn', b]);
        if (b.action === 'key') return json({ key: 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U' });
        if (b.action === 'test') return json({ devices: 1, sent: 1, gone: 0, failed: 0 });
        if (b.action === 'hand' && failHand > 0){ failHand--; return json({ error: 'deliver_failed' }, 503); }
        if (b.action === 'hand'){ const k = TASKS.find(x => x.id === b.task_id); if (k) k.hand_push = null; }
        if (b.action === 'send' && failSendOnce){ failSendOnce = false; return json({ error: 'lookup_failed' }, 503); }
        return json({ targets: 2, sent: 2 });
      }
      if (p === '/rest/v1/msg_messages'){
        if (/count=exact/.test(req.headers()['prefer'] || '')){
          const n = filterRows(MSGS, u).length;
          return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'content-range', 'content-range': (n ? '0-0/' : '*/') + n }, body: '[]' });
        }
        return json(filterRows(MSGS, u));
      }
      if (p === '/rest/v1/msg_tasks'){ if (/status=eq/.test(u.search)) calls.push(['tasksq', u.search]); return json(filterRows(TASKS, u)); }
      if (failTT && /^\/rest\/v1\/(tt_|class_notes)/.test(p)){ calls.push(['ttfail', p]); return json({ message: 'boom' }, 500); }
      if (p === '/rest/v1/tt_classes'){
        calls.push(['tt', u.search]);
        const cid = u.searchParams.get('class_id') || '', day = (u.searchParams.get('day') || '').replace(/^eq\./, '');
        if (cid.startsWith('in.(')){ const ids = decodeURIComponent(cid.slice(4, -1)).split(','); return json(TT.filter(c => ids.includes(c.class_id))); }
        return json(TT.filter(c => cid.startsWith('not.like.w') ? !/^w/.test(c.class_id) && (!day || c.day === day) : cid.startsWith('like.') ? c.class_id.startsWith(cid.slice(5).replace('*', '')) : true));
      }
      if (p === '/rest/v1/rpc/msg_bot_tick'){ calls.push(['tick']); const r = BOT.tick; BOT.tick = { msgs: [], summary: false }; return json(r); }
      if (p === '/rest/v1/rpc/msg_bot_pick'){
        const b = JSON.parse(req.postData()); calls.push(['pick', b]);
        const ask = MSGS.find(x => x.id === b.p_ask), src = MSGS.find(x => x.id === ask.bot.for), to = MEMBERS.find(x => x.user_id === b.p_uid);
        const k = addTask(src, to.user_id, src.body); k.assignee_name = to.name; k.ack_only = true; k.hand_push = to.user_id; k.hand_by = ME;
        ask.bot = Object.assign({}, ask.bot, { done: { to: to.name, uid: to.user_id, by: '고희주', at: ts(), task: true } }); ask.updated_at = ts();
        return json({ message: ask, tasks: [k] });
      }
      if (p === '/rest/v1/students'){ calls.push(['stu']); return json(STUDENTS); }
      if (p === '/rest/v1/student_waitlist'){
        if (waitMissing) return json({ code: 'PGRST205', message: "Could not find the table 'public.student_waitlist' in the schema cache" }, 404);
        if (req.method() === 'POST'){ const b = JSON.parse(req.postData()); calls.push(['wait', b]); const rows = [].concat(b).map(x => { const row = Object.assign({ id: 500 + WAIT.length, status: '대기', started_on: new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10) }, x); WAIT.push(row); return row; }); return json(rows, 201); }
        calls.push(['waitlist', u.search]); return json(WAIT.filter(x => x.status === '대기'));
      }
      if (p === '/rest/v1/tt_period') return json(TTP.filter(x => 'eq.' + x.week_wednesday === u.searchParams.get('week_wednesday')));
      if (p === '/rest/v1/tt_log'){
        const ad = u.searchParams.getAll('apply_date'), kq = u.searchParams.get('kind') || '';
        const kinds = kq.startsWith('in.(') ? decodeURIComponent(kq.slice(4, -1)).split(',') : null;   // kind=in.(…) 거르기 — 없으면 1회 이동이 휴강으로도 잡힌다
        return json(TTLOG.filter(x => (!kinds || kinds.includes(x.kind)) && ad.every(c => c.startsWith('eq.') ? x.apply_date === c.slice(3) : c.startsWith('gte.') ? x.apply_date >= c.slice(4) : c.startsWith('lte.') ? x.apply_date <= c.slice(4) : true)));
      }
      if (p === '/rest/v1/class_notes') return json(NOTES.filter(x => 'eq.' + x.ymd === u.searchParams.get('ymd')));
      if (p.startsWith('/storage/v1/object/authenticated/msg-files/')){
        const key = decodeURIComponent(p.slice('/storage/v1/object/authenticated/msg-files/'.length));
        calls.push(['get', key]);
        return route.fulfill({ status: 200, contentType: 'application/octet-stream', body: OBJECTS[key] || Buffer.from('x') });
      }
      if (p.startsWith('/storage/v1/object/msg-files/') && req.method() === 'POST'){
        const key = p.slice('/storage/v1/object/msg-files/'.length);
        OBJECTS[key] = req.postDataBuffer(); calls.push(['up', key, req.headers()['content-type']]);
        return json({ Key: 'msg-files/' + key });
      }
      if (p === '/storage/v1/object/msg-files' && req.method() === 'DELETE'){ calls.push(['rm', JSON.parse(req.postData())]); return json([]); }
      return json({ message: 'unexpected ' + p }, 400);
    });
    const raw = await ctx.newPage();
    raw.on('pageerror', e => { bad++; console.error('  ✗ 페이지 오류', e.message); });
    await raw.goto(`http://127.0.0.1:${PORT}/messenger.html`);
    return { ctx, page: autoTab(raw) };
  }

  console.log('① 처음 화면');
  let { ctx, page } = await open();
  await page.waitForSelector('#m' + m3.id);
  ok(await page.locator('#cnt').textContent() === '4명', '사람 수 4명');
  ok((await page.locator('#me').textContent()).includes('고희주 · 조교'), '내 이름·역할');
  ok(await page.locator('.m').count() === 4, '메시지 4개');
  ok(await page.locator('#m' + m2.id).evaluate(e => e.classList.contains('mine')), '내 메시지는 오른쪽(mine)');
  ok((await page.locator('#m' + m3.id + ' .at').textContent()) === '@고희주', '@이름 강조');
  ok((await page.locator('#m' + m2.id + ' .tk').textContent()).includes('이은지 · 아직'), '메시지 아래 할 일 표시');
  ok(await page.locator('#live').textContent() === '실시간', '실시간 표시');
  ok((await page.locator('#m' + m1.id + ' .av').textContent()) === '티', '선생님·원장님 동그라미는 \'티\' (2026-10-21 리디자인)');
  ok((await page.locator('#m' + m3.id + ' .av').textContent()) === '티' && (await page.locator('#m' + m3.id + ' .nmc').textContent()) === '이은지', '이름 칩 + 동그라미 \'티\'');
  { // 이름 끝이 '대표님'이면 동그라미 '대'(2026-10-27 원장님) — 화면 함수 둘을 그대로 떼어 확인
    const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'messenger.html'), 'utf8');
    const pick = (n) => (src.match(new RegExp('function ' + n + '\\([^\\n]*\\}')) || [''])[0];
    const g = new Function(pick('roleGlyph') + ' return roleGlyph;')(), a = new Function(pick('avChar') + ' return avChar;')();
    ok(g('teacher', '박언호대표님') === '대' && g('teacher', '이은지') === '티' && g('assistant', '고희주') === '조' && a('박언호대표님') === '대' && a('이수경') === '슈' && a('김지원') === '지', "'박언호대표님' 동그라미는 '대'(roleGlyph·avChar)");
  }

  console.log('② 업무 카드');
  const firstCard = page.locator('.pc').first();
  ok((await firstCard.locator('.pn').textContent()) === '고희주', '내 카드가 맨 앞');
  ok((await firstCard.locator('.pcnt').textContent()) === '0 / 2', '내 카드 0 / 2');
  ok((await firstCard.textContent()).includes('일째') && (await firstCard.locator('.age').first().getAttribute('title')).includes('부터 남음'), '어제 남은 일 = 호박색 \'2일째\' 알약');
  const eunji = page.locator('.pc[data-person="' + EUNJI + '"]');
  const et = await eunji.textContent();
  ok(et.includes('4시간 지남') || et.includes('일째'), '3시간 넘은 일은 지남 표시(자정 넘으면 M/D부터 남음)');
  ok(!(await eunji.locator('.bx').first().isDisabled()), '내가 맡긴 일은 체크 가능');
  const jiwon = page.locator('.pc[data-person="44444444-4444-4444-4444-444444444444"]');
  ok(await jiwon.locator('.bx').first().isDisabled(), '남끼리의 일은 체크 불가');
  ok((await page.locator('#sum').textContent()) === '0 / 4 완료', '전체 진행');
  ok(await page.locator('.pc').count() === 4, '모든 사람에게 카드 (4장)');
  ok((await page.locator('.pc[data-person="' + BOSS + '"]').textContent()).includes('오늘 배정된 업무가 없어요.'), '할 일 없는 사람도 카드');

  console.log('③ 체크');
  await firstCard.locator('.bx').last().click();
  await page.waitForFunction(() => document.querySelector('.pc .pcnt').textContent === '1 / 2');
  ok(calls.some(c => c[0] === 'task' && c[1].p_id === t3.id && c[1].p_done === true), 'msg_task_set(완료) 호출');
  await page.waitForFunction(id => (document.querySelector('#m' + id + ' .tk') || {}).textContent.includes('완료'), m3.id);
  ok(true, '메시지 아래 표시도 완료로');
  ok((await page.locator('#sum').textContent()) === '1 / 4 완료', '전체 진행 갱신');

  console.log('④ @부르기 · 보내기');
  await page.click('#inp');
  await page.keyboard.type('윤태연 결석 알림톡 부탁해요 @이은');
  await page.waitForSelector('#mention.on');
  ok((await page.locator('#mention button').count()) === 1 && (await page.locator('#mention button').textContent()).includes('이은지'), '부를 사람 목록');
  await page.keyboard.press('Enter');
  ok((await page.inputValue('#inp')).endsWith('@이은지 '), '이름이 들어감');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('#inp').value === '');
  const send = calls.filter(c => c[0] === 'send').pop();
  ok(send && send[1].p_mentions.length === 1 && send[1].p_mentions[0] === EUNJI, 'p_mentions = 이은지');
  ok(send && send[1].p_body === '윤태연 결석 알림톡 부탁해요 @이은지', '보낸 글');
  await page.waitForFunction(() => document.querySelector('.pc[data-person="22222222-2222-2222-2222-222222222222"] .pcnt').textContent === '0 / 2');
  ok(true, '이은지 카드에 할 일 추가');

  console.log('⑤ 다른 사람 메시지 새로 받기');
  const m5 = addMsg(BOSS, '고1 시험지 올렸어요 @고희주', [], ts());
  addTask(m5, ME, '고1 시험지 올렸어요', m5.created_at);
  await page.waitForSelector('#m' + m5.id, { timeout: 7000 });
  ok(true, '3초 안팎에 새 메시지 보임');
  await page.waitForFunction(() => document.querySelector('.pc .pcnt').textContent === '1 / 3');
  ok(true, '내 카드에 새 할 일');

  console.log('⑥ 파일');
  await page.setInputFiles('#file', [{ name: '고1 시험지.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 test') }]);
  ok((await page.locator('.pf').textContent()).includes('고1 시험지.pdf'), '보낼 파일 표시');
  await page.click('#send');
  await page.waitForFunction(() => !document.querySelector('.pf'));
  const up = calls.filter(c => c[0] === 'up').pop();
  ok(up && /^m\/\d{6}\/[A-Za-z0-9]{24}\.pdf$/.test(up[1]), '저장소 경로 m/년월/무작위.pdf (' + (up && up[1]) + ')');
  ok(up && up[2] === 'application/pdf', '파일 종류 그대로');
  const fsend = calls.filter(c => c[0] === 'send').pop();
  ok(fsend[1].p_files.length === 1 && fsend[1].p_files[0].name === '고1 시험지.pdf' && fsend[1].p_files[0].path === up[1], 'p_files에 이름·경로');
  const fileBtn = page.locator('.file').last();
  ok((await fileBtn.textContent()).includes('고1 시험지.pdf'), '대화에 파일 버튼');
  const [dl] = await Promise.all([page.waitForEvent('download'), fileBtn.click()]);
  ok(dl.suggestedFilename() === '고1 시험지.pdf', '원래 이름으로 내려받기');
  ok(calls.some(c => c[0] === 'get' && c[1] === up[1]), '교사 신분으로 받기');

  console.log('⑦ 지우기');
  const fm = MSGS[MSGS.length - 1];
  await page.hover('#m' + fm.id);
  await page.click('#m' + fm.id + ' [data-del]');
  await page.waitForSelector('#m' + fm.id + ' .bb.del');
  ok(calls.some(c => c[0] === 'rm' && c[1].prefixes[0] === up[1]), '저장소 파일 먼저 지움');
  ok(calls.some(c => c[0] === 'del' && c[1].p_id === fm.id), 'msg_delete 호출');
  ok(await page.locator('#m' + m3.id + ' [data-del]').count() === 0, '남의 메시지엔 지우기 없음');

  console.log('⑦-2 캡처 그림 붙여넣기 (2026-10-21)');
  {
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64').toString('base64');
    const paste = (sel, withText) => page.evaluate(([sel, b64, withText]) => {
      const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      const dt = new DataTransfer();
      if (b64) dt.items.add(new File([u], 'image.png', { type: 'image/png' }));
      if (withText) dt.setData('text/plain', withText);
      const ev = new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true });
      const el = document.querySelector(sel); el.focus(); el.dispatchEvent(ev); return ev.defaultPrevented;
    }, [sel, png, withText || '']);
    ok(await paste('#inp'), '입력칸에 그림 붙여넣기 = 기본 동작 막음');
    const pf = page.locator('.pf');
    ok((await pf.count()) === 1 && /^캡처_\d{4}_\d{6}\.png/.test((await pf.textContent()).trim()), '보낼 파일에 캡처 이름 (' + (await pf.textContent()).trim() + ')');
    ok((await page.locator('.pf img').count()) === 1, '그림 미리보기');
    const textOnly = await page.evaluate(() => { const dt = new DataTransfer(); dt.setData('text/plain', '글만'); const ev = new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }); document.querySelector('#inp').dispatchEvent(ev); return ev.defaultPrevented; });
    ok(!textOnly && (await pf.count()) === 1, '글만 붙여 넣으면 그대로(파일 안 늘어남)');
    await page.fill('#inp', '캡처 보냅니다');
    await page.click('#send');
    await page.waitForFunction(() => !document.querySelector('.pf'));
    const pu = calls.filter(c => c[0] === 'up').pop();
    ok(pu && /\.png$/.test(pu[1]) && pu[2] === 'image/png', '그림 올림(png)');
    const ps = calls.filter(c => c[0] === 'send').pop();
    ok(ps[1].p_body === '캡처 보냅니다' && ps[1].p_files.length === 1 && /^캡처_/.test(ps[1].p_files[0].name) && ps[1].p_files[0].mime === 'image/png', '글과 그림이 한 메시지로');
    await page.waitForSelector('.thumb');
    ok(true, '대화에 그림 칸');
    // 그림 큰 보기(2026-10-29 원장님 "다운로드 하지 않고 확대해 볼 수 있게")
    let dlFired = false; page.once('download', () => { dlFired = true; });
    await page.locator('.thumb').last().click();
    await page.waitForFunction(() => !document.querySelector('#lbback').hidden && /^blob:/.test(document.querySelector('#lbimg').src));
    await sleep(300);
    ok(!dlFired, '그림을 누르면 내려받지 않고 큰 보기 창');
    ok(/^캡처_/.test(await page.locator('#lbname').textContent()), '창 아래 파일 이름');
    const fitW = (await page.locator('#lbimg').boundingBox()).width;
    await page.click('#lbzoom');
    ok(await page.evaluate(() => document.querySelector('#lbback').classList.contains('zoom')) && (await page.locator('#lbzoom').textContent()) === '화면에 맞추기', '[원본 크기] → 확대 상태');
    await page.click('#lbimg');
    ok(!(await page.evaluate(() => document.querySelector('#lbback').classList.contains('zoom'))), '그림을 다시 누르면 화면 맞춤');
    const [lbdl] = await Promise.all([page.waitForEvent('download'), page.click('#lbdl')]);
    ok(/^캡처_.*\.png$/.test(lbdl.suggestedFilename()), '창의 [내려받기]로 원래 이름 저장');
    await page.keyboard.press('Escape');
    ok(await page.locator('#lbback').isHidden() && fitW > 0, 'Esc로 닫힘');
  }

  console.log('⑦-3 메시지 수정 (2026-10-29 원장님 "올린 사람이 본인의 대화는 수정할 수 있도록")');
  {
    ok(await page.locator('#m' + m3.id + ' [data-edit]').count() === 0, '남의 메시지엔 수정 없음');
    await page.fill('#inp', '쓰던 글');
    await page.click('.tg[data-tag="결석"]');
    await page.click('#send');
    await page.waitForFunction(() => [...document.querySelectorAll('.m.mine .bt')].some(b => b.textContent.includes('쓰던 글')));
    const em = MSGS[MSGS.length - 1];
    ok(em.body === '[결석] 쓰던 글', '수정할 내 글(꼬리표 포함) 보냄');
    await page.fill('#inp', '아직 안 보낸 글');
    await page.hover('#m' + em.id);
    await page.click('#m' + em.id + ' [data-edit]');
    ok(!(await page.locator('#ebar').isHidden()) && (await page.locator('#etext').textContent()).includes('수정 중'), '[수정] → 수정 중 줄');
    ok((await page.inputValue('#inp')) === '쓰던 글', '입력칸에 그 글(꼬리표는 알약으로)');
    ok(await page.evaluate(() => document.querySelector('.tg[data-tag="결석"]').classList.contains('on')), '꼬리표 알약이 켜짐');
    ok((await page.locator('#send').textContent()) === '수정' && await page.evaluate(() => document.querySelector('#attach').disabled), '버튼 [수정] · 파일 첨부 잠김');
    await page.keyboard.press('Escape');
    ok(await page.locator('#ebar').isHidden() && (await page.inputValue('#inp')) === '아직 안 보낸 글' && (await page.locator('#send').textContent()) === '보내기', 'Esc → 수정 취소, 쓰던 글 되돌림');
    await page.fill('#inp', '');
    await page.hover('#m' + em.id);
    await page.click('#m' + em.id + ' [data-edit]');
    await page.fill('#inp', '고친 글 @이은지 부탁해요');
    await page.keyboard.press('Enter');
    await page.waitForFunction(id => (document.querySelector('#m' + id + ' .bt') || {}).textContent.includes('고친 글'), em.id);
    const ed = calls.filter(c => c[0] === 'edit').pop();
    ok(ed && ed[1].p_id === em.id && ed[1].p_body === '[결석] 고친 글 @이은지 부탁해요', 'msg_edit 호출 — 꼬리표 그대로 붙여 글만');
    ok(calls.filter(c => c[0] === 'send').pop()[1].p_body === '[결석] 쓰던 글', '수정은 msg_send 를 부르지 않음');
    ok((await page.locator('#m' + em.id + ' .edl').count()) >= 1 && (await page.locator('#m' + em.id + ' .edl').first().textContent()) === '수정됨', '시각 옆 수정됨');
    ok(await page.locator('#ebar').isHidden() && (await page.inputValue('#inp')) === '' && !(await page.evaluate(() => document.querySelector('#attach').disabled)), '저장 뒤 수정 줄 닫힘·입력칸 비움·첨부 풀림');
    // 바뀐 게 없으면 저장하지 않는다
    await page.hover('#m' + em.id);
    await page.click('#m' + em.id + ' [data-edit]');
    const edN = calls.filter(c => c[0] === 'edit').length;
    await page.click('#send');
    ok(await page.locator('#ebar').isHidden() && calls.filter(c => c[0] === 'edit').length === edN, '바뀐 게 없으면 서버를 부르지 않고 닫음');
    // 답장을 누르면 수정은 그만둔다
    await page.hover('#m' + em.id);
    await page.click('#m' + em.id + ' [data-edit]');
    await page.hover('#m' + m3.id);
    await page.click('#m' + m3.id + ' [data-reply]');
    ok(await page.locator('#ebar').isHidden() && !(await page.locator('#rbar').isHidden()), '답장을 시작하면 수정 줄은 닫힘');
    await page.click('#rcancel');
    // 다른 화면에서 고친 글은 폴링으로 받는다
    const om = MSGS.find(x => x.id === m3.id);
    om.body = '중3 김민준 결석입니다 (고침) @고희주'; om.edited_at = ts(); om.updated_at = om.edited_at;
    await page.waitForFunction(id => (document.querySelector('#m' + id + ' .bt') || {}).textContent.includes('(고침)'), m3.id, { timeout: 8000 });
    ok((await page.locator('#m' + m3.id + ' .edl').count()) >= 1, '남이 고친 글도 폴링으로 바뀌고 수정됨 표시');
  }

  console.log('⑧ 할 일 → 메시지로');
  await page.locator('.pc').first().locator('.ctx', { hasText: '허은재' }).click();
  await page.waitForFunction(id => document.querySelector('#m' + id).classList.contains('flash'), m1.id);
  ok(true, '그 메시지가 강조됨');

  if (process.env.SHOT) await page.screenshot({ path: path.join(process.env.SHOT, 'desktop.png') });
  console.log('⑨ 거르기');
  await page.click('.fl[data-f="assistant"]');
  ok(await page.locator('.pc').count() === 1, '조교만');
  await page.click('.fl[data-f="teacher"]');
  ok(await page.locator('.pc').count() === 3, '선생님만(관리자 포함)');
  await page.click('.fl[data-f="all"]');
  await ctx.close();

  console.log('⑩ 휴대폰');
  ({ ctx, page } = await open({ width: 390, height: 844 }));
  await page.waitForSelector('#m' + m3.id);
  ok(await page.locator('.tabs').isVisible(), '탭 보임');
  ok(!(await page.locator('#board').isVisible()), '처음엔 대화만');
  ok((await page.locator('#tabBoard').textContent()).includes('업무 진행') && !(await page.locator('#boardBadge').isHidden()), '탭에 남은 업무 수 배지');
  await page.click('#tabBoard');
  ok(await page.locator('#board').isVisible() && !(await page.locator('#chat').isVisible()), '업무 카드 탭');
  await page.locator('.pc').first().locator('.ctx').first().click();
  await page.waitForFunction(() => document.body.dataset.tab === 'chat');
  ok(true, '할 일을 누르면 대화 탭으로');
  if (process.env.SHOT){ await page.screenshot({ path: path.join(process.env.SHOT, 'phone-chat.png') }); await page.click('#tabBoard'); await page.screenshot({ path: path.join(process.env.SHOT, 'phone-board.png') }); await page.click('#tabChat'); }
  await page.click('#tabBoard');
  const mB = addMsg(BOSS, '카톡처럼 숫자 시험', [], ts());
  await page.waitForFunction(() => !document.querySelector('#chatBadge').hidden, null, { timeout: 7000 });
  ok((await page.locator('#chatBadge').textContent()) === '1', '업무 카드를 보는 중 새 메시지 → 대화 탭에 빨간 1');
  await page.click('#tabChat');
  await page.evaluate(() => { const el = document.getElementById('msgs'); el.scrollTop = el.scrollHeight; el.dispatchEvent(new Event('scroll')); });
  await page.waitForFunction(() => document.querySelector('#chatBadge').hidden);
  ok(true, '대화를 끝까지 보면 숫자 사라짐');
  const sw = await page.evaluate(() => document.documentElement.scrollWidth);
  ok(sw <= 390, '가로 넘침 없음 (' + sw + ')');
  await ctx.close();

  console.log('⑩-2 빨간 숫자 — 불러오지 않은 메시지·앱 아이콘 (Codex 검토)');
  const before80 = MSGS.length ? MSGS[MSGS.length - 1].id : 0;
  for (let i = 0; i < 85; i++) addMsg(BOSS, '쌓인 메시지 ' + i, [], ts());
  ({ ctx, page } = await open({ width: 390, height: 844 }));
  await page.waitForSelector('#msgs .m');
  await page.click('#tabBoard');
  await page.evaluate(([me, mk]) => { localStorage.setItem('msg_read_' + me, String(mk)); window.__cleared = 0; navigator.clearAppBadge = () => { window.__cleared++; return Promise.resolve(); }; }, [ME, before80]);
  addMsg(BOSS, '하나 더', [], ts());
  await page.waitForFunction(() => document.querySelector('#chatBadge').textContent === '86', null, { timeout: 9000 }).catch(() => {});
  ok((await page.locator('#chatBadge').textContent()) === '86', '80개 넘게 쌓여도 대화 탭 숫자는 전부 (86)');
  const offOne = MSGS.find(m => m.id > before80 && m.author === BOSS); offOne.deleted_at = ts(); offOne.body = ''; offOne.updated_at = ts();   // 화면 밖 구간 메시지를 다른 창에서 지움
  await page.waitForFunction(() => document.querySelector('#chatBadge').textContent === '85', null, { timeout: 9000 }).catch(() => {});
  ok((await page.locator('#chatBadge').textContent()) === '85', '화면 밖 메시지가 지워지면 다시 셈 (85)');
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await sleep(200);
  ok(await page.evaluate(() => window.__cleared) === 0, '업무 카드 탭으로 돌아오면 앱 아이콘 숫자를 지우지 않음');
  await ctx.close();
  MSGS.splice(MSGS.length - 86, 86);

  console.log('⑪ 표 없음');
  missing = true;
  ({ ctx, page } = await open());
  await page.waitForSelector('.notice');
  ok((await page.locator('.notice').textContent()).includes('준비가 아직'), '마이그레이션 안내');
  await ctx.close();
  missing = false;

  console.log('⑫ 휴대폰 알림 — 켜기·끄기 없이 기본으로 켜짐');
  ({ ctx, page } = await open(null, { perm: 'default' }));
  await page.waitForSelector('#m' + m3.id);
  await page.waitForFunction(() => !document.querySelector('#pback').hidden);
  ok(await page.locator('#pback').isVisible(), '허용 전에는 관문 창이 화면을 덮음');
  if (process.env.SHOT) await page.screenshot({ path: path.join(process.env.SHOT, 'gate.png') });
  ok(await page.evaluate(() => document.querySelector('.app').hasAttribute('inert')), '관문 창 뒤 대화는 누를 수 없음(inert)');
  ok(await page.locator('#notiBtn').count() === 0 && await page.locator('#pclose').count() === 0 && await page.locator('#pbanner').count() === 0, '알림 버튼·닫기·안내 띠 없음');
  ok(await page.locator('input[name="pm"]').count() === 0 && await page.locator('#ptest').count() === 0, '받을 범위 선택·시험 알림 없음');
  await page.keyboard.press('Escape'); await page.mouse.click(5, 5);
  ok(await page.locator('#pback').isVisible(), 'Esc·바깥을 눌러도 안 닫힘');
  await page.click('#pon');
  await page.waitForFunction(() => document.querySelector('#pback').hidden);
  ok(!(await page.evaluate(() => document.querySelector('.app').hasAttribute('inert'))), '허용하면 관문이 사라지고 대화를 씀');
  ok(calls.some(c => c[0] === 'fn' && c[1].action === 'key'), '공개 키 받기');
  const so = await page.evaluate(() => window.__subOpts);
  ok(so && so.uv === true && so.keyLen === 65, '구독 — userVisibleOnly · 65바이트 키');
  const ps = calls.filter(c => c[0] === 'psave').pop();
  ok(ps && ps[1].p_sub.endpoint.includes('fake-1') && ps[1].p_mode === 'all' && ps[1].p_sub.keys.auth, 'msg_push_save — 구독·모든 메시지');
  await page.click('#inp'); await page.keyboard.type('푸시 시험 @이은지'); await page.click('#send');
  await page.waitForFunction(() => document.querySelector('#inp').value === '');
  await sleep(300);
  const lastId = MSGS[MSGS.length - 1].id;
  ok(calls.some(c => c[0] === 'fn' && c[1].action === 'send' && c[1].message_id === lastId), '보낸 뒤 msg-push send(message_id)');
  failSendOnce = true;
  await page.click('#inp'); await page.keyboard.type('서버가 잠깐 실패'); await page.click('#send');
  await page.waitForFunction(() => document.querySelector('#inp').value === '');
  const failId = MSGS[MSGS.length - 1].id;
  await sleep(6500);
  ok(calls.filter(c => c[0] === 'fn' && c[1].action === 'send' && c[1].message_id === failId).length === 2, '알림 서버가 실패하면 5초 뒤 한 번 더');
  // 로그아웃하면 이 기기 구독도 지운다 (Codex 검토 P1)
  const rmBefore = calls.filter(c => c[0] === 'premove').length;
  await page.exposeFunction('__badgeCleared', () => calls.push(['badgeclr']));
  await page.evaluate(() => { navigator.clearAppBadge = () => { window.__badgeCleared(); return Promise.resolve(); }; });
  await page.evaluate(() => { window.TeacherAuth.logout(); });
  await page.waitForURL(/login\.html/);
  ok(calls.filter(c => c[0] === 'premove').length === rmBefore + 1, '로그아웃 → 서버 구독 삭제');
  ok(calls.some(c => c[0] === 'badgeclr'), '로그아웃 → 앱 아이콘 숫자도 0');
  await ctx.close();

  // 예전에 '나를 부른 메시지만'으로 저장한 기기는 열 때 '모든 메시지'로 다시 저장
  PUSHSUBS['https://fcm.googleapis.com/fcm/send/fake-1'] = { mode: 'mention' };
  const pb = calls.filter(c => c[0] === 'psave').length;
  ({ ctx, page } = await open());
  await page.waitForSelector('#m' + m3.id);
  await page.waitForFunction(n => true, pb); await sleep(600);
  const rs = calls.filter(c => c[0] === 'psave');
  ok(rs.length > pb && rs[rs.length - 1][1].p_mode === 'all' && await page.locator('#pback').isHidden(), "옛 '나를 부른 것만' 기기 → 모든 메시지로 다시 저장");
  await ctx.close();

  console.log('⑫-2 같은 이름 두 사람(DB가 막지만 혹시 생기면)');
  const DUP = '55555555-5555-5555-5555-555555555555';
  MEMBERS.push({ user_id: DUP, name: '김지원', role: 'assistant' }); NAME[DUP] = '김지원';
  ({ ctx, page } = await open());
  await page.waitForSelector('#m' + m3.id);
  let ds;
  await page.click('#inp'); await page.keyboard.type('직접 친 이름 @김지원'); await page.keyboard.press('Escape'); await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('#inp').value === '');
  ds = calls.filter(c => c[0] === 'send').pop();
  ok(ds[1].p_mentions.length === 2, '같은 이름은 둘 다에게');
  ok((await page.locator('#status').textContent()).includes('같은 이름이 여럿'), '같은 이름 안내');
  await ctx.close();
  MEMBERS.pop();

  console.log('⑬ 아이폰 사파리(홈 화면 추가 전)');
  ({ ctx, page } = await open({ width: 390, height: 844 }, { ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1' }));
  await page.waitForSelector('#m' + m3.id);
  ok(await page.locator('#pback').isVisible() && await page.locator('#pios').isVisible(), '홈 화면에 추가 안내가 화면을 덮음');
  ok(!(await page.locator('#pon').isVisible()), '켜기 버튼은 숨김');
  await ctx.close();

  console.log('⑭ 서비스 워커(msg-sw.js) — 알림 띄우기');
  ({ ctx, page } = await open(null, { realPush: true }));
  await ctx.grantPermissions(['notifications'], { origin: `http://127.0.0.1:${PORT}` });
  await page.waitForSelector('#m' + m3.id);
  const shown = await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.register('msg-sw.js');
    await navigator.serviceWorker.ready;
    return { scope: reg.scope, ok: !!reg.active };
  });
  ok(shown.ok && shown.scope.endsWith('/'), '서비스 워커 등록 (' + shown.scope + ')');
  // 알림 처리 자체는 아래 Node 검사(msg-sw.js 를 떼어 실행)로 본다 — 헤드리스 워커 평가는 들쭉날쭉해서
  const vm = require('vm');
  const notes = [], opened = [], posted = [];
  const handlers = {};
  const fakeClients = { list: [], matchAll(){ return Promise.resolve(this.list); }, openWindow(u){ opened.push(u); return Promise.resolve(); }, claim(){ return Promise.resolve(); } };
  const selfObj = { addEventListener(t, f){ handlers[t] = f; }, skipWaiting(){}, clients: fakeClients,
    registration: { showNotification(t, o){ notes.push({ t, o }); return Promise.resolve(); } }, navigator: {} };
  const badges = []; let stored = null;
  selfObj.navigator = { setAppBadge(n){ badges.push(n); return Promise.resolve(); } };
  const fakeCaches = { open(){ return Promise.resolve({ match(){ return Promise.resolve(stored == null ? undefined : { text(){ return Promise.resolve(stored); } }); }, put(k, r){ return r.text().then(t => { stored = t; }); } }); } };
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'msg-sw.js'), 'utf8'), { self: selfObj, caches: fakeCaches, Response: class { constructor(b){ this.b = b; } text(){ return Promise.resolve(this.b); } } });
  let waits = [];
  const ev = (extra) => Object.assign({ waitUntil(p){ waits.push(p); } }, extra);
  handlers.push(ev({ data: { json(){ return { title: '이은지 → 나에게 할 일', body: '결석 알림톡 보내기', url: 'messenger.html#m3', tag: 'msg3' }; } } }));
  await Promise.all(waits);
  ok(notes.length === 1 && notes[0].t === '이은지 → 나에게 할 일' && notes[0].o.body === '결석 알림톡 보내기', '푸시를 받으면 알림이 뜬다');
  ok(notes[0] && notes[0].o.data.url === 'messenger.html#m3' && notes[0].o.tag === 'msg3' && notes[0].o.renotify === true, '알림에 메시지 주소·묶음 이름');
  handlers.push(ev({ data: { json(){ throw new Error('x'); }, text(){ return '글자만'; } } }));
  await Promise.all(waits);
  ok(notes[1] && notes[1].t === '슈톡' && notes[1].o.body === '글자만', '내용이 깨져도 알림은 뜬다(아이폰 구독 유지)');
  ok(badges.join(',') === '1,2', '앱 아이콘 빨간 숫자 1 → 2 (' + badges.join(',') + ')');
  for (let i = 0; i < 3; i++) handlers.push(ev({ data: { json(){ return { title: 't', body: 'b' + i }; } } }));   // 거의 동시에 셋
  await Promise.all(waits);
  ok(stored === '5' && badges[badges.length - 1] === 5, '동시에 온 푸시도 하나씩 셈 (' + badges.join(',') + ')');
  let clears = 0; selfObj.navigator.clearAppBadge = () => { clears++; return Promise.resolve(); };
  handlers.push(ev({ data: { json(){ return { title: 't', body: '진행 중' }; } } }));   // +1 이 진행 중일 때
  handlers.message(ev({ data: { type: 'badge-clear' } }));                               // 화면이 0으로
  await Promise.all(waits);
  ok(stored === '0' && clears === 1, '0으로는 진행 중인 +1 뒤에 (' + stored + ')');
  fakeClients.list = [{ id: 'c1', url: 'http://x/messenger.html', visibilityState: 'visible', postMessage(){}, focus(){ return Promise.resolve(); } }];
  handlers.push(ev({ data: { json(){ return { title: 't', body: '창만 보임' }; } } }));
  await Promise.all(waits);
  ok(stored === '1', '창이 보여도 대화를 읽는 중이 아니면(업무 카드 탭 등) 숫자를 올림');
  handlers.message(ev({ data: { type: 'badge-clear' } }));
  handlers.message(ev({ data: { type: 'reading', on: true }, source: { id: 'c1' } }));
  handlers.push(ev({ data: { json(){ return { title: 't', body: '보는 중' }; } } }));
  await Promise.all(waits);
  ok(stored === '0' && notes[notes.length - 1].o.body === '보는 중', '대화를 끝까지 읽는 중이면 알림은 뜨되 숫자는 그대로');
  fakeClients.list = [];
  waits = [];
  let closed = 0;
  handlers.notificationclick(ev({ notification: { data: { url: 'messenger.html#m9' }, close(){ closed++; } } }));
  await Promise.all(waits);
  ok(closed === 1 && opened[0] === 'messenger.html#m9', '열린 창이 없으면 새로 연다');
  waits = []; let focused = 0;
  fakeClients.list = [{ url: 'https://x/shueguk-hub/messenger.html', postMessage(m){ posted.push(m); }, focus(){ focused++; return Promise.resolve(); } }];
  handlers.notificationclick(ev({ notification: { data: { url: 'messenger.html#m10' }, close(){} } }));
  await Promise.all(waits);
  ok(focused === 1 && posted[0] && posted[0].type === 'msg-open' && posted[0].url === 'messenger.html#m10' && opened.length === 1, '열린 대화방이 있으면 그 창으로 가서 메시지를 보여 준다');
  // 티쳐스 활동 알림(202610290001) — badge:false 는 앱 숫자를 올리지 않고, 알림을 누르면 activity.html 로(열린 대화방에는 보내지 않음)
  waits = []; handlers.message(ev({ data: { type: 'badge-clear' } })); await Promise.all(waits);
  waits = []; handlers.push(ev({ data: { json(){ return { title: '[시험 범위] 김현지 · 저장', body: '교과서: 천재수 공통국어2', url: 'https://x/shueguk-hub/activity.html#n3', tag: 'act3', badge: false }; } } }));
  await Promise.all(waits);
  ok(notes[notes.length - 1].t === '[시험 범위] 김현지 · 저장' && stored === '0', '활동 알림은 뜨되 앱 아이콘 숫자는 그대로');
  waits = []; posted.length = 0; focused = 0;
  handlers.notificationclick(ev({ notification: { data: { url: 'https://x/shueguk-hub/activity.html#n3' }, close(){} } }));
  await Promise.all(waits);
  ok(opened[opened.length - 1] === 'https://x/shueguk-hub/activity.html#n3' && posted.length === 0 && focused === 0, '활동 알림을 누르면 대화방 창이 있어도 활동 기록 화면을 새로 연다');
  waits = []; let navTo = ''; const nOpen = opened.length;
  fakeClients.list.push({ url: 'https://x/shueguk-hub/activity.html', postMessage(){}, navigate(u){ navTo = u; return Promise.resolve(this); }, focus(){ focused++; return Promise.resolve(); } });
  handlers.notificationclick(ev({ notification: { data: { url: 'https://x/shueguk-hub/activity.html#n4' }, close(){} } }));
  await Promise.all(waits);
  ok(navTo === 'https://x/shueguk-hub/activity.html#n4' && focused === 1 && opened.length === nOpen && posted.length === 0, '활동 기록 화면이 열려 있으면 그 창을 그 알림으로 옮겨 띄운다');
  fakeClients.list.pop();
  await ctx.close();

  console.log('㉗ 읽은 자리 — 계정 기준(다른 기기에서 읽은 것도) (2026-10-29 원장님)');
  {
    const othersAll = MSGS.filter(m => m.author !== ME && !m.deleted_at).sort((a, b) => a.id - b.id);
    const sv = othersAll[othersAll.length - 3].id;   // 다른 기기에서 여기까지 읽었다
    READS[ME] = sv;
    ({ ctx, page } = await open());   // 새 기기 — 이 기기 읽은 자리는 비어 있다
    await page.waitForSelector('#newline');
    const nlAfter = await page.evaluate(() => { const nl = document.querySelector('#newline'); let e = nl.nextElementSibling; while (e && !e.classList.contains('m')) e = e.nextElementSibling; return e ? Number(e.id.slice(1)) : 0; });
    ok(nlAfter > sv && !othersAll.some(m => m.id > sv && m.id < nlAfter), "'여기부터 새 메시지'가 서버 읽은 자리 뒤에 (" + nlAfter + ' > ' + sv + ')');
    ok(Number(await page.evaluate(id => localStorage.getItem('msg_read_' + id), ME)) >= sv, '서버 자리를 이 기기에도 적음');
    await ctx.close();
    // 보는 중에 다른 기기가 더 읽으면 대화 탭 숫자가 줄어든다
    ({ ctx, page } = await open({ width: 390, height: 844 }));
    await page.waitForSelector('#msgs .m');
    await page.click('#tabBoard');
    await page.evaluate(([me, mk]) => localStorage.setItem('msg_read_' + me, String(mk)), [ME, sv]);
    READS[ME] = sv;
    addMsg(BOSS, '다른 기기 읽기 전', [], ts()); addMsg(BOSS, '다른 기기 읽기 전 2', [], ts());
    await page.waitForFunction(() => Number(document.querySelector('#chatBadge').textContent) >= 4, null, { timeout: 9000 }).catch(() => {});
    const beforeN = Number(await page.locator('#chatBadge').textContent());
    READS[ME] = MSGS[MSGS.length - 2].id;   // 다른 기기에서 하나 빼고 다 읽음
    await page.waitForFunction(() => document.querySelector('#chatBadge').textContent === '1', null, { timeout: 9000 }).catch(() => {});
    ok(beforeN >= 4 && (await page.locator('#chatBadge').textContent()) === '1', '다른 기기에서 읽으면 이 기기 숫자도 줄어듦 (' + beforeN + ' → 1)');
    ok(Number(await page.evaluate(id => localStorage.getItem('msg_read_' + id), ME)) === READS[ME], '폴링으로 받은 서버 자리를 이 기기에 적음');
    await ctx.close();
    MSGS.splice(MSGS.length - 2, 2);
    // 티쳐스 첫 화면 숫자도 서버 자리로
    READS[ME] = 999999;
    ({ ctx, page } = await open());
    await page.goto(`http://127.0.0.1:${PORT}/index.html`);
    await page.waitForSelector('a.card.wide'); await sleep(800);
    ok(await page.locator('#msgBadge').isHidden() && (await page.evaluate(id => localStorage.getItem('msg_read_' + id), ME)) === '999999', '첫 화면 — 다른 기기에서 다 읽었으면 숫자 없음 + 이 기기에 적음');
    await ctx.close();
    READS[ME] = 0;
  }

  console.log('⑮ 티쳐스 첫 화면');
  ({ ctx, page } = await open());
  await page.goto(`http://127.0.0.1:${PORT}/index.html`);
  await page.waitForSelector('a.card');
  ok((await page.locator('a.card').count()) === 5 && (await page.locator('a.card').nth(4).getAttribute('href')) === 'messenger.html', '2×2 아래 다섯째 카드 = 슈톡');
  const wb = await page.locator('a.card.wide').boundingBox(), g = await page.locator('#grid').boundingBox(), c1 = await page.locator('a.card').nth(2).boundingBox();
  ok(wb && Math.abs(wb.width - g.width) < 2 && wb.y > c1.y + c1.height - 1, '슈톡은 3행 두 칸 너비');
  await page.waitForFunction(() => !document.querySelector('#msgBadge').hidden);
  const others = MSGS.filter(m => m.author !== ME && !m.deleted_at && m.id > (READS[ME] || 0)).length;   // 읽은 자리는 서버(계정) 기준도 본다(2026-10-29)
  ok((await page.locator('#msgBadge').textContent()) === String(others), '슈톡 카드에 안 읽은 메시지 수 (' + others + ')');
  await page.evaluate(id => localStorage.setItem('msg_read_' + id, '999999'), ME);
  await page.reload(); await page.waitForSelector('a.card.wide'); await sleep(800);
  ok(await page.locator('#msgBadge').isHidden(), '다 읽었으면 숫자 없음');
  await ctx.close();

  console.log('⑰ 꼬리표 알약');
  ({ ctx, page } = await open());
  await page.waitForSelector('#m' + m3.id);
  ok(await page.locator('#tags .tg').count() === 8 && (await page.locator('#tags').textContent()) === '결석지각이동입학상담요청공지질문퇴원' && await page.locator('#tags [data-tag="기타요청"]').textContent() === '요청', '알약 8개 — 시안 순서 + 질문 옆 퇴원, 상담요청은 입력에서 뺌(기타요청은 화면에 \'요청\')');
  await page.click('#tags [data-tag="지각"]'); await page.click('#tags [data-tag="지각"]');
  ok(await page.locator('#tags .tg.on').count() === 0, '같은 알약을 다시 누르면 빠짐');
  await page.click('#tags [data-tag="결석"]');
  ok(await page.locator('#tags .tg.on').textContent() === '결석' && await page.evaluate(() => document.querySelector('#tags').classList.contains('has')), '고른 알약만 진하게');
  await page.click('#inp'); await page.keyboard.type('중3 박하늘 병결입니다 @이은지'); await page.keyboard.press('Escape'); await page.click('#send');
  await page.waitForFunction(() => document.querySelector('#inp').value === '');
  const tsend = calls.filter(c => c[0] === 'send').pop();
  if (process.env.SHOT){ await page.screenshot({ path: path.join(process.env.SHOT, 'tags.png') });
    const pg = await ctx.newPage(); await pg.setViewportSize({ width: 390, height: 844 }); await pg.goto('http://127.0.0.1:' + PORT + '/messenger.html'); await pg.waitForSelector('#msgs .m'); await pg.click('#tags [data-tag="질문"]'); await pg.screenshot({ path: path.join(process.env.SHOT, 'tags-phone.png') }); await pg.close(); }
  ok(tsend[1].p_body === '[결석] 중3 박하늘 병결입니다 @이은지', '본문 앞에 [결석] (' + tsend[1].p_body + ')');
  const lastM = MSGS[MSGS.length - 1];
  const bb = page.locator('#m' + lastM.id + ' .bb');
  ok(await bb.locator('span.tg.c2').textContent() === '결석' && !(await bb.textContent()).includes('['), '대화에는 대괄호 없이 연핑크 알약');
  ok(await page.locator('#tags .tg.on').count() === 0, '보낸 뒤 알약은 풀림');
  ok(await page.locator('.pc[data-person="' + EUNJI + '"] .ctx span.tg.c2').count() >= 1, '업무 카드 할 일에도 알약');
  await page.click('#inp'); await page.keyboard.type('[모르는말] 그대로'); await page.click('#send');
  await page.waitForFunction(() => document.querySelector('#inp').value === '');
  ok((await page.locator('#m' + MSGS[MSGS.length - 1].id + ' .bb').textContent()).includes('[모르는말]'), '목록에 없는 대괄호는 글 그대로');
  // [퇴원] (2026-12-17 원장님) — 고르면 안내 줄, 클로슈 정리 글(첫 줄 '[퇴원 정리] 이름 · 학교') 아래 [퇴원 처리하기]
  await page.click('#tags [data-tag="퇴원"]'); await page.fill('#inp', '김민준 이번 주까지만 다녀요'); await page.dispatchEvent('#inp', 'input'); await sleep(200);
  ok(/클로슈가 마지막 등원일과 이달 수납할 주차/.test(await page.locator('#ahint').textContent()) && await page.locator('#ahint').isVisible(), '퇴원 알약 → 안내 줄');
  await page.click('#send'); await page.waitForFunction(() => document.querySelector('#inp').value === '');
  const lvSrc = MSGS[MSGS.length - 1];
  ok(lvSrc.body === '[퇴원] 김민준 이번 주까지만 다녀요' && (await page.locator('#m' + lvSrc.id + ' .bb span.tg.c9').textContent()) === '퇴원', '본문 앞에 [퇴원] · 대화에 퇴원 알약');
  const lvNote = addMsg(null, '[퇴원 정리] 김민준 · 서정중 · 2027 중등 3학년\n마지막 등원: 12/15 (화)\n퇴원 처리할까요?\n통통통에서는 따로 처리해야 합니다.');
  lvNote.author_name = '클로슈'; lvNote.bot = { kind: 'note', ai: true }; lvNote.reply_to = lvSrc.id;
  await page.waitForSelector('#m' + lvNote.id + ' a.bopt', { timeout: 15000 });
  const lvHref = await page.locator('#m' + lvNote.id + ' a.bopt').getAttribute('href');
  ok(lvHref.endsWith('superstar.html?leave=%EA%B9%80%EB%AF%BC%EC%A4%80&school=%EC%84%9C%EC%A0%95%EC%A4%91&msg=' + lvNote.id + '#out') && (await page.locator('#m' + lvNote.id + ' a.bopt').textContent()).includes('퇴원 처리하기'), '정리 글 아래 [퇴원 처리하기] — 아웃 슈스로 (' + lvHref + ')');
  STUDENTS[0].enrolled = '퇴원';   // 아웃 슈스에서 퇴원 처리를 마치면 버튼 대신 완료 안내(2026-12-17)
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.waitForSelector('#m' + lvNote.id + ' .bdone', { timeout: 8000 });
  ok((await page.locator('#m' + lvNote.id + ' .bdone').textContent()).includes('김민준 학생의 퇴원 처리가 완료되었습니다') && await page.locator('#m' + lvNote.id + ' a.bopt').count() === 0, '퇴원 처리 뒤 — 버튼 대신 완료 안내');
  STUDENTS[0].enrolled = 'Y';
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await sleep(500);
  await ctx.close();

  console.log('⑱ 확인했습니다 · @모두');
  const mA = addMsg(BOSS, '상담 일정 잡아 주세요 @고희주', [], ts()); addTask(mA, ME, '상담 일정 잡아 주세요');
  ({ ctx, page } = await open());
  await page.waitForSelector('#m' + mA.id);
  const ackBtn = page.locator('#m' + mA.id + ' [data-ack]');
  ok(await ackBtn.count() === 1 && (await ackBtn.textContent()) === '확인했습니다', '나를 부른 메시지 아래 [확인했습니다]');
  ok(await page.locator('#m' + m4.id + ' [data-ack]').count() === 0, '남을 부른 메시지엔 버튼 없음');
  const m1Ack = page.locator('.pc[data-person="' + ME + '"] [data-ack="' + TASKS.find(x => x.message_id === m1.id).id + '"]');
  ok(await m1Ack.count() === 1, '내 업무 카드 할 일에도 [확인]');
  await ackBtn.click();
  await page.waitForFunction(id => !document.querySelector('#m' + id + ' [data-ack]'), mA.id);
  const sc = calls.filter(c => c[0] === 'seen').pop();
  ok(sc && sc[1].p_id === TASKS.find(x => x.message_id === mA.id).id, 'msg_task_seen 호출');
  const tkTxt = await page.locator('#m' + mA.id + ' .tks').textContent();
  ok(tkTxt.includes('확인 '), '표시가 \'확인 hh:mm\'로 (' + tkTxt + ')');
  await page.waitForSelector('#cxback:not([hidden])', { timeout: 3000 }).catch(() => {});
  const cxm = (await page.locator('#cxmodes button:visible').allTextContents()).join(',');
  ok(await page.locator('#cxback').isVisible() && /완료/.test(cxm) && /미루기/.test(cxm) && /넘기기/.test(cxm) && /취소/.test(cxm), '[확인했습니다]를 누르면 업무 체크리스트 창(완료·미루기·넘기기·취소 — 진행 중은 열이 있는 DB에서) (' + cxm + ')');
  await page.click('#cxclose');
  await m1Ack.click();
  await page.waitForFunction(id => !document.querySelector('.pc [data-ack="' + id + '"]'), TASKS.find(x => x.message_id === m1.id).id);
  ok((await page.locator('.pc[data-person="' + ME + '"]').textContent()).includes('확인함'), '카드에서 확인 → \'확인함\'');
  await page.waitForSelector('#cxback:not([hidden])', { timeout: 3000 }).catch(() => {});
  ok(await page.locator('#cxback').isVisible(), '카드의 [확인]도 업무 체크리스트 창을 엶');
  await page.click('#cxclose');
  // @모두
  await page.click('#inp'); await page.keyboard.type('@모');
  await page.waitForSelector('#mention.on');
  ok((await page.locator('#mention button').first().textContent()).startsWith('모두'), '@ 목록 맨 위에 \'모두\'');
  await page.keyboard.press('Enter'); await page.keyboard.type('내일 시험지 배부합니다'); await page.click('#send');
  await page.waitForFunction(() => document.querySelector('#inp').value === '');
  const as = calls.filter(c => c[0] === 'send').pop();
  ok(as[1].p_body === '@모두 내일 시험지 배부합니다' && as[1].p_mentions.length === MEMBERS.length - 1 && !as[1].p_mentions.includes(ME), '@모두 → 나 빼고 모두 (' + as[1].p_mentions.length + '명)');
  const allId = MSGS[MSGS.length - 1].id;
  ok(await page.locator('#m' + allId + ' .bb .at').textContent() === '@모두', '@모두 강조');
  ok(await page.locator('#m' + allId + ' .tk').count() === 3, '3명이면 사람마다 표시');
  // @조교 · @선생님 (202610200007)
  await page.click('#inp'); await page.keyboard.type('@조');
  await page.waitForSelector('#mention.on');
  const astN = MEMBERS.filter(m => m.role === 'assistant' && m.user_id !== ME).length;
  ok((await page.locator('#mention button').first().textContent()).includes('조교 모두 · 나 빼고 ' + astN + '명'), '@ 목록에 \'조교 모두\' (' + (await page.locator('#mention button').first().textContent()) + ')');
  await page.keyboard.press('Enter'); await page.keyboard.type('복사기 정리해 주세요'); await page.click('#send');
  await page.waitForFunction(() => document.querySelector('#inp').value === '');
  const sGa = calls.filter(c => c[0] === 'send').pop();
  const astIds = MEMBERS.filter(m => m.role === 'assistant' && m.user_id !== ME).map(m => m.user_id).sort();
  ok(sGa[1].p_body === '@조교 복사기 정리해 주세요' && JSON.stringify([...sGa[1].p_mentions].sort()) === JSON.stringify(astIds), '@조교 → 나 빼고 조교만 (' + sGa[1].p_mentions.length + '명) ' + JSON.stringify(sGa[1].p_body));
  await page.click('#inp'); await page.keyboard.type('@선');
  await page.waitForSelector('#mention.on');
  ok((await page.locator('#mention button').first().textContent()).includes('선생님 모두'), '@ 목록에 \'선생님 모두\'');
  await page.keyboard.press('Enter'); await page.keyboard.type('회의록 확인 부탁드립니다'); await page.click('#send');
  await page.waitForFunction(() => document.querySelector('#inp').value === '');
  const sGt = calls.filter(c => c[0] === 'send').pop();
  const tchIds = MEMBERS.filter(m => (m.role === 'teacher' || m.role === 'admin') && m.user_id !== ME).map(m => m.user_id).sort();
  ok(sGt[1].p_body === '@선생님 회의록 확인 부탁드립니다' && JSON.stringify([...sGt[1].p_mentions].sort()) === JSON.stringify(tchIds), '@선생님 → 선생님·원장님 (' + sGt[1].p_mentions.length + '명)');
  const stId = MSGS[MSGS.length - 1].id;
  ok(await page.locator('#m' + stId + ' .bb .at').textContent() === '@선생님', '@선생님 강조');
  ok(TASKS.filter(k => k.message_id === stId).every(k => k.ack_only), '@선생님 할 일은 확인만');
  // 6명 넘는 @모두 — 접어서 '확인 n / m'
  const many = addMsg(BOSS, '@모두 회의합니다', [], ts());
  const extra = ['55555555-5555-5555-5555-55555555555', '66666666-6666-6666-6666-66666666666'];
  [ME, EUNJI, '44444444-4444-4444-4444-444444444444'].concat([1,2,3].map(i => 'x' + i)).forEach((id, i) => { NAME[id] = NAME[id] || ('선생' + i); const k = addTask(many, id, '회의합니다'); k.ack_only = true; if (i === 1){ k.status = '완료'; k.seen_at = ts(); k.done_at = ts(); } });
  await page.waitForSelector('#m' + many.id + ' .tk.sum', { timeout: 7000 });
  ok((await page.locator('#m' + many.id + ' .tk.sum').textContent()).includes('모두 · 확인 1 / 6'), '여러 명은 \'모두 · 확인 1 / 6\' 한 줄');
  await page.click('#m' + many.id + ' .tk.sum');
  ok(await page.locator('#m' + many.id + ' .tk').count() === 7, '누르면 사람마다 펼침');
  if (process.env.SHOT) await page.screenshot({ path: path.join(process.env.SHOT, 'ack.png') });
  await page.click('#m' + many.id + ' [data-ack]');
  await page.waitForFunction(id => (document.querySelector('#m' + id + ' .tk.sum') || {}).textContent.includes('확인 2 / 6'), many.id);
  ok(TASKS.filter(k => k.message_id === many.id && k.assignee === ME)[0].status === '완료', '@모두는 확인하면 완료');
  await sleep(700);
  ok(await page.locator('#cxback').isHidden(), '확인만 하면 끝인 일(@모두)은 창을 열지 않음');
  await ctx.close();

  console.log('⑲ 찾기 · 꼬리표로 모아 보기');
  addMsg(BOSS, '[결석] 중3 이하늘 병결', [], ts()); addMsg(EUNJI, '[지각] 고1 박하늘 10분 지각', [], ts()); addMsg(BOSS, '하늘반 시간표 바뀜', [], ts());
  ({ ctx, page } = await open());
  await page.waitForSelector('#m' + m3.id);
  ok(await page.locator('#find').isHidden(), '처음엔 찾기 줄 숨김');
  await page.click('#findBtn');
  ok(await page.locator('#find').isVisible() && await page.evaluate(() => document.activeElement.id === 'fq'), '돋보기 → 찾기 줄·입력칸에 초점');
  await page.fill('#fq', '하늘');
  await page.waitForSelector('#results .ritem');
  ok(await page.locator('#msgs').isHidden(), '결과를 보는 동안 대화는 숨김');
  ok(await page.locator('#results .ritem').count() === 4 && (await page.locator('#results .ritem mark').first().textContent()) === '하늘', '\'하늘\' 4개 · 글자 강조');
  await page.click('#ftags [data-ftag="결석"]');
  await page.waitForFunction(() => document.querySelectorAll('#results .ritem').length === 2);
  ok((await page.locator('#results .rsum').textContent()).includes('[결석]'), '꼬리표 + 검색어 함께 (결석·하늘 → 2개)');
  await page.fill('#fq', '');
  await page.waitForFunction(() => /\[결석\] —/.test(document.querySelector('#results .rsum').textContent));
  const absN = MSGS.filter(m => !m.deleted_at && /^\[결석\]/.test(m.body)).length;
  ok(await page.locator('#results .ritem').count() === absN && await page.locator('#results .ritem span.tg.c2').count() === absN, '[결석]만 모아 보기 (' + absN + '개)');
  const hit = MSGS.filter(m => /^\[결석\] 중3 이하늘/.test(m.body))[0];
  await page.click('#results [data-hit="' + hit.id + '"]');
  await page.waitForFunction(id => document.querySelector('#m' + id + '.flash'), hit.id);
  ok(await page.locator('#find').isHidden() && await page.locator('#msgs').isVisible(), '결과를 누르면 찾기를 닫고 그 메시지로');
  await page.click('#findBtn'); await page.fill('#fq', '없는말없는말');
  await page.waitForFunction(() => (document.querySelector('#results .rsum') || {}).textContent && document.querySelector('#results .rsum').textContent.includes('없습니다'));
  ok(true, '없으면 \'찾은 메시지가 없습니다\'');
  await page.keyboard.press('Escape');
  ok(await page.locator('#find').isHidden() && await page.locator('#msgs').isVisible(), 'Esc로 닫으면 대화로');

  console.log('⑳ 답장');
  await page.locator('#m' + hit.id).hover();
  await page.click('#m' + hit.id + ' [data-reply]');
  ok(await page.locator('#rbar').isVisible() && (await page.locator('#rtext').textContent()).includes('이수경에게 답장') && (await page.locator('#rtext').textContent()).includes('결석중3 이하늘') && await page.locator('#rtext span.tg.c2').count() === 1, '[답장] → 입력칸 위 \'이수경에게 답장 · 원문\'');
  await page.keyboard.type('보충 일정 잡았습니다'); await page.click('#send');
  await page.waitForFunction(() => document.querySelector('#inp').value === '');
  const rsd = calls.filter(c => c[0] === 'send').pop();
  ok(rsd[1].p_reply === hit.id, 'msg_send p_reply = 원글');
  ok(await page.locator('#rbar').isHidden(), '보내면 답장 줄 사라짐');
  const rid = MSGS[MSGS.length - 1].id;
  ok((await page.locator('#m' + rid + ' .quote').textContent()).includes('이수경') && (await page.locator('#m' + rid + ' .quote').textContent()).includes('중3 이하늘'), '답장 위에 원글 인용');
  await page.click('#m' + rid + ' .quote');
  await page.waitForFunction(id => document.querySelector('#m' + id + '.flash'), hit.id);
  ok(true, '인용을 누르면 원글로');
  await page.locator('#m' + m3.id).hover(); await page.click('#m' + m3.id + ' [data-reply]'); await page.click('#rcancel');
  ok(await page.locator('#rbar').isHidden(), '[취소]로 답장 그만두기');
  const sends = calls.filter(c => c[0] === 'send').length;
  await page.click('#inp'); await page.keyboard.type('그냥 글'); await page.click('#send');
  await page.waitForFunction(n => true, sends); await sleep(300);
  ok(!('p_reply' in calls.filter(c => c[0] === 'send').pop()[1]), '답장이 아니면 p_reply 안 보냄(0006 전 DB와 호환)');
  // 불러오지 않은 원글
  const far = MSGS[0];
  const rep2 = addMsg(BOSS, '예전 글에 답합니다', [], ts()); rep2.reply_to = far.id;
  await page.waitForSelector('#m' + rep2.id + ' .quote', { timeout: 7000 });
  await page.waitForFunction(id => !document.querySelector('#m' + id + ' .quote').textContent.includes('이전 메시지'), rep2.id, { timeout: 5000 }).catch(() => {});
  ok((await page.locator('#m' + rep2.id + ' .quote').textContent()).includes(far.author_name), '원글이 화면에 없어도 받아 와 인용 (' + (await page.locator('#m' + rep2.id + ' .quote').textContent()) + ')');
  far.body = ''; far.deleted_at = ts(); far.updated_at = ts();   // 다른 창에서 원글을 지움
  await page.waitForFunction(id => document.querySelector('#m' + id + ' .quote').textContent.includes('삭제된 메시지'), rep2.id, { timeout: 7000 }).catch(() => {});
  ok((await page.locator('#m' + rep2.id + ' .quote').textContent()).includes('삭제된 메시지'), '화면 밖 원글을 지우면 인용도 \'삭제된 메시지\'로');
  if (process.env.SHOT){ await page.screenshot({ path: path.join(process.env.SHOT, 'reply.png') }); await page.click('#findBtn'); await page.click('#ftags [data-ftag="결석"]'); await page.waitForSelector('#results .ritem'); await page.screenshot({ path: path.join(process.env.SHOT, 'find.png') });
    const pg = await ctx.newPage(); await pg.setViewportSize({ width: 390, height: 844 }); await pg.goto('http://127.0.0.1:' + PORT + '/messenger.html'); await pg.waitForSelector('#msgs .m'); await pg.click('#findBtn'); await pg.fill('#fq', '하늘'); await pg.waitForSelector('#results .ritem'); await pg.screenshot({ path: path.join(process.env.SHOT, 'find-phone.png') }); await pg.close(); }
  await ctx.close();

  console.log('⑳-2 답장 열이 없는 DB(0006 전)');
  const keep = MSGS.map(m => { const r = m.reply_to; delete m.reply_to; return r; });
  ({ ctx, page } = await open());
  await page.waitForSelector('#m' + m3.id);
  ok(await page.locator('[data-reply]').count() === 0, '답장 버튼을 숨김');
  await ctx.close();
  MSGS.forEach((m, i) => { m.reply_to = keep[i]; });

  console.log('⑯ 출근·퇴근');
  PRESENCE[BOSS] = { user_id: BOSS, name: '이수경', loc: '본원', is_on: true, changed_at: ago(0.05) };   // 방금 센터만 바꿈
  PLOGS.push({ id: 900, user_id: BOSS, is_on: true, at: ago(Math.min(1, (Date.now() - Date.parse(new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10) + 'T00:00:00+09:00')) / 3600e3 / 2)) }, { id: 901, user_id: BOSS, is_on: true, at: ago(0.05) });
  PRESENCE[EUNJI] = { user_id: EUNJI, name: '이은지', loc: '화정센터', is_on: true, changed_at: ago(30) };   // 어제 출근 — 오늘은 OFF
  ({ ctx, page } = await open());
  await page.waitForSelector('#m' + m3.id);
  await page.waitForSelector('#staffList [data-sw="me"]');
  ok(await page.evaluate(myLocIs, ''), '처음엔 내 스위치가 꺼짐(퇴근)');
  const pres0 = await page.locator('#staffList').textContent();
  ok(pres0.includes('본원') && pres0.includes('이수경') && !pres0.includes('이은지'), '오늘의 슈국에 센터별 출근자 (어제 출근은 OFF — 목록에 없음)');
  ok((await page.locator('#presListBtn').textContent()) === '출근 1 / 2', '출근 인원 (' + (await page.locator('#presListBtn').textContent()) + ')');
  ok(await page.locator('.pc[data-person="' + EUNJI + '"] .psub').textContent() === '오늘 일정 없음', '업무 카드 머리에 \'오늘 일정 없음\'');
  await page.click('#staffList [data-sw="me"]');
  ok(await page.locator('#presMenu').isVisible() && await page.locator('#presMenu [data-out]').isHidden(), '센터를 모를 때 스위치 → 센터 고르기 창 (출근 전엔 퇴근 없음)');
  await page.click('#presMenu [data-loc="화정센터"]');
  await page.waitForFunction(myLocIs, '화정센터');
  const pc = calls.filter(c => c[0] === 'pres').pop();
  ok(pc && pc[1].p_loc === '화정센터' && pc[1].p_on === true, 'msg_presence_set(화정센터, 출근)');
  ok((await page.locator('#staffList .cc[data-loc="화정센터"]').textContent()).includes('고희주'), '화정센터 카드에 내 이름');
  ok((await page.locator('.pc[data-person="' + ME + '"] .psub.on').textContent()).startsWith('화정센터 · '), '내 업무 카드 머리에 화정센터 · 근무 중');
  await presOut(page);
  await page.waitForFunction(myLocIs, '');
  ok(calls.filter(c => c[0] === 'pres').pop()[1].p_on === false, '퇴근 → msg_presence_set(퇴근)');
  PRESENCE[EUNJI] = { user_id: EUNJI, name: '이은지', loc: '정리정독', is_on: true, changed_at: NOWISO() };
  await page.waitForFunction(() => !!document.querySelector('#staffList .cc[data-loc="정리정독"] .pr'), null, { timeout: 7000 }).catch(() => {});
  ok((await page.locator('#staffList .cc[data-loc="정리정독"]').textContent()).includes('이은지'), '다른 사람 출근이 3초 안팎에 보임');
  // 자정을 넘기면(서버 줄은 그대로) 어제 출근이 OFF로 바뀐다
  await page.evaluate(() => { const D = Date, off = 86400e3; window.Date = class extends D { constructor(...a){ super(...(a.length ? a : [D.now() + off])); } static now(){ return D.now() + off; } }; });
  await page.waitForFunction(() => !document.querySelector('#staffList .cc[data-loc="정리정독"] .pr'), null, { timeout: 7000 }).catch(() => {});
  ok(await page.locator('#staffList .cc[data-loc="정리정독"] .pr').count() === 0, '자정이 지나면 열어 둔 화면도 OFF로 바뀜');
  await page.evaluate(() => { window.Date = Object.getPrototypeOf(window.Date); });
  await page.waitForFunction(() => !!document.querySelector('#staffList .cc[data-loc="정리정독"] .pr'), null, { timeout: 7000 }).catch(() => {});
  await page.click('#inp'); await page.keyboard.type('@이은');
  await page.waitForSelector('#mention.on');
  ok((await page.locator('#mention').textContent()).includes('정리정독 ON'), '@ 목록에 출근 상태');
  await page.keyboard.press('Escape'); await page.fill('#inp', '');
  // 출근 현황 목록
  ok((await page.locator('#presListBtn').textContent()) === '출근 2 / 3', '오늘의 슈국 머리에 \'출근 2 / 3\' (' + (await page.locator('#presListBtn').textContent()) + ')');
  await page.click('#presListBtn');
  await page.waitForSelector('#plback:not([hidden])');
  const pl = await page.locator('#plbody').textContent();
  ok(/본원.*1명.*이수경.*출근/.test(pl) && /정리정독.*1명.*이은지.*출근/.test(pl), '센터별 출근자와 출근 시각');
  const bossFirst = PLOGS.find(x => x.id === 900).at;
  const hmK = iso => { const d = new Date(Date.parse(iso) + 9 * 3600e3), h = d.getUTCHours(), m = d.getUTCMinutes(); return (h < 12 ? '오전 ' : '오후 ') + ((h % 12) || 12) + ':' + (m < 10 ? '0' : '') + m; };
  await page.waitForFunction(t => document.querySelector('#plbody').textContent.includes(t), '출근 ' + hmK(bossFirst), { timeout: 5000 }).catch(() => {});
  ok((await page.locator('#plbody').textContent()).includes('출근 ' + hmK(bossFirst)), '센터만 바꿔도 처음 출근 시각 (' + hmK(bossFirst) + ')');
  ok(/오늘 퇴근.*1명.*고희주.*화정센터 · 퇴근/.test(pl), '오늘 퇴근한 사람은 퇴근 시각과 함께');
  ok(/오늘 출근 기록 없음.*1명.*김지원/.test(pl), '오늘 기록 없는 사람');
  ok((await page.locator('#pltitle').textContent()).includes('2명'), '제목에 출근 인원');
  if (process.env.SHOT) await page.screenshot({ path: path.join(process.env.SHOT, 'pres-list.png') });
  // 휴대폰에서도 내 줄이 보여야 한다(예전엔 '.me' 클래스라 휴대폰에서 숨겨졌다)
  await page.click('#plclose');
  workClip = true;
  await presIn(page, '본원');
  await page.waitForFunction(myLocIs, '본원');
  await page.waitForSelector('#wnback:not([hidden])');
  ok((await page.locator('#wnTitle').textContent()) === '16:00부터 근무' && (await page.locator('#wnText').textContent()).includes('16:00부터 기록됩니다'), '근무표 시작보다 일찍 출근 → \'16:00부터 근무\' 안내 창');
  ok(await page.evaluate(() => document.activeElement && document.activeElement.id === 'wnOk'), '안내 창의 [확인]에 초점');
  await page.click('#wnOk');
  ok(await page.locator('#wnback').isHidden(), '[확인]을 누르면 닫힘');
  workClip = false;
  // 30분 넘게 이른 출근 → '초과근무인가요?' [네]
  workAsk = true;
  await presIn(page, '정리정독');
  await page.waitForSelector('#wnback:not([hidden])');
  ok((await page.locator('#wnTitle').textContent()) === '초과근무인가요?' && (await page.locator('#wnText').textContent()).includes('15:10') && (await page.locator('#wnText').textContent()).includes('50분 이릅니다'), '50분 일찍 출근 → \'초과근무인가요?\'');
  ok((await page.locator('#wnYes').textContent()) === '네, 초과근무예요 — 15:10부터' && (await page.locator('#wnOk').textContent()) === '아니요 — 16:00부터 기록', '버튼 두 개 — 네(15:10부터)·아니요(16:00부터)');
  await page.click('#wnYes');
  await sleep(200);
  const ot1 = calls.filter(c => c[0] === 'ot').pop();
  ok(ot1 && ot1[1].p_id === 5 && ot1[1].p_kind === 'in' && ot1[1].p_yes === true, '[네] → work_overtime(이른 출근, 네)');
  await page.waitForFunction(() => document.querySelector('#status').textContent.includes('승인'));
  ok((await page.locator('#status').textContent()).includes('박언호 대표님이 승인하면'), '조교는 승인 요청 안내');
  await page.waitForFunction(() => true); await sleep(300);
  ok(calls.some(c => c[0] === 'fn' && c[1].action === 'send' && c[1].message_id === 91), '승인 요청 글 휴대폰 알림(msg-push)');
  // 80분 늦은 퇴근 → [아니요]는 근무표 끝까지(서버 기본값) — 요청 없이 닫힘
  const nOt = calls.filter(c => c[0] === 'ot').length;
  await presOut(page);
  await page.waitForSelector('#wnback:not([hidden])');
  ok((await page.locator('#wnText').textContent()).includes('1시간 20분 늦습니다') && (await page.locator('#wnOk').textContent()) === '아니요 — 22:00까지 기록', '늦은 퇴근 → 1시간 20분 늦습니다 · 아니요(22:00까지)');
  await page.click('#wnOk');
  ok(await page.locator('#wnback').isHidden() && calls.filter(c => c[0] === 'ot').length === nOt, '[아니요]는 근무표 끝까지 — 따로 저장하지 않음');
  workAsk = false;
  await presIn(page, '본원');
  await page.waitForFunction(myLocIs, '본원');
  // 60분 일찍 퇴근 → '조기퇴근인가요?' [아니요, 잘못 눌렀어요] = 퇴근 취소
  workEarly = true;
  await presOut(page);
  await page.waitForSelector('#wnback:not([hidden])');
  ok((await page.locator('#wnTitle').textContent()) === '조기퇴근인가요?' && (await page.locator('#wnText').textContent()).includes('지금 퇴근(21:00)이 1시간 이릅니다'), '60분 일찍 퇴근 → \'조기퇴근인가요?\'');
  ok((await page.locator('#wnYes').textContent()) === '네, 조기퇴근이에요 — 21:00까지 기록' && (await page.locator('#wnOk').textContent()) === '아니요, 잘못 눌렀어요 — 퇴근 취소', '버튼 두 개 — 조기퇴근·퇴근 취소');
  ok((await page.locator('#wnText').textContent()).includes('박언호 대표님께 조기퇴근 확인 요청이 갔어요') && await page.locator('#wnNote').isVisible(), '확인 요청 안내 + 사유 칸');
  await sleep(200);
  ok(calls.some(c => c[0] === 'fn' && c[1].action === 'send' && c[1].message_id === 92), '조기퇴근 확인 요청 글 휴대폰 알림');
  await page.click('#wnOk');
  await page.waitForFunction(myLocIs, '본원');
  const e1 = calls.filter(c => c[0] === 'early').pop();
  ok(e1 && e1[1].p_id === 7 && e1[1].p_yes === false && (await page.locator('#status').textContent()).includes('퇴근을 취소했습니다'), '[아니요] → work_early(취소) · 다시 \'본원 출근\'');
  await presOut(page);
  await page.waitForSelector('#wnback:not([hidden])');
  await page.fill('#wnNote', '병원 진료');
  await page.click('#wnYes');
  await sleep(200);
  const e2 = calls.filter(c => c[0] === 'early').pop();
  ok(e2 && e2[1].p_yes === true && e2[1].p_note === '병원 진료' && await page.locator('#wnback').isHidden(), '[네] + 사유 → work_early(조기퇴근, 병원 진료)');
  ok((await page.locator('#status').textContent()).includes('박언호 대표님이 확인해요'), '대표님 확인 안내');
  workEarly = false;
  await presIn(page, '본원');
  await page.waitForFunction(myLocIs, '본원');
  await page.setViewportSize({ width: 390, height: 844 });
  if ((await page.locator('#plback').isHidden())) await page.click('#presListBtn');
  await page.waitForFunction(() => [...document.querySelectorAll('#plbody .plrow')].some(r => r.textContent.includes('고희주') && r.offsetHeight > 0), null, { timeout: 5000 }).catch(() => {});
  ok(await page.evaluate(() => [...document.querySelectorAll('#plbody .plrow')].some(r => r.textContent.includes('고희주') && r.offsetHeight > 0)), '휴대폰에서도 내 출근 줄이 보임');
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.click('#plclose');
  await presIn(page, '화정센터');
  await page.waitForFunction(myLocIs, '화정센터');
  if ((await page.locator('#plback').isHidden())) await page.click('#presListBtn');
  await page.keyboard.press('Escape');
  ok(await page.locator('#plback').isHidden(), 'Esc로 닫힘');
  await page.click('#presListBtn');
  ok(await page.locator('#plback').isVisible(), '출근 수를 다시 누르면 열림');
  await page.click('#plclose');
  await ctx.close();
  noPres = true;
  ({ ctx, page } = await open());
  await page.waitForSelector('#m' + m3.id); await sleep(500);
  ok(await page.locator('#staffList .sw').count() === 0 && await page.locator('#presListBtn').isHidden(), '표가 없으면(마이그레이션 전) 출근 기능(스위치·출근 수)만 숨김');
  await ctx.close();
  noPres = false;

  console.log('㉑ 할 일 취소 + 사유 (2026-10-20 원장님)');
  ({ ctx, page } = await open());
  await page.waitForSelector('#m' + m3.id);
  const tq = TASKS.find(x => x.message_id === m5.id);   // 이수경 → 나 (m1은 앞 검사에서 지워짐)
  const myCard = page.locator('.pc[data-person="' + ME + '"]');
  ok(await myCard.locator('[data-cx="' + tq.id + '"]').count() === 1, '내가 맡은 할 일에 [취소]');
  const jwTask = TASKS.find(x => x.message_id === m4.id);
  ok(await page.locator('[data-cx="' + jwTask.id + '"]').count() === 0, '남끼리의 할 일엔 [취소] 없음');
  const allMine = TASKS.find(x => x.ack_only && x.assignee === ME && x.requester !== ME);
  if (allMine) ok(await page.locator('[data-cx="' + allMine.id + '"]').count() === 0, '@모두로 받은 할 일은 스스로 취소 못 함');
  await myCard.locator('[data-cx="' + tq.id + '"]').click();
  ok(await page.locator('#cxmodes [data-mode="defer"]').isVisible() && await page.locator('#cxmodes [data-mode="deleg"]').isVisible(), '관리 창: 미루기·넘기기·취소');
  await page.click('#cxmodes [data-mode="cancel"]');
  ok(await page.locator('#cxback').isVisible() && (await page.locator('#cxtask').textContent()).includes('시험지'), '취소 창에 그 할 일');
  await page.click('#cxok');
  ok(!calls.some(c => c[0] === 'cancel') && await page.locator('#cxback').isVisible(), '사유 없이는 보내지 않음');
  await page.locator('#cxq button', { hasText: '상황이 바뀌어' }).click();
  ok((await page.inputValue('#cxin')) === '상황이 바뀌어 필요 없음', '빠른 사유 고르기');
  if (process.env.SHOT) await page.screenshot({ path: path.join(process.env.SHOT, 'cancel-dialog.png') });
  await page.fill('#cxin', '퇴원 철회 — 처리할 것 없음');
  await page.click('#cxok');
  await page.waitForFunction(() => document.querySelector('#cxback').hidden);
  const cc = calls.filter(c => c[0] === 'cancel').pop();
  ok(cc && cc[1].p_id === tq.id && cc[1].p_reason === '퇴원 철회 — 처리할 것 없음', 'msg_task_cancel(id, 사유)');
  const xr = myCard.locator('.ci.x');
  if (process.env.SHOT) await page.screenshot({ path: path.join(process.env.SHOT, 'cancel.png') });
  ok(await xr.count() === 1 && (await xr.textContent()).includes('사유: 퇴원 철회'), '카드에 취소 줄과 사유');
  ok((await page.locator('#m' + m5.id + ' .tk.cx').textContent()).includes('취소'), '메시지 아래 표시도 취소');
  await xr.locator('[data-uncx]').click();
  await page.waitForFunction(id => !document.querySelector('.ci.x') && document.querySelector('[data-cx="' + id + '"]'), tq.id);
  ok(calls.filter(c => c[0] === 'cancel').pop()[1].p_undo === true, '[되돌리기] → 다시 할 일');
  // 메시지를 지워도 취소 기록은 남고 되돌리기는 없다 (Codex 검토)
  const t2 = TASKS.find(x => x.message_id === m2.id);
  await showTask(page, '[data-cx="' + t2.id + '"]'); await page.locator('[data-cx="' + t2.id + '"]').click();
  await page.click('#cxmodes [data-mode="cancel"]');
  await page.fill('#cxin', '학부모님이 등원 문의 철회');
  await page.click('#cxok');
  await page.waitForFunction(() => document.querySelector('#cxback').hidden);
  await page.hover('#m' + m2.id);
  await page.click('#m' + m2.id + ' [data-del]');
  await page.waitForSelector('#m' + m2.id + ' .bb.del');
  const ex = page.locator('.pc[data-person="' + EUNJI + '"] .ci.x');
  ok(await ex.count() === 1 && (await ex.textContent()).includes('등원 문의 철회'), '메시지를 지워도 취소 기록은 카드에 남음');
  ok(await ex.locator('[data-uncx]').count() === 0, '지운 메시지의 취소는 되돌리기 없음');
  await ctx.close();

  console.log('㉒ 넘기기 · 미루기 (2026-10-20 원장님)');
  ({ ctx, page } = await open());
  await page.waitForSelector('#m' + m3.id);
  const m6 = addMsg(BOSS, '교재 주문해 주세요 @고희주', [], ts());
  const t6 = addTask(m6, ME, '교재 주문해 주세요', m6.created_at);
  await page.waitForSelector('[data-cx="' + t6.id + '"]', { timeout: 7000, state: 'attached' });
  await showTask(page, '[data-cx="' + t6.id + '"]'); await page.click('[data-cx="' + t6.id + '"]');
  ok(await page.locator('#cxmodes [data-mode="done"]').evaluate(e => e.classList.contains('on')) && (await page.locator('#cxtitle').textContent()) === '업무 체크리스트', '창 이름 업무 체크리스트 · 완료부터');
  await page.click('#cxmodes [data-mode="defer"]');
  await page.click('#dfq [data-q="tmr"]');
  await page.fill('#dfNote', '내일 수업 끝나고');
  if (process.env.SHOT) await page.screenshot({ path: path.join(process.env.SHOT, 'defer-dialog.png') });
  await page.click('#dfok');
  await page.waitForFunction(() => document.querySelector('#cxback').hidden);
  const df = calls.filter(c => c[0] === 'defer').pop();
  const kd2 = new Date(Date.now() + 9 * 3600e3 + 86400e3).toISOString().slice(0, 10);
  ok(df && df[1].p_id === t6.id && df[1].p_until === new Date(kd2 + 'T15:00:00+09:00').toISOString() && df[1].p_note === '내일 수업 끝나고', 'msg_task_defer(내일 오후 3시, 메모)');
  const row6 = page.locator('.pc[data-person="' + ME + '"] .ci', { hasText: '교재 주문' });
  const r6 = await row6.textContent();
  ok(/미룸 · \d+\/\d+ \(.\) 오후 3:00까지 — 내일 수업 끝나고/.test(r6), '카드에 \'○○까지\' 표시 (' + r6.replace(/\s+/g, ' ') + ')');
  ok(r6.includes('까지 미룸'), '미룸 기록 리스트');
  if (process.env.SHOT) await page.screenshot({ path: path.join(process.env.SHOT, 'defer-card.png') });
  // 약속 시각이 지나면 빨갛게
  t6.due_at = ago(0.1); t6.updated_at = ts();
  await page.waitForFunction(id => (document.querySelector('[data-cx="' + id + '"]') || {}).closest && document.querySelector('[data-cx="' + id + '"]').closest('.ci').querySelector('.due.over'), t6.id, { timeout: 7000 }).catch(() => {});
  ok((await row6.locator('.due.over').count()) === 1 && (await row6.textContent()).includes('약속 지남'), '약속 시각이 지나면 \'약속 지남\'(빨강)');
  // 넘기기
  await showTask(page, '[data-cx="' + t6.id + '"]'); await page.click('[data-cx="' + t6.id + '"]');
  await page.click('#cxmodes [data-mode="deleg"]');
  ok(!(await page.locator('#dgTo option[value="' + ME + '"]').count()), '넘길 사람 목록에 지금 맡은 사람(나)은 없음');
  if (process.env.SHOT) await page.screenshot({ path: path.join(process.env.SHOT, 'deleg-dialog.png') });
  await page.click('#dgok');
  ok(!calls.some(c => c[0] === 'deleg'), '사람을 안 고르면 보내지 않음');
  await page.selectOption('#dgTo', EUNJI);
  await page.fill('#dgNote', '오늘 센터 못 가요');
  await page.click('#dgok');
  await page.waitForFunction(() => document.querySelector('#cxback').hidden);
  const dg = calls.filter(c => c[0] === 'deleg').pop();
  ok(dg && dg[1].p_id === t6.id && dg[1].p_to === EUNJI && dg[1].p_note === '오늘 센터 못 가요', 'msg_task_delegate(이은지, 전달할 말)');
  await page.waitForFunction(() => true); await sleep(300);
  ok(calls.some(c => c[0] === 'fn' && c[1].action === 'hand' && c[1].task_id === t6.id), '넘겨받은 사람 휴대폰 알림 요청(hand)');
  const ecard = await page.locator('.pc[data-person="' + EUNJI + '"]').textContent();
  ok(ecard.includes('교재 주문') && ecard.includes('고희주 → 이은지 넘김 — 오늘 센터 못 가요'), '이은지 카드로 옮겨지고 넘김 기록');
  ok(!(await page.locator('.pc[data-person="' + ME + '"]').textContent()).includes('교재 주문'), '내 카드에서는 빠짐');
  ok((await page.locator('#m' + m6.id + ' .tk').textContent()).includes('이은지'), '메시지 아래 표시도 이은지');
  // 남이 맡은 일(내가 맡기지 않음)엔 관리 없음, @모두 받은 일엔 넘기기 없음
  const jw4 = TASKS.find(x => x.message_id === m4.id);
  ok(await page.locator('[data-cx="' + jw4.id + '"]').count() === 0, '상관없는 할 일엔 [관리] 없음');
  await ctx.close();

  console.log('㉓ 불러오지 않은 메시지의 취소 줄 (Codex 검토)');
  const old1 = addTask(m1, ME, '지운 옛 메시지 할 일', NOWISO()); Object.assign(old1, { status: '취소', cancel_reason: '옛 사유', done_by_name: '고희주', done_at: NOWISO(), updated_at: ts() });
  const old3 = addTask(m3, ME, '살아 있는 옛 메시지 할 일', NOWISO()); Object.assign(old3, { status: '취소', cancel_reason: '옛 사유2', done_by_name: '고희주', done_at: NOWISO(), updated_at: ts() });
  for (let i = 0; i < 85; i++) addMsg(EUNJI, '밀어내기 ' + i, [], ts());   // 원문이 처음 80개 밖으로
  ({ ctx, page } = await open());
  await page.waitForSelector('#msgs .m');
  ok(!(await page.locator('#m' + m1.id).count()) && !(await page.locator('#m' + m3.id).count()), '두 원문 모두 화면 밖(불러오지 않음) (' + (await page.locator('#m' + m1.id).count()) + (await page.locator('#m' + m3.id).count()) + '·' + MSGS.length + ')');
  await page.waitForFunction(id => document.querySelector('[data-uncx="' + id + '"]'), old3.id, { timeout: 5000 }).catch(() => {});
  ok(await page.locator('[data-uncx="' + old3.id + '"]').count() === 1, '지우지 않은 원문이면 받아 온 뒤 [되돌리기]');
  ok(await page.locator('[data-uncx="' + old1.id + '"]').count() === 0 && (await page.locator('.pc[data-person="' + ME + '"]').textContent()).includes('옛 사유'), '지운 원문이면 취소 줄만, [되돌리기] 없음');
  await ctx.close();

  console.log('㉔ 결석·지각·이동 = 담당 선생님 확인 (2026-10-20 원장님)');
  ({ ctx, page } = await open());
  await page.waitForSelector('#msgs .m');
  const sendAtt = async (tag, text) => {
    await page.click('#tags [data-tag="' + tag + '"]');
    await page.fill('#inp', text); await page.dispatchEvent('#inp', 'input');
    await page.waitForFunction(() => !document.querySelector('#ahint').hidden && !/찾는 중/.test(document.querySelector('#ahint').textContent), null, { timeout: 5000 }).catch(() => {});
    return (await page.locator('#ahint').textContent());
  };
  let hint = await sendAtt('결석', '중3 김민준이 병결입니다');
  ok(/이은지 선생님께 \[결석\] 확인 요청이 갑니다 \(김민준\)/.test(hint), '학생 이름으로 담당 선생님 안내 (' + hint + ')');
  await page.click('#send');
  await page.waitForFunction(() => document.querySelector('#inp').value === '');
  let sa = calls.filter(c => c[0] === 'send').pop();
  ok(sa[1].p_body === '[결석] 중3 김민준이 병결입니다' && JSON.stringify(sa[1].p_mentions) === JSON.stringify([EUNJI]), '@ 없이도 담당 선생님에게 (p_mentions = 이은지)');
  const at1 = TASKS.filter(x => x.message_id === MSGS[MSGS.length - 1].id);
  ok(at1.length === 1 && at1[0].ack_only, '확인만 하면 끝나는 할 일');
  ok(await page.locator('#ahint').isHidden(), '보낸 뒤 안내 줄 닫힘');
  hint = await sendAtt('지각', '고1 이준 10분 지각');
  ok(/가리지 못했습니다/.test(hint), '같은 이름(이준A·이준B) 담당이 다르면 못 가림 안내');
  await page.fill('#inp', ''); await page.click('#tags [data-tag="지각"]');
  hint = await sendAtt('이동', '고은비 금→토 이동');
  ok(/내 담당 학생이라/.test(hint), '내 담당 학생이면 업무 목록에 안 올린다는 안내');
  await page.click('#send');
  await page.waitForFunction(() => document.querySelector('#inp').value === '');
  sa = calls.filter(c => c[0] === 'send').pop();
  ok(sa[1].p_mentions.length === 0, '내 담당 학생 → 받을 사람 없음');
  hint = await sendAtt('결석', '김민준 결석 @김지원');
  ok(/@로 부른 사람에게/.test(hint), '@로 부르면 그 사람에게');
  await page.click('#send');
  await page.waitForFunction(() => document.querySelector('#inp').value === '');
  sa = calls.filter(c => c[0] === 'send').pop();
  ok(JSON.stringify(sa[1].p_mentions) === JSON.stringify(['44444444-4444-4444-4444-444444444444']), '@가 있으면 학생 이름보다 @ 우선');
  hint = await sendAtt('결석', '최퇴원 결석');
  ok(/찾지 못했습니다/.test(hint), '퇴원생·명단에 없는 이름은 못 찾음 안내');
  await page.fill('#inp', ''); await page.click('#tags [data-tag="결석"]');
  await page.click('#tags [data-tag="공지"]'); await page.fill('#inp', '김민준 상담'); await page.dispatchEvent('#inp', 'input'); await sleep(400);
  ok(await page.locator('#ahint').isHidden(), '다른 꼬리표엔 안내 없음');
  if (process.env.SHOT){ await page.click('#tags [data-tag="공지"]'); await sendAtt('결석', '중3 김민준 병결'); await page.screenshot({ path: path.join(process.env.SHOT, 'att-hint.png') }); }
  await ctx.close();

  console.log('㉔-2 지각·결석 글에 적힌 수업의 선생님에게 (2026-12-25 조수민)');
  { // 담당은 이은지, 오늘 5:30 수업은 지원T
    const kd = new Date(Date.now() + 9 * 3600e3), y = kd.toISOString().slice(0, 10), w = '일월화수목금토'[kd.getUTCDay()], md = (kd.getUTCMonth() + 1) + '/' + kd.getUTCDate();
    const JIWON = '44444444-4444-4444-4444-444444444444', n0 = TT.length, l0 = TTLOG.length;
    TT.push({ book: '정규', class_id: 'r901', name: '고3 문학', day: w, start_time: '5:30', end_time: '7:00', teacher: '지원', roster: '김민준 이준A' },
            { book: '정규', class_id: 'r902', name: '고3 독서', day: w, start_time: '8:30', end_time: '10:00', teacher: '은지', roster: '박하늘' });
    TTLOG.push({ kind: '1회', student: '이준A', from_class_id: 'r901', to_class_id: 'r902', apply_date: y });
    ({ ctx, page } = await open());
    await page.waitForSelector('#msgs .m');
    const put = async (text) => { await page.fill('#inp', text); await page.dispatchEvent('#inp', 'input'); await page.waitForFunction(() => !document.querySelector('#ahint').hidden && !/찾는 중/.test(document.querySelector('#ahint').textContent), null, { timeout: 5000 }); return page.locator('#ahint').textContent(); };
    await page.click('#tags [data-tag="지각"]');
    let h = await put('<' + md + ' ' + w + '5:30 고3 지각생>\n김민준 5분');
    ok(/김지원 선생님께/.test(h) && !/이은지/.test(h), '그 시간 수업 선생님에게 (' + h + ')');
    await page.click('#send'); await page.waitForFunction(() => document.querySelector('#inp').value === '');
    ok(JSON.stringify(calls.filter(c => c[0] === 'send').pop()[1].p_mentions) === JSON.stringify([JIWON]), '보낼 때도 그 시간 수업 선생님');
    await page.click('#tags [data-tag="지각"]');
    h = await put('<' + md + ' ' + w + '8:30 고3 지각생>\n박하늘 2분, 이준A 3분');
    ok(/이은지 선생님께/.test(h) && /박하늘/.test(h) && /이준/.test(h) && !/김지원/.test(h), '1회 이동해 온 학생도 옮긴 수업 선생님 (' + h + ')');
    h = await put('<' + md + ' ' + w + '2:00 지각생>\n박하늘 2분');
    ok(/김지원 선생님께/.test(h), '그 시간 수업을 못 찾으면 종전대로 담당 선생님');
    h = await put('이준B 3분 지각');
    ok(/김지원 선생님께/.test(h), '이름 뒤 알파벳을 적으면 그 학생의 담당 선생님');
    TT.length = n0; TTLOG.length = l0;
    await ctx.close();
  }

  console.log('⑫ 출근 전 카드는 흐리게 · 오늘 수업 기록 줄 (2026-10-20 원장님)');
  const kd = new Date(Date.now() + 9 * 3600e3), today = kd.toISOString().slice(0, 10), dn = '일월화수목금토'[kd.getUTCDay()];
  const wedOf = y => { const d = new Date(y + 'T00:00:00Z'), k = d.getUTCDay(); d.setUTCDate(d.getUTCDate() + (k === 1 || k === 2 ? 3 - k : -((k - 3 + 7) % 7))); return d.toISOString().slice(0, 10); };   // 월·화는 다가오는 수요일 주차
  const wid = 'w' + today.slice(2).replace(/-/g, '');
  TTP.push({ week_wednesday: wedOf(today), book: '내신', overrides: { '중2': '정규' } });
  TT.push(
    { book: '내신', class_id: 'n001', name: '고2 화정A', day: dn, start_time: '5:30', end_time: '7:00', teacher: '은지', roster: '가 나' },
    { book: '내신', class_id: 'n002', name: '고2 확인', day: dn, start_time: '오전9:30', end_time: '11:00', teacher: '은지', roster: '다' },
    { book: '정규', class_id: 'r001', name: '고2 가', day: dn, start_time: '2:00', end_time: '3:30', teacher: '은지', roster: '라' },        // 내신 주라 정규 반은 없음
    { book: '정규', class_id: 'r002', name: '정리정독 중2', day: dn, start_time: '8:00', end_time: '9:30', teacher: '은지', roster: '마' }, // 학년 예외(중2 정규)라 있음
    { book: '내신', class_id: 'n003', name: '중2 진도', day: dn, start_time: '4:00', end_time: '5:00', teacher: '은지', roster: '바' },     // 학년 예외라 없음
    { book: '내신', class_id: 'n004', name: '고1 휴강반', day: dn, start_time: '3:00', end_time: '4:00', teacher: '은지', roster: '사' },
    { book: '내신', class_id: 'n005', name: '고1 빈반', day: dn, start_time: '3:00', end_time: '4:00', teacher: '은지', roster: '' },
    { book: '내신', class_id: wid + 'a', name: '고1 직보', day: dn, start_time: '1:00', end_time: '3:00', teacher: '지원', roster: '' },
    { book: '내신', class_id: 'n006', name: '고3파이널A', day: dn, start_time: '7:00', end_time: '9:00', teacher: '슈', roster: '아' },
    { book: '내신', class_id: 'n007', name: '고1 모르는T', day: dn, start_time: '7:00', end_time: '9:00', teacher: '현지', roster: '자' },
    { book: '내신', class_id: 'n008', name: '논술B 수학', day: dn, start_time: '8:30', end_time: '10:00', teacher: '은지', roster: '(화정)차' },   // 유일한 학생을 1회 이동으로 옮김
    { book: '내신', class_id: 'n009', name: '고1 반만이동', day: dn, start_time: '6:00', end_time: '7:00', teacher: '지원', roster: '카 타' },   // 한 명만 옮김
    { book: '내신', class_id: 'n010', name: '고1 모의고사 특강 A반', day: dn, start_time: '12:00', end_time: '1:30', teacher: '지원', roster: '파' },   // 특강 — 시작일 전
    { book: '내신', class_id: 'n011', name: '고1 담당바뀐반', day: dn, start_time: '10:00', end_time: '11:00', teacher: '지원', roster: '하' });   // 오늘부터 은지T
  const sp = (id, d, spec) => ({ kind: '적용일변경', book: '내신', from_class_id: id, apply_date: d, reason: '특강\n#spec ' + JSON.stringify(spec) });
  const later = new Date(Date.now() + 9 * 3600e3 + 14 * 864e5).toISOString().slice(0, 10);
  TTLOG.push(sp('n010', '2000-01-01', { end: true }), sp('n010', later, { after: {} }), sp('n011', today, { before: { teacher: '지원' }, after: { teacher: '은지' } }));
  TTLOG.push({ kind: '주간반휴강', from_class_id: 'n004', apply_date: today },
             { kind: '1회', student: '차', from_class_id: 'n008', to_class_id: wid + 'b', apply_date: today },
             { kind: '1회', student: '카', from_class_id: 'n009', to_class_id: wid + 'b', apply_date: today });
  NOTES.push({ book: '내신', class_id: 'n002', ymd: today, report_status: '요청', requested_at: ago(0.5), updated_at: ago(0.5) },
             { book: '내신', class_id: 'n001', ymd: today, report_status: '', requested_at: null, updated_at: ago(0.2) });
  PRESENCE[EUNJI] = { user_id: EUNJI, name: '이은지', loc: '본원', is_on: true, changed_at: NOWISO() };
  delete PRESENCE[ME]; delete PRESENCE[BOSS];
  ({ ctx, page } = await open());
  await page.waitForSelector('.pc[data-person="' + EUNJI + '"] .ls', { state: 'attached' });
  const ec = page.locator('.pc[data-person="' + EUNJI + '"]');
  const ls = await ec.locator('.ls').allTextContents();
  ok(ls.length === 4, '이은지 오늘 수업 4개 (' + ls.length + ')');
  ok(/9:30.*고2 확인/.test(ls[0]) && /10:00.*고1 담당바뀐반/.test(ls[1]) && /5:30.*고2 화정A/.test(ls[2]) && /8:00.*정리정독 중2/.test(ls[3]), '시작 시각 순 · 정규 반 없음 · 학년 예외 반 포함 · 휴강·빈 반 없음 · 적용일 변경으로 오늘부터 담당이 바뀐 반');
  ok(!(await page.locator('#cards').textContent()).includes('모의고사 특강'), '시작일 전 특강 반은 수업 기록 줄에 없다 (2026-12-24 김지원T)');
  ok(await ec.locator('.ls').nth(0).locator('.bx.on').count() === 1 && ls[0].includes('기록 완료'), '[리포트 생성]한 수업은 자동 체크');
  ok(ls[2].includes('리포트 생성 전') && await ec.locator('.ls').nth(2).locator('.bx.on').count() === 0, '저장만 한 수업은 체크 안 됨');
  ok(ls[3].includes('아직 기록 전'), '기록 없는 수업');
  ok((await ec.locator('.ls a').nth(2).getAttribute('href')).endsWith('timetable.html?cr=' + encodeURIComponent('내신|n001|' + today)), '누르면 그 수업 기록 창 주소');
  const pcnt = await ec.locator('.pcnt').textContent(), want = (await ec.locator('.ci.d').count()) + ' / ' + (await ec.locator('.ci').count());
  ok(pcnt.startsWith(want), '수업 기록도 진행률에 (' + pcnt + ')');
  ok((await page.locator('.pc[data-person="44444444-4444-4444-4444-444444444444"]').textContent()).includes('고1 직보'), '오늘 \'이 주만\' 반은 그 담당T 카드에');
  ok((await page.locator('.pc[data-person="' + BOSS + '"]').textContent()).includes('고3파이널A'), '담당T \'슈\'는 이수경');
  ok(!(await page.locator('#cards').textContent()).includes('모르는T'), '못 가린 담당T 수업은 붙이지 않음');
  ok(!(await ec.textContent()).includes('논술B 수학'), '학생이 모두 1회 이동으로 옮겨 간 수업은 오늘 수업 줄에서 뺀다 (2026-10-30 박언호 대표님)');
  ok((await page.locator('.pc[data-person="44444444-4444-4444-4444-444444444444"]').textContent()).includes('고1 반만이동'), '한 명이라도 남은 수업은 그대로');
  ok(!(await ec.evaluate(e => e.classList.contains('offd'))), '출근한 사람 카드는 그대로');
  const jw = page.locator('.pc[data-person="44444444-4444-4444-4444-444444444444"]');
  ok(await jw.evaluate(e => e.classList.contains('offd')) && (await jw.textContent()).includes('피드백 확인'), '출근 전 카드는 흐리게, 내용은 보임');
  if (process.env.SHOT) await page.screenshot({ path: path.join(process.env.SHOT, 'lessons.png') });
  const order = await page.locator('.pc .pn').allTextContents();
  ok(order[0] === '고희주' && order[1] === '이은지', '나 → 출근한 사람 먼저 (' + order.join(',') + ')');
  NOTES[1].report_status = '요청'; NOTES[1].requested_at = NOWISO();
  await page.evaluate(() => { const D = Date, off = 61000; window.Date = class extends D { constructor(...a){ super(...(a.length ? a : [D.now() + off])); } static now(){ return D.now() + off; } }; });   // 1분이 지난 것처럼
  await page.waitForFunction(id => document.querySelectorAll('.pc[data-person="' + id + '"] .ls .bx.on').length === 2, EUNJI, { timeout: 8000 }).catch(() => {});
  ok(await ec.locator('.ls .bx.on').count() === 2, '리포트를 생성하면 1분 안에 자동 체크');
  await ctx.close();
  // 월·화는 다가오는 수요일 주차의 기간을 따른다 (Codex 검토)
  const ymdK = ms => new Date(ms + 9 * 3600e3).toISOString().slice(0, 10);
  let mon = Date.now(); while (new Date(mon + 9 * 3600e3).getUTCDay() !== 1) mon += 86400e3;
  const monY = ymdK(mon), nextWed = ymdK(mon + 2 * 86400e3), lastWed = ymdK(mon - 5 * 86400e3);
  TTP.push({ week_wednesday: nextWed, book: '내신', overrides: {} }, { week_wednesday: lastWed, book: '정규', overrides: {} });
  TT.push({ book: '내신', class_id: 'n101', name: '고1 월요진도', day: '월', start_time: '5:00', end_time: '6:30', teacher: '은지', roster: '가' },
          { book: '정규', class_id: 'r101', name: '고1 월요가', day: '월', start_time: '5:00', end_time: '6:30', teacher: '은지', roster: '가' });
  ({ ctx, page } = await open(null, { now: Date.parse(monY + 'T18:00:00+09:00') }));
  await page.waitForSelector('.pc[data-person="' + EUNJI + '"] .ls', { state: 'attached' });
  const monTxt = await page.locator('.pc[data-person="' + EUNJI + '"]').textContent();
  ok(monTxt.includes('고1 월요진도') && !monTxt.includes('고1 월요가'), '월요일은 다가오는 수요일 주차(내신) 시간표');
  await ctx.close();
  // 시간표를 못 읽어도 3초마다 다시 부르지 않는다(1분 뒤에) (Codex 검토)
  failTT = true;
  ({ ctx, page } = await open());
  await page.waitForSelector('#msgs .m'); await sleep(7500);
  const tries = calls.filter(c => c[0] === 'ttfail' && c[1] === '/rest/v1/tt_period').length;
  ok(tries === 1, '실패해도 1분 안에는 다시 안 부름 (' + tries + '번)');
  ok(await page.locator('.ls').count() === 0 && await page.locator('.pc').count() >= 4, '못 읽으면 수업 줄 없이 카드만 (' + await page.locator('.ls').count() + '·' + await page.locator('.pc').count() + ')');
  await ctx.close();
  failTT = false;

  // 새로고침 버튼 (2026-10-20) — ?v=시각으로 다시 열고, 열린 뒤 주소에서 v를 지움 · 쓰던 글이 있으면 먼저 물음
  ({ ctx, page } = await open({ width: 390, height: 844 }));
  await page.waitForSelector('#msgs .m');   // 앞 검사에서 m3를 지울 수 있어 아무 메시지나
  ok(await page.locator('#reloadBtn').isVisible() && await page.evaluate(() => document.documentElement.scrollWidth <= 392), '휴대폰 머리에 새로고침 버튼(가로 넘침 없음)');
  let asked = '';
  ctx.removeAllListeners('dialog'); ctx.on('dialog', d => { asked = d.message(); d.dismiss(); });
  await page.fill('#inp', '쓰던 글');
  await page.click('#reloadBtn');
  await sleep(300);
  ok(asked.includes('쓰던 메시지가 사라집니다') && (await page.inputValue('#inp')) === '쓰던 글', '쓰던 글이 있으면 묻고, [취소]면 그대로');
  await page.fill('#inp', '');
  const navs = [];
  page.on('framenavigated', f => { if (f === page.mainFrame()) navs.push(f.url()); });
  await page.click('#reloadBtn');
  await page.waitForSelector('#msgs .m');
  await sleep(500);
  ok(navs.some(u => /[?&]v=\d+/.test(u)), '새로고침 → ?v=시각으로 다시 열림');
  ok(!/[?&]v=/.test(page.url()), '열린 뒤 주소에서 v를 지움 (' + page.url() + ')');
  await ctx.close();

  console.log('㉑ 진행 중 표시 (202610200006)');
  const mpg = addMsg(EUNJI, '출석부 스캔 @고희주', [], ago(0.02));
  const tpg = addTask(mpg, ME, '출석부 스캔'); tpg.progress_at = null; tpg.progress_by = '';
  const mpg2 = addMsg(ME, '교재 확인 @이은지', [], ago(0.02));
  const tpg2 = addTask(mpg2, EUNJI, '교재 확인'); tpg2.progress_at = null; tpg2.progress_by = '';
  ({ ctx, page } = await open());
  await page.waitForSelector('[data-cx="' + tpg.id + '"]', { state: 'attached' });
  await showTask(page, '[data-cx="' + tpg.id + '"]'); await page.click('[data-cx="' + tpg.id + '"]');
  await page.click('#cxmodes [data-mode="prog"]');
  ok(await page.locator('#cxmodes [data-mode="prog"]').evaluate(e => e.classList.contains('on') && !e.hidden), '관리 창에 진행 중');
  ok((await page.locator('#pgok').textContent()) === '진행 중으로 표시', '버튼: 진행 중으로 표시');
  await page.click('#pgok');
  await page.waitForFunction(() => document.querySelector('#cxback').hidden);
  { // 관리 창의 [완료] (2026-10-20 원장님 "완료 버튼이 없어요")
    const mdn = addMsg(BOSS, '출석부 정리 @고희주', [], ts()); const tdn = addTask(mdn, ME, '출석부 정리', mdn.created_at);
    await page.waitForSelector('[data-cx="' + tdn.id + '"]', { timeout: 7000, state: 'attached' });
    await showTask(page, '[data-cx="' + tdn.id + '"]'); await page.click('[data-cx="' + tdn.id + '"]');
    ok(!(await page.locator('#cxmodes [data-mode="done"]').isHidden()) && (await page.locator('#dnok').textContent()) === '완료로 체크', '관리 창에 [완료] — 완료로 체크');
    await page.click('#dnok');
    await page.waitForFunction(() => document.querySelector('#cxback').hidden, null, { timeout: 5000 }).catch(() => {});
    ok(calls.some(c => c[0] === 'task' && c[1].p_id === tdn.id && c[1].p_done === true) && await page.locator('#cxback').isHidden(), '[완료로 체크] → msg_task_set(완료) · 창 닫힘');
  }
  const pc1 = calls.filter(c => c[0] === 'prog').pop();
  ok(pc1 && pc1[1].p_id === tpg.id && pc1[1].p_on === true, 'msg_task_progress(진행 중)');
  const pgRow = page.locator('[data-cx="' + tpg.id + '"]').locator('xpath=ancestor::div[contains(concat(" ", @class, " "), " ci ")][1]');
  ok((await pgRow.textContent()).includes('진행 중') && (await pgRow.locator('.pg').count()) === 1, '카드에 진행 중 표시');
  ok((await page.locator('#m' + mpg.id + ' .tk').textContent()).includes('진행 중'), '메시지 아래 표시 = 진행 중');
  ok((await pgRow.textContent()).includes('고희주 · 진행 중'), '기록 리스트에 진행 중');
  await showTask(page, '[data-cx="' + tpg.id + '"]'); await page.click('[data-cx="' + tpg.id + '"]'); await page.click('#cxmodes [data-mode="prog"]');
  ok((await page.locator('#pgok').textContent()) === '진행 중 풀기', '다시 열면 진행 중 풀기');
  await page.click('#pgok'); await page.waitForFunction(() => document.querySelector('#cxback').hidden);
  ok(calls.filter(c => c[0] === 'prog').pop()[1].p_on === false && !(await page.locator('#m' + mpg.id + ' .tk').textContent()).includes('진행 중'), '진행 중 풀기');
  await showTask(page, '[data-cx="' + tpg2.id + '"]'); await page.click('[data-cx="' + tpg2.id + '"]');
  ok(await page.locator('#cxmodes [data-mode="prog"]').isHidden(), '내가 맡긴 남의 일은 진행 중 표시 못 함(맡은 사람만)');
  await ctx.close();

  console.log('㉕ 클로슈 = 진짜 클로드 (2026-10-20 원장님)');
  ({ ctx, page } = await open());
  await page.waitForSelector('#msgs .m');
  const bot0 = calls.filter(c => c[0] === 'botrpc' && /msg_bot_(ask|post)/.test(c[1])).length;
  // 화면은 클로슈 글을 만들지 않는다 — 클로드 세션이 몇 분마다 읽고 올린다
  await page.click('#tags [data-tag="결석"]'); await page.fill('#inp', '중3 친구 병결입니다'); await page.click('#send');
  await page.waitForFunction(() => document.querySelector('#inp').value === '');
  const srcId = MSGS[MSGS.length - 1].id;
  await page.focus('#inp'); await page.fill('#inp', '@클로'); await page.dispatchEvent('#inp', 'input');
  await page.waitForSelector('#mention.on', { timeout: 5000 }).catch(() => {});
  ok((await page.locator('#mention').textContent()).includes('클로슈'), '@ 목록에 클로슈');
  await page.keyboard.press('Escape'); await page.fill('#inp', '@클로슈 김민준 담당이 누구야?'); await page.click('#send');
  await page.waitForFunction(() => document.querySelector('#status').textContent.includes('몇 분 안에'), null, { timeout: 5000 }).catch(() => {});
  ok((await page.locator('#status').textContent()).includes('클로슈가 몇 분 안에 대화를 읽고 답해요'), '@클로슈를 부르면 몇 분 안에 답한다고 안내');
  ok(!calls.filter(c => c[0] === 'send').pop()[1].p_mentions.length, '@클로슈는 할 일을 만들지 않음');
  await sleep(1500);
  ok(calls.filter(c => c[0] === 'botrpc' && /msg_bot_(ask|post)/.test(c[1])).length === bot0, '화면은 클로슈 글(질문·답·정리)을 만들지 않음');
  // 클로드가 올린 배정 질문 — 보기 버튼은 그대로
  const am = addMsg(null, '어느 선생님 담당 학생인가요? 고르면 그 선생님께 [결석] 확인 요청을 올립니다.', []);
  am.author_name = '클로슈'; am.reply_to = srcId; am.bot = { kind: 'ask', ai: true, for: srcId, options: [{ label: '이은지 선생님', uid: EUNJI }, { label: '김지원 선생님', uid: '44444444-4444-4444-4444-444444444444' }], to: [ME, EUNJI] };
  await page.waitForFunction(() => document.querySelector('.botm .bopt'), null, { timeout: 8000 }).catch(() => {});
  ok((await page.locator('.botm .nmc').last().textContent()) === '클로슈' && (await page.locator('.botm .av').last().textContent()) === '클', '클로슈 이름·동그라미');
  ok(!(await page.locator('.botm').last().textContent()).includes('님 화면에서'), '클로드 글에는 화면 표시 없음');
  failHand = 2;   // 고른 직후 넘김 알림이 두 번 다 실패해도 다음 tick 에 다시
  await page.locator('.botm .bopt', { hasText: '이은지' }).last().click();
  await page.waitForFunction(() => document.querySelector('.botm .bdone'), null, { timeout: 5000 }).catch(() => {});
  const pk = calls.filter(c => c[0] === 'pick').pop();
  ok(pk && pk[1].p_uid === EUNJI && pk[1].p_ask === am.id, 'msg_bot_pick(이은지)');
  ok((await page.locator('.botm .bdone').last().textContent()).includes('이은지 선생님께 확인 요청을 올렸습니다'), '고른 결과가 질문 아래에');
  ok(calls.some(c => c[0] === 'fn' && c[1].action === 'hand'), '고른 선생님 휴대폰 알림(hand)');
  ok((await page.locator('.pc[data-person="' + EUNJI + '"]').textContent()).includes('중3 친구 병결입니다'), '이은지 업무 카드에 확인 요청');
  // 약속 지남 알림(규칙) · 못 보낸 클로슈 알림 — tick 이 돌려준 글을 보낸다
  const dueMsg = addMsg(null, '@이은지 약속 시각(10/20 오후 3:00)이 지났어요 — 교재 주문', []); dueMsg.author_name = '클로슈'; dueMsg.bot = { kind: 'due', to: [EUNJI] };
  BOT.tick = { msgs: [dueMsg.id, am.id], summary: true };
  await page.evaluate(() => { const D = Date, off = 130000; window.Date = class extends D { constructor(...a){ super(...(a.length ? a : [D.now() + off])); } static now(){ return D.now() + off; } }; });
  await page.waitForFunction(() => true); await sleep(5000);
  ok(calls.filter(c => c[0] === 'fn' && c[1].action === 'hand').length >= 3, '넘김 알림이 실패하면 다음 tick 에 다시 (Codex 검토)');
  ok(calls.some(c => c[0] === 'tasksq' && /hand_push=not\.is\.null/.test(c[1]) && /hand_by=eq\./.test(c[1])), '남은 넘김 알림은 서버에 직접 묻는다(1000건 밖도) (Codex 검토)');
  ok(calls.some(c => c[0] === 'fn' && c[1].action === 'send' && c[1].message_id === dueMsg.id) && calls.some(c => c[0] === 'fn' && c[1].action === 'send' && c[1].message_id === am.id), 'tick 이 돌려준 클로슈 글 → 휴대폰 알림 요청');
  ok(!calls.some(c => c[0] === 'botrpc' && /msg_bot_(ask|post)/.test(c[1])), '밤 9시 정리도 화면이 쓰지 않음(클로드가 씀)');
  { // 카카오채널 학부모님 문의(202610200009)
    const km = addMsg(null, '학부모님 문의 (#a1b2c3)\n내일 김민준 결석합니다', []); km.author_name = '카카오채널'; km.bot = { kind: 'kakao', who: 'a1b2c3', to: [ME] };
    await page.waitForSelector('#m' + km.id, { timeout: 8000 }).catch(() => {});
    const kr = page.locator('#m' + km.id);
    ok((await kr.count()) === 1 && (await kr.locator('.av').textContent()) === '카' && (await kr.locator('.nm').textContent()).includes('학부모님 문의') && await kr.evaluate(e => e.classList.contains('kko')), '카카오채널 글 — 동그라미 카·학부모님 문의 표시');
    ok(!(await kr.evaluate(e => e.classList.contains('cont'))), '클로슈 글 바로 뒤의 카카오채널 글도 이름·동그라미를 따로 보임 (Codex 검토)');
  }
  { // 티쳐스 활동 알림(202610270001) — 작성자 없는 글 bot.kind 'activity' = 동그라미 '알'·'활동 알림'·연보라 말풍선
    const am = addMsg(null, '[시험 범위] 김현지 · 저장 (입력 완료) · 고1 화정 · 26-2-기말\n교과서: 천재수 공통국어2', []); am.author_name = '활동 알림'; am.bot = { kind: 'activity', to: [ME] };
    await page.waitForSelector('#m' + am.id, { timeout: 8000 }).catch(() => {});
    const ar = page.locator('#m' + am.id);
    ok((await ar.count()) === 1 && (await ar.locator('.av').textContent()) === '알' && (await ar.locator('.nm').textContent()).includes('티쳐스 활동') && await ar.evaluate(e => e.classList.contains('act') && e.classList.contains('botm')), '활동 알림 글 — 동그라미 알·티쳐스 활동 표시·act 말풍선');
  }
  if (process.env.SHOT) await page.screenshot({ path: path.join(process.env.SHOT, 'bot.png') });
  await page.evaluate(() => { window.Date = Object.getPrototypeOf(window.Date); });
  await ctx.close();

  { // 읽음 숫자 · 공감(하트) (202610200012) — 카톡처럼 안 읽은 사람 수, 누르면 목록
    const rm = addMsg(BOSS, '내일 회의는 3시입니다', []);
    Object.keys(READS).forEach(k => delete READS[k]);
    READS[EUNJI] = rm.id - 1; READS[BOSS] = rm.id; READS['44444444-4444-4444-4444-444444444444'] = rm.id;
    const { ctx: ctx2, page } = await open();
    await page.waitForSelector('#m' + rm.id + ' .rc', { timeout: 8000 }).catch(() => {});
    await page.waitForFunction(id => { const b = document.querySelector('#m' + id + ' .rc'); return b && !b.hidden && b.textContent === '1'; }, rm.id, { timeout: 8000 }).catch(() => {});
    const rc = page.locator('#m' + rm.id + ' .rc');
    ok((await rc.count()) === 1 && (await rc.textContent()) === '1' && !(await rc.evaluate(e => e.hidden)), '메시지 아래 안 읽은 사람 수(쓴 사람 빼고 — 이은지 1명)');
    await page.waitForFunction(() => true); await sleep(800);
    const mk = calls.filter(c => c[0] === 'readmark').pop();
    ok(mk && mk[1].p_id >= rm.id, '대화를 끝까지 보면 읽은 자리를 서버에 적음(msg_read_mark)');
    await rc.click();
    await page.waitForSelector('#rdback:not([hidden])');
    ok((await page.locator('#rdtitle').textContent()).includes('전체 3명'), '읽음 확인 창 — 전체 인원(쓴 사람 빼고)');
    ok((await page.locator('#rdbody').textContent()).includes('이은지') && !(await page.locator('#rdbody').textContent()).includes('김지원'), '안 읽은 사람 목록');
    await page.locator('#rdtabs button[data-rdtab="read"]').click();
    const rdTxt = await page.locator('#rdbody').textContent();
    ok(rdTxt.includes('고희주') && rdTxt.includes('김지원') && !rdTxt.includes('이은지'), '읽은 사람 목록');
    READS[EUNJI] = rm.id;   // 이은지가 읽으면 3초 폴링으로 숫자가 사라짐
    await page.waitForFunction(id => document.querySelector('#m' + id + ' .rc').hidden, rm.id, { timeout: 8000 }).catch(() => {});
    ok(await rc.evaluate(e => e.hidden), '모두 읽으면 숫자가 사라짐');
    ok((await page.locator('#rdtabs').textContent()).includes('안 읽음 0'), '열린 창도 바로 고쳐짐');
    await page.keyboard.press('Escape');
    ok(await page.locator('#rdback').evaluate(e => e.hidden), 'Esc로 닫힘');
    const hb = page.locator('#m' + rm.id + ' .hrt');
    ok((await hb.count()) === 1 && (await hb.getAttribute('aria-pressed')) === 'false', '공감(하트) 버튼');
    ok((await hb.innerHTML()).includes('<svg'), '하트는 라인 SVG(이모지 아님)');
    await hb.click();
    await page.waitForFunction(id => document.querySelector('#m' + id + ' .hrt.on'), rm.id, { timeout: 5000 }).catch(() => {});
    const hc = calls.filter(c => c[0] === 'heart').pop();
    ok(hc && hc[1].p_id === rm.id && hc[1].p_on === true, '누르면 msg_heart(켜기)');
    ok((await page.locator('#m' + rm.id + ' .hrt').textContent()).trim() === '1', '공감 수 1');
    MSGS.find(x => x.id === rm.id).hearts.push(EUNJI); MSGS.find(x => x.id === rm.id).updated_at = ts();
    await page.waitForFunction(id => (document.querySelector('#m' + id + ' .hrt') || {}).textContent === '2', rm.id, { timeout: 8000 }).catch(() => {});
    ok((await page.locator('#m' + rm.id + ' .hrt').textContent()).trim() === '2', '다른 사람 공감도 폴링으로 반영');
    await page.locator('#m' + rm.id + ' .rc').evaluate(e => { e.hidden = false; e.click(); });
    await page.locator('#rdtabs button[data-rdtab="heart"]').click();
    const hTxt = await page.locator('#rdbody').textContent();
    ok(hTxt.includes('고희주') && hTxt.includes('이은지'), '읽음 확인 창의 공감 탭에 누른 사람');
    await page.locator('#rdclose').click();
    await page.locator('#m' + rm.id + ' .hrt').click();
    await page.waitForFunction(id => !document.querySelector('#m' + id + ' .hrt.on'), rm.id, { timeout: 5000 }).catch(() => {});
    ok(calls.filter(c => c[0] === 'heart').pop()[1].p_on === false, '한 번 더 누르면 공감 풀기');
    if (process.env.SHOT) await page.screenshot({ path: path.join(process.env.SHOT, 'read-heart.png') });
    await ctx2.close();
    // 표가 없으면(0012 전) 숫자 없이
    noReads = true;
    const { ctx: ctx3, page: p3 } = await open();
    await p3.waitForSelector('#m' + rm.id); await sleep(1500);
    ok((await p3.locator('.rc').count()) === 0, '읽은 자리 표가 없으면 숫자를 그리지 않음');
    await ctx3.close(); noReads = false;
  }

  console.log('㉔ 리디자인 — 메뉴 · 오늘의 슈국 · 출근 스위치 (2026-10-21)');
  {
    const kd2 = new Date(Date.now() + 9 * 3600e3), today2 = kd2.toISOString().slice(0, 10), dn2 = '일월화수목금토'[kd2.getUTCDay()];
    Object.keys(PRESENCE).forEach(k => delete PRESENCE[k]); PLOGS.length = 0; TT.length = 0; TTLOG.length = 0; workClip = workAsk = workEarly = false;   // 앞 검사의 출근·시간표를 비우고 시작
    PRESENCE[EUNJI] = { user_id: EUNJI, name: '이은지', loc: '본원', is_on: true, changed_at: NOWISO() };
    SHIFTS.push({ ymd: new Date(Date.now() + 4 * 3600e3).toISOString().slice(0, 10), user_id: ME, loc: '화정센터', start_hm: '16:00', end_hm: '22:00' });
    TT.push({ book: '내신', class_id: 'n201', name: '고1 민트반', day: dn2, start_time: '3:00', end_time: '4:30', teacher: '지원', location: '민트초코', roster: '가' });
    TTP.length = 0; TTP.push({ week_wednesday: (y => { const d = new Date(y + 'T00:00:00Z'), k = d.getUTCDay(); d.setUTCDate(d.getUTCDate() + (k === 1 || k === 2 ? 3 - k : -((k - 3 + 7) % 7))); return d.toISOString().slice(0, 10); })(today2), book: '내신' });
    const kk = addMsg(BOSS, '[컴퓨터에서] 카카오채널 연결 — ① 안내 먼저 확인 ② 스킬 추가: 주소 https://x.example/f?k=(토큰 내용) ③ 폴백 블록에서 배포 @고희주', [], ts());
    const lnk = addMsg(BOSS, '모의고사 데이터는 https://coke4497-sys.github.io/shueguk-hub/smock.html. 기타 https://x.example/z 위키(https://x.example/wiki/Foo_(bar))', [], ts());
    const kkT = addTask(kk, ME, '[컴퓨터에서] 카카오채널 연결 — ① 안내 먼저 확인 ② 스킬 추가: 주소 https://x.example/f?k=(토큰 내용) ③ 폴백 블록에서 배포');
    ({ ctx, page } = await open());
    await page.waitForSelector('#msgs .m');
    ok(await page.locator('#board').isHidden() && await page.locator('#chat').isVisible(), '컴퓨터도 채팅과 업무를 나란히 두지 않음(처음은 채팅)');
    { const pl = page.locator('#m' + lnk.id + ' a.plink');
      ok(await pl.count() === 1 && (await pl.textContent()).includes('교육청·평가원 모의고사 리포트 바로가기') && (await pl.getAttribute('href')) === 'https://coke4497-sys.github.io/shueguk-hub/smock.html', '티쳐스 메뉴 주소 = 이름 붙은 바로가기 알약(끝 마침표는 밖으로)');
      ok(await page.locator('#m' + lnk.id + ' a:not(.plink)[href="https://x.example/z"]').count() === 1, '다른 주소는 그대로 링크');
      ok(await page.locator('#m' + lnk.id + ' a[href="https://x.example/wiki/Foo_(bar)"]').count() === 1, '주소 안 괄호는 짝이 맞으면 남김(Codex 검토)'); }
    ok((await page.locator('#vtitle').textContent()) === '채팅' && await page.locator('#tabStaff').isHidden(), '머리 제목 \'채팅\' · 컴퓨터에는 오늘의 슈국 탭이 없음');
    await page.click('#tabBoard');
    ok(await page.locator('#board').isVisible() && await page.locator('#chat').isHidden() && (await page.locator('#vtitle').textContent()) === '업무 진행 상황', '메뉴를 누르면 업무 진행 상황으로');
    await page.locator('#findBtn').click();
    ok(await page.locator('#chat').isVisible() && await page.locator('#find').isVisible() && (await page.locator('#vtitle').textContent()) === '채팅', '업무 보기에서 찾기를 누르면 채팅으로 바뀌고 찾기 칸이 열림');
    await page.locator('#findBtn').click(); await page.click('#tabBoard');
    ok((await page.locator('#pchips .pchip').first().locator('.pcv').textContent()) === '조' && await page.locator('#pchips .pchip.r-t .pcv').first().textContent() === '티', '사람 칩에 티/조 동그라미');
    await page.click('#pchips [data-pick="' + ME + '"]');
    await page.click('.pc.sel [data-cx="' + kkT.id + '"]');
    ok(await page.locator('#cxtask .steps li').count() === 3 && (await page.locator('#cxtask .steps li').nth(1).textContent()).includes('(토큰 내용)') && await page.locator('#cxtask .ilk').count() === 1, '업무 체크리스트 창 — ①②③ 단계를 줄로, 주소는 글 속 링크로(뒤 설명 그대로)');
    await page.click('#cxclose');
    await page.click('#tabChat');
    await page.waitForFunction(() => document.querySelector('#staffList .cc[data-loc="민초센터"] .pr') && document.querySelector('#staffList .cc[data-loc="화정센터"] .pr'), null, { timeout: 8000 }).catch(() => {});
    const locs = await page.locator('#staffList .cc').evaluateAll(es => es.map(e => e.dataset.loc));
    ok(locs.join(',') === '본원,민초센터,화정센터,정리정독,도래울센터', '다섯 센터가 늘 보임 — 본원 → 민트초코 → 화정센터 → 정리정독 → 도래울 (' + locs.join(',') + ')');
    ok((await page.locator('#staffList .cc[data-loc="도래울센터"]').textContent()).includes('일정이 있는 사람이 없습니다'), '사람 없는 센터는 \'일정이 있는 사람이 없습니다\'');
    const myRow = page.locator('#staffList .pr[data-uid="' + ME + '"]');
    ok((await myRow.locator('.prs').textContent()).startsWith('출근 전'), '출근 예정 시각은 안 보이고 \'출근 전\' (' + (await myRow.locator('.prs').textContent()) + ')');
    ok(await page.locator('#staffList .cc[data-loc="민초센터"] .ccn').textContent() === '민트초코 센터' && (await page.locator('#staffList .pr[data-uid="44444444-4444-4444-4444-444444444444"] .prs').textContent()) === '출근 전', '선생님은 오늘 첫 수업 위치(예정 시각 표시 없음)');
    const eRow = page.locator('#staffList .pr[data-uid="' + EUNJI + '"]');
    ok(await eRow.locator('.prn.on.r-t').count() === 1 && (await eRow.locator('.prs').textContent()).includes('근무 중') && await eRow.locator('.sw.on').isDisabled(), '출근한 선생님 — 이름 칩 색·근무 중·스위치는 본인만');
    ok(await page.locator('#staffList .pr[data-uid="' + BOSS + '"]').count() === 0, '일정도 출근도 없는 사람은 목록에 없음');
    ok((await page.locator('#presListBtn').textContent()) === '출근 1 / 3', '머리에 \'출근 1 / 3\' (' + (await page.locator('#presListBtn').textContent()) + ')');
    ok(calls.some(c => c[0] === 'ensure' && c[1].p_from === today2), '오늘 근무표를 채워 달라고 요청(work_ensure)');
    await myRow.locator('[data-sw="me"]').click();
    await page.waitForFunction(() => document.querySelector('.oburst'), null, { timeout: 4000 }).catch(() => {});
    const pc0 = calls.filter(c => c[0] === 'pres').pop();
    ok(pc0 && pc0[1].p_loc === '화정센터' && pc0[1].p_on === true, '내 스위치 → 그 줄 센터로 출근(msg_presence_set)');
    ok(await page.locator('.oburst .osh').count() === 34 && await page.locator('.oburst .ori').count() === 2 && await page.locator('.oburst .oh').count() === 1, '출근 하트 터짐 — 가운데 하트·고리 2개·작은 하트 34개');
    await page.waitForFunction(() => document.querySelector('#staffList [data-sw="me"].on'));
    ok((await page.locator('#staffList .pr[data-uid="' + ME + '"] .prs').textContent()).includes('근무 중') && (await page.locator('#presListBtn').textContent()) === '출근 2 / 3', '켜면 근무 중 · 출근 수 2');
    await sleep(2900);
    ok(await page.locator('.oburst').count() === 0, '하트는 2.6초쯤 뒤 사라짐');
    await page.locator('#staffList .pr[data-uid="' + ME + '"] [data-chloc]').click();
    ok(await page.locator('#presMenu').isVisible() && await page.locator('#presMenu [data-loc="도래울센터"]').textContent() === '도래울 센터', '[센터 바꾸기] → 센터 고르기(도래울 센터 포함)');
    await page.click('#presMenu [data-loc="본원"]');
    await page.waitForFunction(() => document.querySelector('#staffList .cc[data-loc="본원"] .pr[data-uid="11111111-1111-1111-1111-111111111111"]'));
    ok(calls.filter(c => c[0] === 'pres').pop()[1].p_loc === '본원' && await page.locator('.oburst').count() === 0, '센터만 바꾸면 본원 카드로 옮기고 하트는 다시 안 터짐');
    await page.locator('#staffList [data-sw="me"]').click();
    await page.waitForFunction(() => document.querySelector('#staffList [data-sw="me"]') && !document.querySelector('#staffList [data-sw="me"]').classList.contains('on'));
    ok(calls.filter(c => c[0] === 'pres').pop()[1].p_on === false && (await page.locator('#staffList .pr[data-uid="' + ME + '"] .prs').textContent()).includes('퇴근'), '한 번 더 누르면 퇴근 — \'hh:mm 퇴근\'');
    // 기본 센터(202610220001) — 일정 없는 날도 그 센터에, 출근 전에는 [내 센터 바꾸기]
    HOMES[BOSS] = '화정센터';
    await page.waitForFunction(id => document.querySelector('#staffList .cc[data-loc="화정센터"] .pr[data-uid="' + id + '"]'), BOSS, { timeout: 8000 }).catch(() => {});
    ok((await page.locator('#staffList .pr[data-uid="' + BOSS + '"] .prs').textContent().catch(() => '')) === '출근 전', '기본 센터만 있는 사람도 그 센터에 \'출근 전\'으로');
    ok(await page.locator('#staffList .pr[data-uid="' + ME + '"] [data-chloc]').count() === 0, '오늘 근무표가 있는 조교는 출근 전 [내 센터 바꾸기] 없음(근무표 센터)');
    if (process.env.SHOT){ await page.screenshot({ path: path.join(process.env.SHOT, 'redesign-pc-chat.png') }); await page.click('#tabBoard'); await page.screenshot({ path: path.join(process.env.SHOT, 'redesign-pc-board.png') }); }
    await ctx.close();
    // 휴대폰 — 위 탭 세 개
    ({ ctx, page } = await open({ width: 390, height: 844 }));
    await page.waitForSelector('#msgs .m');
    ok(await page.locator('#tabStaff').isVisible() && (await page.locator('.tabs').evaluate(e => getComputedStyle(e).display)) === 'grid', '휴대폰은 위 탭 세 개(채팅 · 오늘의 슈국 · 업무 진행)');
    ok(await page.locator('#staff').isHidden(), '채팅 탭에서는 오늘의 슈국을 숨김');
    await page.click('#tabStaff');
    ok(await page.locator('#staff').isVisible() && await page.locator('#chat').isHidden() && await page.locator('#board').isHidden(), '오늘의 슈국 탭');
    await page.waitForSelector('#staffList [data-sw="me"]');
    const sw = await page.locator('#staffList [data-sw="me"]').boundingBox();
    ok(sw && Math.round(sw.width) === 68, '휴대폰 스위치 68px');
    ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), '가로 넘침 없음');
    if (process.env.SHOT){ await page.screenshot({ path: path.join(process.env.SHOT, 'redesign-phone-staff.png') }); await page.click('#tabChat'); await page.screenshot({ path: path.join(process.env.SHOT, 'redesign-phone-chat.png') }); await page.click('#tabBoard'); await page.screenshot({ path: path.join(process.env.SHOT, 'redesign-phone-board.png') }); }
    await ctx.close();
  }

  console.log('㉖ 내 업무 직접 추가 (2026-10-25 원장님)');
  {
    ({ ctx, page } = await open({ width: 1280, height: 900 }));
    await page.waitForSelector('#msgs .m');
    await page.click('#tabBoard');
    await page.waitForSelector('#cards .pc.sel[data-person="' + ME + '"] .selfadd');
    const nMsg = await page.locator('#msgs .m').count();
    ok(await page.locator('#cards .pc:not([data-person="' + ME + '"]) .selfadd').count() === 0, '추가 칸은 내 구역에만');
    await page.fill('#saIn', '  3시까지 시험지 복사  ');
    await page.press('#saIn', 'Enter');
    await page.waitForFunction(() => [...document.querySelectorAll('#cards .pc.sel .ci')].some(e => e.textContent.includes('3시까지 시험지 복사')));
    const add = calls.filter(c => c[0] === 'add').pop();
    ok(add && add[1].p_text.trim() === '3시까지 시험지 복사', '추가 → msg_task_add');
    const row = page.locator('#cards .pc.sel .ci', { hasText: '3시까지 시험지 복사' });
    ok((await row.locator('.meta').textContent()).includes('직접 추가') && await row.locator('[data-go]').count() === 0, '내 업무는 \'직접 추가\' 표시 · 대화로 가는 단추 없음');
    ok(await page.inputValue('#saIn') === '' && await page.locator('#msgs .m').count() === nMsg, '칸은 비워지고 대화에는 글이 안 남음');
    await page.fill('#saIn', '쓰던 글');
    await page.focus('#saIn');
    await sleep(3800);   // 폴링으로 다시 그려도
    ok(await page.inputValue('#saIn') === '쓰던 글' && await page.evaluate(() => document.activeElement && document.activeElement.id === 'saIn'), '다시 그려도 쓰던 글·커서가 남음');
    await row.locator('[data-tk]').click();
    await page.waitForFunction(() => [...document.querySelectorAll('#cards .pc.sel .ci.d')].some(e => e.textContent.includes('3시까지 시험지 복사')));
    ok(calls.filter(c => c[0] === 'task').pop()[1].p_done === true, '체크하면 완료');
    const other = await page.locator('#pchips .pchip:not(.on)').first();
    await other.click();
    ok(await page.locator('#cards .pc.sel .selfadd').count() === 0, '다른 사람을 고르면 추가 칸 없음');
    await ctx.close();
  }

  console.log('㉘ 대기생 등록 — 보내기 버튼 위 (2026-10-29 원장님)');
  {
    STUDENTS[0].id = 7; STUDENTS[0].phone_parent1 = '01012345678'; STUDENTS[0].class_a = '금5:30';   // 재원 학생 고르기용
    TT.length = 0;
    TT.push({ book: '정규', class_id: 'r001', name: '고2 가', day: '수', start_time: '2:00', end_time: '3:30', teacher: '은지', roster: '라' },
            { book: '내신', class_id: 'n001', name: '고2 화정A', day: '수', start_time: '5:30', end_time: '7:00', teacher: '은지', roster: '가 나' });
    ({ ctx, page } = await open({ width: 390, height: 844 }));   // 휴대폰 — [보내기] 버튼이 보이는 화면
    await page.waitForSelector('#msgs .m');
    ok(await page.evaluate(() => { const b = document.getElementById('waitBtn'), s = document.getElementById('send'); const rb = b.getBoundingClientRect(), rs = s.getBoundingClientRect(); return rb.width > 0 && rs.width > 0 && rb.bottom <= rs.top && Math.abs(rb.right - rs.right) < 24; }), '[대기생 등록] 버튼이 보내기 버튼 바로 위에 있다(휴대폰)');
    await ctx.close();
    ({ ctx, page } = await open({ width: 1280, height: 900 }));
    await page.waitForSelector('#msgs .m');
    ok(await page.evaluate(() => { const b = document.getElementById('waitBtn'), c = document.querySelector('#composer .crow'); const rb = b.getBoundingClientRect(), rc = c.getBoundingClientRect(); return rb.width > 0 && rb.bottom <= rc.top && Math.abs(rb.right - rc.right) < 24; }), '[대기생 등록] 버튼이 입력 상자 위 오른쪽(컴퓨터)');
    await page.click('#waitBtn');
    await page.waitForFunction(() => !document.getElementById('wtback').hidden && document.querySelectorAll('#wtClass option').length > 1);
    let r = await page.evaluate(() => ({ kind: document.querySelector('#wtKind button.on').textContent, who: document.getElementById('wtWho').textContent, year: document.getElementById('wtYear').value,
      opts: [...document.querySelectorAll('#wtClass option')].map(o => o.textContent), schools: [...document.querySelectorAll('#wtSchools option')].map(o => o.value) }));
    // 학원 학년도 = 12월 둘째 월요일에 바뀐다(2026-12-04 원장님 "해마다 12월 둘째 주" — 옛 기준 3월) · messenger.html wtmNowYear 와 같은 규칙
    const kst = new Date(Date.now() + 9 * 3600e3), kyr = kst.getUTCFullYear();
    const dec1 = new Date(Date.UTC(kyr, 11, 1)).getUTCDay(), mon2 = 1 + (8 - dec1) % 7 + 7;
    const nextYr = (kst.getUTCMonth() === 11 && kst.getUTCDate() >= mon2 ? kyr + 1 : kyr) + 1;
    ok(r.kind === '예비 슈스 대기' && r.who === '고희주' && +r.year === nextYr, '창 — 예비 슈스가 기본 · 저장한 사람 = 나 · 연도 = 다음 학년도(3월부터 내년) ' + r.year);
    ok(r.opts[0] === '미정' && r.opts.some(t => /고2 가 · .* · 은지T · 1명/.test(t)) && !r.opts.some(t => /고2 화정A/.test(t)), '정규 반 드롭다운 = 미정 + 정규 반(인원 표시)');
    ok(r.schools.includes('서정중') && r.schools.includes('화정고'), '학교 자동완성은 재원 명단의 학교');
    r = await page.evaluate(() => ({ g: [...document.querySelectorAll('#wtGrade option')].map(o => o.value + '=' + o.textContent).join('|'), hint: document.getElementById('wtYearHint').textContent }));
    const nowYr = nextYr - 1;
    ok(r.g === '=미정|초4=초4 · 지금 초3|초5=초5 · 지금 초4|초6=초6 · 지금 초5|중1=중1 · 지금 초6|중2=중2 · 지금 중1|중3=중3 · 지금 중2|고1=고1 · 지금 중3|고2=고2 · 지금 고1|고3=고3 · 지금 고2' && r.hint === nextYr + ' 학년도 기준 — 예) ' + nextYr + ' 고2 = 지금 고1', '학년 선택지 = 연도 기준 + 지금 학년(2027 고2 = 지금 고1 · 고3 = 지금 고2) + 안내 줄 ' + r.g);
    await page.fill('#wtYear', String(nowYr));
    r = await page.evaluate(() => ({ g: [...document.querySelectorAll('#wtGrade option')].map(o => o.textContent).slice(7).join('|'), hint: document.getElementById('wtYearHint').textContent }));
    ok(r.g === '고1|고2|고3' && r.hint === nowYr + ' 학년도 기준 — 지금 학년 그대로', '연도를 지금 학년도로 바꾸면 표기 없이 고1|고2|고3 ' + r.hint);
    await page.click('#wtKind button[data-kind="재원"]');
    ok(await page.$eval('#wtYear', e => e.value) === String(nowYr), '재원 종류 = 지금 학년도');
    await page.click('#wtKind button[data-kind="예비"]');
    ok(await page.$eval('#wtYear', e => e.value) === String(nextYr), '예비로 돌아오면 다음 학년도');
    await page.click('#wtSave');
    ok(/이름을 적어/.test(await page.locator('#wtStatus').textContent()), '이름 없이 올리면 거절');
    await page.selectOption('#wtClass', 'r001');
    ok(await page.inputValue('#wtCap') === '1', '반을 고르면 정원 = 지금 인원(1)');
    await page.fill('#wtYear', '2027'); await page.selectOption('#wtGrade', '고1'); await page.fill('#wtSchool', '화수고'); await page.fill('#wtName', '새대기'); await page.fill('#wtPhone', '010-9999-0000'); await page.fill('#wtMemo', '2월 입학 희망');
    const nMsg = await page.locator('#msgs .m').count();
    await page.click('#wtSave');
    await page.waitForFunction(() => document.getElementById('wtback').hidden);
    let w = calls.filter(c => c[0] === 'wait').pop()[1];
    ok(w.kind === '예비' && w.year === 2027 && w.grade === '고1' && w.school === '화수고' && w.name === '새대기' && w.phone_parent === '01099990000' && w.want_book === '정규' && w.want_class_id === 'r001' && /고2 가/.test(w.want_class_name) && w.cap === 1 && w.memo === '2월 입학 희망' && w.author_name === '고희주' && w.student_id === null, '저장 본문 — 연도·학년·학교·이름·연락처(숫자만)·희망 반·정원·메모·저장한 사람 ' + JSON.stringify(w));
    ok(/대기 명단에 올렸습니다/.test(await page.locator('#status').textContent()) && await page.locator('#msgs .m').count() === nMsg, '올리면 창이 닫히고 상태 줄 안내 · 대화에는 글이 안 남음');
    // 재원 슈스 반 이동 대기
    await page.click('#waitBtn');
    await page.click('#wtKind button[data-kind="재원"]');
    await page.click('#wtSave');
    ok(/학생을 골라/.test(await page.locator('#wtStatus').textContent()), '재원은 명단에서 고르지 않으면 거절');
    await page.fill('#wtName', '김민준 · 서정중 · 중3');
    await page.dispatchEvent('#wtName', 'change');
    r = await page.evaluate(() => ({ school: document.getElementById('wtSchool').value, grade: document.getElementById('wtGrade').value, phone: document.getElementById('wtPhone').value, info: document.getElementById('wtStuInfo').textContent }));
    ok(r.school === '서정중' && r.grade === '중3' && r.phone === '01012345678' && /지금 반: 가 금5:30/.test(r.info), '재원 학생을 고르면 학교·학년·연락처·지금 반이 채워짐 ' + JSON.stringify(r));
    await page.click('#wtBook button[data-book="내신"]');
    await page.selectOption('#wtClass', 'n001');
    await page.fill('#wtCap', '4');
    await page.click('#wtSave');
    await page.waitForFunction(() => document.getElementById('wtback').hidden);
    w = calls.filter(c => c[0] === 'wait').pop()[1];
    ok(w.kind === '재원' && w.student_id === 7 && w.name === '김민준' && w.want_book === '내신' && w.want_class_id === 'n001' && w.cap === 4, '재원 저장 본문 — student_id · 내신 반 · 손으로 고친 정원 ' + JSON.stringify(w));
    // 명단 보기(2026-10-29 원장님 "여기서 명단 보기를 띄울 수 있었으면")
    WAIT.unshift({ id: 400, kind: '예비', name: '이른대기', year: 2027, grade: '중3', school: '서정중', phone_parent: '01047144636', student_id: null, want_book: '정규', want_class_id: 'r001', want_class_name: '고2 가 · 수 2:00 · 은지T', cap: 3, memo: '설명회 연락', started_on: '2026-10-01', status: '대기', author_name: '이수경' });
    WAIT.push({ id: 401, kind: '예비', name: '끝난대기', year: 2027, grade: '중3', school: '가람중', phone_parent: '', student_id: null, want_book: '', want_class_id: '', want_class_name: '', cap: null, memo: '', started_on: '2026-09-01', status: '완료', author_name: '이수경' });
    await page.click('#waitBtn');
    await page.waitForFunction(() => !document.getElementById('wtback').hidden);
    ok(await page.evaluate(() => document.getElementById('wtListBox').hidden && !document.getElementById('wtForm').hidden && document.getElementById('wttitle').textContent === '대기생 등록'), '창은 등록 화면으로 열린다');
    await page.click('#wtKind button[data-kind="예비"]');
    await page.click('#wtView button[data-view="list"]');
    await page.waitForFunction(() => /\d+명/.test(document.getElementById('wtListHead').textContent));
    r = await page.evaluate(() => ({ title: document.getElementById('wttitle').textContent, form: document.getElementById('wtForm').hidden, save: document.getElementById('wtSave').hidden, head: document.getElementById('wtListHead').textContent,
      rows: [...document.querySelectorAll('#wtList .wtli')].map(e => ({ nm: e.querySelector('b').textContent, can: e.classList.contains('can'), l2: e.querySelector('.l2').textContent, memo: (e.querySelector('.memo') || {}).textContent || '', days: e.querySelector('.days').textContent })),
      foot: document.querySelector('#wtListBox .wtlfoot a').getAttribute('href') }));
    ok(r.title === '대기 명단' && r.form && r.save, '[명단 보기] — 제목이 바뀌고 등록 칸·올리기 버튼이 숨는다');
    if (process.env.SHOT){ await page.locator('#wtback .wtpanel').screenshot({ path: path.join(process.env.SHOT, 'wait-list.png') }); await page.click('#wtView button[data-view="form"]'); await page.locator('#wtback .wtpanel').screenshot({ path: path.join(process.env.SHOT, 'wait-form.png') }); await page.click('#wtView button[data-view="list"]'); }
    ok(r.rows.map(x => x.nm).join(',') === '이른대기,새대기' && /2027 예비 · 2명 · 이동 가능 1명/.test(r.head), '예비 대기만 · 대기 시작일 순 · 완료 줄 제외 · 머리 "2027 예비 · 2명 · 이동 가능 1명" ' + JSON.stringify([r.rows.map(x => x.nm), r.head]));
    ok(r.rows[0].can && /010-4714-4636/.test(r.rows[0].l2) && /희망 고2 가 · 수 2:00 · 은지T · 1명 \/ 정원 3 · 자리 있음/.test(r.rows[0].l2) && /작성자 이수경/.test(r.rows[0].l2) && r.rows[0].memo === '설명회 연락' && /일째/.test(r.rows[0].days), '정원(3) > 지금 인원(1)이면 초록 줄 + 연락처·희망 반·인원·적은 사람·메모 ' + JSON.stringify(r.rows[0]));
    ok(!r.rows[1].can && /1명 \/ 정원 1/.test(r.rows[1].l2) && /오늘부터/.test(r.rows[1].days), '정원 1 = 지금 인원 1이면 보통 줄 · 오늘 올린 줄은 "오늘부터" ' + JSON.stringify(r.rows[1]));
    ok(/superstar\.html#wait$/.test(r.foot), '전환·고치기·취소는 슈퍼스타 관리 대기 슈스 링크');
    r = await page.evaluate(() => ({ g: [...document.querySelectorAll('#wtFilt .wtfilt button')].map(b => b.textContent.replace(/\s+/g, ' ').trim()), s: [...document.querySelectorAll('#wtFilt select[data-f="fs"] option')].map(o => o.textContent), days: [...document.querySelectorAll('#wtList .wtli .days')].map(e => e.className) }));
    ok(r.g.join('|') === '전체|중31|고11' && r.s.join('|') === '전체 학교 (2곳)|서정중 · 1명|화수고 · 1명', '학년 칩 = 대기 줄의 학년(중3→고1 순) + 인원 · 학교 = 드롭다운(전체 학교 2곳 + 학교 · n명) ' + JSON.stringify(r));
    ok(r.days.join('|') === 'days|days', '1년 안 된 대기는 보통 배지(1년 넘으면 분홍 .long)', r.days.join('|'));
    await page.click('#wtFilt button[data-f="fg"][data-v="고1"]');
    r = await page.evaluate(() => ({ nm: [...document.querySelectorAll('#wtList .wtli b')].map(e => e.textContent), head: document.getElementById('wtListHead').textContent, on: document.querySelector('#wtFilt button[data-f="fg"].on').textContent }));
    ok(r.nm.join(',') === '새대기' && /2명 · 보는 중 1명/.test(r.head) && /고1/.test(r.on), '학년 고1을 고르면 그 학년만 · 머리 "2명 · 보는 중 1명" ' + JSON.stringify(r));
    await page.selectOption('#wtFilt select[data-f="fs"]', '서정중');
    ok(/고른 학년·학교에 대기 중인 학생이 없습니다/.test(await page.locator('#wtList').textContent()) && !!(await page.$('#wtFilt .clr')), '학년 고1 + 학교 서정중(드롭다운) = 없음 안내 + [전체로]');
    await page.click('#wtFilt button[data-f="fg"][data-v=""]');
    r = await page.evaluate(() => [...document.querySelectorAll('#wtList .wtli b')].map(e => e.textContent));
    ok(r.join(',') === '이른대기', '학년 전체 + 학교 서정중 = 이른대기만');
    await page.click('#wtFilt .clr');
    await page.click('#wtKind button[data-kind="재원"]');
    r = await page.evaluate(() => ({ head: document.getElementById('wtListHead').textContent, rows: [...document.querySelectorAll('#wtList .wtli')].map(e => e.querySelector('.l2').textContent) }));
    ok(/반 이동 · 1명 · 이동 가능 1명/.test(r.head) && r.rows.length === 1 && /지금 가 금5:30/.test(r.rows[0]) && /2명 \/ 정원 4 · 자리 있음/.test(r.rows[0]), '재원 알약을 누르면 반 이동 대기 명단(지금 반 · 희망 반 인원/정원 4 > 2명 = 자리 있음) ' + JSON.stringify(r));
    await page.click('#wtView button[data-view="form"]');
    ok(await page.evaluate(() => !document.getElementById('wtForm').hidden && document.getElementById('wtListBox').hidden && document.getElementById('wtCnt').hidden && document.getElementById('wttitle').textContent === '대기생 등록'), '[등록]으로 돌아온다(인원 줄은 숨김)');
    await page.click('#wtClose');
    // 표 없음(마이그레이션 전)
    waitMissing = true;
    await page.click('#waitBtn'); await page.click('#wtKind button[data-kind="예비"]'); await page.fill('#wtName', '아무개'); await page.click('#wtSave');
    await page.waitForFunction(() => /202610290001/.test(document.getElementById('wtStatus').textContent));
    ok(true, '표가 없으면 마이그레이션 안내');
    waitMissing = false;
    await ctx.close();
  }


  console.log('㉘-2 [입학상담] 글 → 대기 슈스 자동 등록 (2026-12-30 원장님)');
  {
    WAIT.length = 0;
    ({ ctx, page } = await open({ width: 390, height: 844 }));
    await page.waitForSelector('#msgs .m');
    const waits = () => calls.filter(c => c[0] === 'wait');
    const base = waits().length, post = async t => { await page.fill('#inp', t); await page.click('#tags [data-tag="입학상담"]'); };
    await post('무원고 예비고2 이충현, 행신고 예비고3 이장현 등원 문의입니다. 회신 부탁드립니다! 010-6433-9699');
    await page.waitForFunction(() => /이충현 · 무원고 · \d{4} 고2/.test(document.getElementById('ahint').textContent));
    ok(/이장현 · 행신고 · \d{4} 고3/.test(await page.textContent('#ahint')) && /010-6433-9699/.test(await page.textContent('#ahint')), '보내기 전 안내 줄에 읽은 학생 두 명·번호');
    ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '휴대폰 가로 넘침 없음');
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/cs-hint.png' });
    await page.click('#send');
    await page.waitForFunction(() => /이충현, 이장현 학생을 대기 슈스/.test(document.getElementById('status').textContent));
    let w = waits()[base][1];
    ok(w.length === 2 && w[0].name === '이충현' && w[0].school === '무원고' && w[0].grade === '고2' && w[0].phone_parent === '01064339699' && w[0].cs_stage === '문의' && w[0].kind === '예비' && /등원 문의/.test(w[0].cs_note) && w[0].cs_log.length === 1 && w[1].grade === '고3', '보내면 예비 명단에 두 줄 · 문의 단계 · 글은 상담 내용으로');
    await post('무원고2 이충현 010-6433-9699'); await page.click('#send');
    await page.waitForFunction(() => /이미 대기 슈스에 있어/.test(document.getElementById('status').textContent));
    ok(waits().length === base + 1, '이미 대기 중인 같은 학생은 다시 올리지 않음');
    await post('화정고2 최치원 010-4460-8422');
    await page.waitForSelector('#ahint [data-cstog]'); await page.click('#ahint [data-cstog]');
    ok(/올리지 않습니다/.test(await page.textContent('#ahint')), '[올리지 않기]');
    await page.click('#send'); await page.waitForFunction(() => !document.getElementById('inp').value); await page.waitForTimeout(400);
    ok(waits().length === base + 1, '끄고 보내면 글만 감');
    await post('예비고1(지축중) 등원 문의입니다. 어머니 번호 010-4618-5940'); await page.click('#send');
    await page.waitForFunction(() => !document.getElementById('wtback').hidden);
    ok(await page.evaluate(() => document.getElementById('wtPhone').value === '010-4618-5940' && !document.getElementById('wtName').value) && waits().length === base + 1, '이름이 없으면 등록 창을 번호와 함께 연다');
    await ctx.close(); WAIT.length = 0;
  }

  console.log('㉙ DM(쪽지) 보내기 — 받는 사람의 업무 진행 상황에 쌓이고 [확인]으로 끝남 (2026-10-29 원장님)');
  {
    ({ ctx, page } = await open({ width: 1280, height: 900 }));
    await page.waitForSelector('#msgs .m');
    ok(await page.evaluate(() => { const n = document.getElementById('noteBtn'), w = document.getElementById('waitBtn'); const rn = n.getBoundingClientRect(), rw = w.getBoundingClientRect(); return rn.width > 0 && Math.abs(rn.top - rw.top) < 4 && rn.right <= rw.left; }), '[쪽지 보내기] 버튼이 [대기생 등록] 왼쪽 같은 줄');
    ok(await page.evaluate(() => { const a = document.getElementById('suusBtn'), n = document.getElementById('noteBtn'); const ra = a.getBoundingClientRect(), rn = n.getBoundingClientRect(); return ra.width > 0 && Math.abs(ra.top - rn.top) < 4 && ra.right <= rn.left && /superstar\.html#link$/.test(a.href) && a.target === '_blank'; }), '[슈스 검색] 링크가 [DM 보내기] 왼쪽 같은 줄 · 슈스 링크 탭 새 탭');
    await page.click('#noteBtn');
    await page.waitForFunction(() => !document.getElementById('ntback').hidden);
    let r = await page.evaluate(() => ({ groups: [...document.querySelectorAll('#ntchips .ntg')].map(e => e.textContent), chips: [...document.querySelectorAll('#ntchips button')].map(b => b.textContent), cnt: document.getElementById('ntcnt').textContent, dis: document.getElementById('ntSend').disabled }));
    ok(r.groups.join('|') === '선생님' && r.chips.join(',') === '김지원,이수경,이은지' && /골라 주십시오/.test(r.cnt) && r.dis, '창 — 나를 뺀 사람 칩(선생님 묶음, 가나다) · 조교는 나뿐이라 묶음 없음 · 받는 사람 없으면 보내기 잠김 ' + JSON.stringify(r));
    await page.click('#ntq button[data-q="tch"]');
    ok(await page.evaluate(() => document.querySelectorAll('#ntchips button.on').length === 3 && /받는 사람 3명/.test(document.getElementById('ntcnt').textContent)), '[선생님 모두] → 3명');
    await page.click('#ntq button[data-q="none"]');
    ok(await page.evaluate(() => document.querySelectorAll('#ntchips button.on').length === 0), '[비우기] → 0명');
    await page.click(`#ntchips button[data-nt="${EUNJI}"]`); await page.click(`#ntchips button[data-nt="${BOSS}"]`);
    ok(await page.evaluate(() => document.getElementById('ntcnt').textContent === '받는 사람 2명 · 이수경, 이은지' && !document.getElementById('ntSend').disabled), '칩을 눌러 두 명 고름 → "받는 사람 2명 · 이수경, 이은지"');
    if (process.env.SHOT){ await page.fill('#ntText', '내일 3시 회의실 예약 부탁드립니다'); await page.screenshot({ path: path.join(process.env.SHOT, 'note.png') }); await page.fill('#ntText', ''); }
    await page.click(`#ntchips button[data-nt="${BOSS}"]`);
    ok(await page.evaluate(() => document.getElementById('ntcnt').textContent === '받는 사람 1명 · 이은지'), '같은 칩을 다시 누르면 빠짐');
    await page.click('#ntSend');
    ok(/DM 내용을 적어/.test(await page.locator('#ntStatus').textContent()), '내용 없이 보내면 거절');
    const nMsg = await page.locator('#msgs .m').count();
    await page.fill('#ntText', '내일 3시 회의실 예약 부탁드립니다');
    await page.click('#ntSend');
    await page.waitForFunction(() => document.getElementById('ntback').hidden);
    const nt = calls.filter(c => c[0] === 'note').pop()[1];
    ok(nt.p_to.length === 1 && nt.p_to[0] === EUNJI && nt.p_text === '내일 3시 회의실 예약 부탁드립니다', '보내기 → msg_note_send(p_to·p_text) ' + JSON.stringify(nt));
    ok(/1명에게 DM을 보냈습니다/.test(await page.locator('#status').textContent()) && await page.locator('#msgs .m').count() === nMsg, '보내면 창이 닫히고 상태 줄 안내 · 대화에는 글이 안 남음');
    const noteId = TASKS.filter(t => t.note).pop().id;
    for (let i = 0; i < 40 && !calls.some(c => c[0] === 'fn' && c[1].action === 'hand' && c[1].task_id === noteId); i++) await sleep(100);
    ok(calls.some(c => c[0] === 'fn' && c[1].action === 'hand' && c[1].task_id === noteId), '받는 사람 휴대폰 알림(hand)을 부름');
    await page.click('#tabBoard');
    await page.click(`#pchips [data-pick="${EUNJI}"]`);
    r = await page.evaluate(id => { const sec = document.querySelector(`.pc[data-person="${id}"]`); const ci = [...sec.querySelectorAll('.ci')].find(x => x.querySelector('.notem')); return ci ? { ttl: ci.querySelector('.ttl').textContent, meta: ci.querySelector('.meta').textContent, bx: ci.querySelector('.bx').disabled, ack: !!ci.querySelector('.ack'), cnt: sec.querySelector('.pcnt').textContent } : null; }, EUNJI);
    if (process.env.SHOT) await page.screenshot({ path: path.join(process.env.SHOT, 'note-card.png') });
    ok(r && /회의실 예약/.test(r.ttl) && /^DM 고희주 · /.test(r.meta) && r.bx && !r.ack, '이은지 카드에 "DM 고희주" 줄 — 남은 일로 세고 내가 체크·확인은 못 함 ' + JSON.stringify(r));
    ok(await page.evaluate(a => !!document.querySelector(`.pc[data-person="${a[0]}"] .ph1 button[data-note="${a[0]}"]`) && !document.querySelector(`.pc[data-person="${a[1]}"] .ph1 button[data-note]`), [EUNJI, ME]), '남의 카드 머리에만 [쪽지] 버튼(내 카드에는 없음)');
    await page.click(`.pc[data-person="${EUNJI}"] .ph1 button[data-note]`);
    await page.waitForFunction(() => !document.getElementById('ntback').hidden);
    ok(await page.evaluate(() => document.getElementById('ntcnt').textContent === '받는 사람 1명 · 이은지' && document.activeElement === document.getElementById('ntText')), '카드 머리 [쪽지] → 그 사람이 미리 골라지고 글 칸에 커서');
    await page.keyboard.press('Escape');
    ok(await page.evaluate(() => document.getElementById('ntback').hidden), 'Esc 로 닫힘');
    // 파일 첨부 · 캡처 붙여넣기(202610290004) — 올린 뒤 경로만 p_files 로, 카드에 미리보기·파일 칩
    await page.click('#noteBtn'); await page.click(`#ntchips button[data-nt="${EUNJI}"]`);
    await page.setInputFiles('#ntFile', [{ name: '회의록.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 dm') }]);
    const png2 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    ok(await page.evaluate(b64 => { const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); const dt = new DataTransfer(); dt.items.add(new File([u], 'image.png', { type: 'image/png' })); const ev = new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }); const el = document.getElementById('ntText'); el.focus(); el.dispatchEvent(ev); return ev.defaultPrevented; }, png2), 'DM 창에서 그림 붙여넣기 = 기본 동작 막음');
    r = await page.evaluate(() => ({ chips: [...document.querySelectorAll('#ntPend .pf')].map(x => x.textContent.trim()), img: !!document.querySelector('#ntPend .pf.pimg img'), st: document.getElementById('ntStatus').textContent, mainPend: document.querySelectorAll('#pend .pf').length }));
    ok(r.chips.length === 2 && /회의록\.pdf/.test(r.chips[0]) && /^캡처_\d{4}_\d{6}\.png/.test(r.chips[1]) && r.img && /그림을 붙였습니다/.test(r.st) && r.mainPend === 0, '파일 첨부 + 캡처(이름 캡처_MMDD_hhmmss) 칩 2개 · 메시지 입력 상자에는 안 들어감 ' + JSON.stringify(r));
    await page.click('#ntPend [data-ntrm="1"]');
    ok(await page.evaluate(() => document.querySelectorAll('#ntPend .pf').length === 1), '× 로 칩 빼기');
    ok(await page.evaluate(b64 => { const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); const dt = new DataTransfer(); dt.items.add(new File([u], 'image.png', { type: 'image/png' })); const ev = new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }); document.body.dispatchEvent(ev); return document.querySelectorAll('#ntPend .pf').length === 2 && document.querySelectorAll('#pend .pf').length === 0; }, png2), '창이 열려 있으면 어디서 붙여 넣어도 DM 첨부로 — 대화 입력 상자에는 안 붙음(Codex 검토)');
    const upBefore = calls.filter(c => c[0] === 'up').length;
    await page.click('#ntSend');   // 글 없이 파일만
    await page.waitForFunction(() => document.getElementById('ntback').hidden);
    const ntf = calls.filter(c => c[0] === 'note').pop()[1], ups = calls.filter(c => c[0] === 'up').slice(upBefore);
    ok(ups.length === 2 && ntf.p_text === '' && ntf.p_files.length === 2 && ntf.p_files.every((f, i) => f.path === ups[i][1] && /^m\/\d{6}\/[A-Za-z0-9]{24}\./.test(f.path)) && ntf.p_files[0].name === '회의록.pdf' && ntf.p_files[1].mime === 'image/png', '파일을 먼저 올리고(경로 m/년월/무작위24자) p_files 로 보냄 — 글은 비어도 됨 ' + JSON.stringify(ntf.p_files));
    await page.click('#tabBoard'); await page.click(`#pchips [data-pick="${EUNJI}"]`);
    r = await page.evaluate(id => { const ci = [...document.querySelectorAll(`.pc[data-person="${id}"] .ci`)].find(x => x.querySelector('.files')); return ci ? { ttl: ci.querySelector('.ttl').textContent, file: ci.querySelector('.files .file') && ci.querySelector('.files .file').textContent, thumb: !!ci.querySelector('.files .thumb') } : null; }, EUNJI);
    ok(r && r.ttl === '파일 확인' && /회의록\.pdf/.test(r.file) && r.thumb, '이은지 카드에 "파일 확인" DM — 파일 칩 + 그림 미리보기 ' + JSON.stringify(r));
    await page.waitForSelector(`.pc[data-person="${EUNJI}"] .files .thumb img`, { timeout: 5000 });
    ok(calls.some(c => c[0] === 'get' && /\.png$/.test(c[1])), '그림은 교사 신분으로 받아 미리보기');
    await page.click(`.pc[data-person="${EUNJI}"] .files .thumb`);
    ok(await page.evaluate(() => !document.getElementById('lbback').hidden), '미리보기를 누르면 크게 보기 창');
    await page.keyboard.press('Escape');
    await page.click('#tabChat');
    // 받는 쪽 — 이은지가 나에게 보낸 쪽지가 폴링으로 내 카드에 오고 [확인]으로 끝난다
    { const now = ts(); TASKS.push({ id: ++tid, message_id: null, assignee: ME, assignee_name: '고희주', requester: EUNJI, requester_name: '이은지', text: '복사기 토너 주문 부탁해요', status: '대기', done_by_name: null, done_at: null, seen_at: null, ack_only: true, note: true, cancel_reason: '', due_at: null, due_note: '', history: [], hand_push: null, hand_by: EUNJI, created_at: now, updated_at: now }); }
    const myNote = tid;
    await page.waitForFunction(a => !!document.querySelector(`.pc[data-person="${a[1]}"] .ci button[data-ack="${a[0]}"]`), [myNote, ME], { timeout: 8000 });
    await page.click(`#pchips [data-pick="${ME}"]`);
    r = await page.evaluate(a => { const ci = document.querySelector(`.pc[data-person="${a[1]}"] .ci button[data-ack="${a[0]}"]`).closest('.ci'); return { meta: ci.querySelector('.meta').textContent, bx: ci.querySelector('.bx').disabled, cx: !!ci.querySelector('[data-cx]') }; }, [myNote, ME]);
    ok(/^DM 이은지 · /.test(r.meta) && !r.bx, '받은 DM이 내 카드에 "DM 이은지" + [확인] ' + JSON.stringify(r));
    await page.click(`.pc[data-person="${ME}"] .ci button[data-ack="${myNote}"]`);
    await page.waitForFunction(a => !!document.querySelector(`.pc[data-person="${a[1]}"] .ci.d button[data-tk="${a[0]}"]`), [myNote, ME]);
    const sn = calls.filter(c => c[0] === 'seen').pop()[1];
    ok(sn.p_id === myNote && TASKS.find(t => t.id === myNote).status === '완료', '[확인] → msg_task_seen → 쪽지는 확인이 곧 완료');
    ok(await page.evaluate(a => /DM 이은지 · 완료/.test(document.querySelector(`.pc[data-person="${a[1]}"] .ci.d button[data-tk="${a[0]}"]`).closest('.ci').querySelector('.meta').textContent) && document.getElementById('cxback').hidden, [myNote, ME]), '완료 줄로 내려가고(DM 이은지 · 완료) 체크리스트 창은 열리지 않음');
    // 함수 없음(마이그레이션 전)
    noteMissing = true;
    await page.click('#noteBtn'); await page.click(`#ntchips button[data-nt="${EUNJI}"]`); await page.fill('#ntText', 'x'); await page.click('#ntSend');
    await page.waitForFunction(() => /202610290003/.test(document.getElementById('ntStatus').textContent));
    ok(true, '함수가 없으면 마이그레이션 안내');
    noteMissing = false;
    await page.click('#ntClose');
    await ctx.close();
  }

  console.log('㉚ 내 업무 기록 — 내가 끝낸 일 돌아보기 (2026-10-29 원장님)');
  {
    TASKS.length = 0;
    const m1 = addMsg(EUNJI, '교재 주문 @고희주', [], ago(30));
    const mk = (over, assignee, text, status, doneAgoH, more) => { const now = ts(); const k = Object.assign({ id: ++tid, message_id: null, assignee, assignee_name: NAME[assignee], requester: EUNJI, requester_name: '이은지', text, status, done_by_name: '고희주', done_at: ago(doneAgoH), seen_at: null, ack_only: false, note: false, cancel_reason: '', due_at: null, due_note: '', history: [], hand_push: null, created_at: now, updated_at: now }, more || {}); TASKS.push(k); return k; };
    const k1 = mk(0, ME, '교재 주문', '완료', 1, { message_id: m1.id });
    mk(0, ME, '복사기 토너 주문 부탁해요\n① 검정 2개\n② 컬러 1개 — https://example.com/toner', '완료', 2, { note: true, requester_name: '이은지' });
    mk(0, ME, '시험지 복사', '취소', 3, { cancel_reason: '다른 사람이 처리함' });
    mk(0, ME, '지난달 정산', '완료', 40 * 24);
    mk(0, ME, '아직 남은 일', '대기', 0, { done_at: null, done_by_name: null });
    mk(0, EUNJI, '남의 완료', '완료', 1);
    ({ ctx, page } = await open({ width: 1280, height: 900 }));
    await page.waitForSelector('#msgs .m');
    await page.click('#tabBoard');
    ok(await page.evaluate(a => !!document.querySelector(`.pc[data-person="${a[0]}"] #histLink`) && !document.querySelector(`.pc[data-person="${a[1]}"] button[data-hist]`) && document.querySelectorAll('[data-hist]').length === 1, [ME, EUNJI]), '[내 업무 기록] 입구는 내 구역 맨 아래에만');
    await page.click('#histLink');
    await page.waitForFunction(() => !document.getElementById('hsback').hidden && document.querySelectorAll('#hstiles .hstile').length === 3);
    let r = await page.evaluate(() => ({ tiles: [...document.querySelectorAll('#hstiles .hstile')].map(t => t.querySelector('b').textContent + ' ' + t.querySelector('span').textContent), line: document.getElementById('hsline').textContent,
      days: [...document.querySelectorAll('#hslist .hsday')].map(d => d.textContent), rows: [...document.querySelectorAll('#hslist .hsrow')].map(x => [x.classList.contains('x'), x.querySelector('.hb > div').textContent, x.querySelector('.hmeta').textContent]), more: document.getElementById('hsMore').hidden }));
    const q = calls.filter(c => c[0] === 'tasksq').length;
    ok(r.tiles.join('|') === '2 이번 주 완료|2 이번 달 완료|3 전체 완료' && /지금까지 3개의 일을 끝냈습니다/.test(r.line), '타일 — 이번 주 2 · 이번 달 2 · 전체 3(취소·남은 일·남의 일 제외) ' + JSON.stringify(r.tiles));
    // 자정 전후(한국 시각)에 돌리면 1·2·3시간 전이 오늘·어제로 갈릴 수 있어 기대 머리를 날짜별로 다시 만든다
    const kymd = iso => new Date(Date.parse(iso) + 9 * 3600e3).toISOString().slice(0, 10), tdy = kymd(ts());
    const exp = {}; [[ago(1), '완료'], [ago(2), '완료'], [ago(3), '취소'], [ago(40 * 24), '완료']].forEach(([at, st]) => { const d = kymd(at); exp[d] = exp[d] || { f: 0, x: 0 }; exp[d][st === '완료' ? 'f' : 'x']++; });
    const expDays = Object.keys(exp).sort().reverse().map(d => parseInt(d.slice(5, 7), 10) + '/' + parseInt(d.slice(8, 10), 10) + ' (' + '일월화수목금토'[new Date(d + 'T00:00:00Z').getUTCDay()] + ')' + (d === tdy ? ' · 오늘' : '') + ' · 완료 ' + exp[d].f + (exp[d].x ? ' · 취소 ' + exp[d].x : ''));
    ok(JSON.stringify(r.days) === JSON.stringify(expDays), '날짜별 묶음 — 오늘(완료 2 · 취소 1) → 40일 전(완료 1), 자정 근처면 날짜가 갈림 ' + JSON.stringify(r.days));
    ok(r.rows.length === 4 && r.rows[0][1] === '교재 주문' && /^이은지 · 완료 오/.test(r.rows[0][2]) && /대화에서 보기/.test(r.rows[0][2]) && r.rows[1][1] === '복사기 토너 주문 부탁해요' && /^DM 이은지 · 완료/.test(r.rows[1][2]) && r.rows[2][0] && /취소 오.*사유: 다른 사람이 처리함/.test(r.rows[2][2]) && !/대화에서 보기/.test(r.rows[2][2]) && r.rows[3][1] === '지난달 정산', '줄 — 최근 것부터 · 쪽지 표시 · 취소는 ×와 사유 · 메시지가 있는 것만 [대화에서 보기] ' + JSON.stringify(r.rows));
    ok(r.more, '100개 안이면 [더 보기] 없음');
    r = await page.evaluate(() => { const rows = [...document.querySelectorAll('#hslist .hsrow')]; return { steps: rows[1].querySelectorAll('.hdet .steps li').length, link: !!rows[1].querySelector('.hdet .ilk'), none: rows.filter(x => x.querySelector('.hdet')).length }; });
    ok(r.steps === 2 && r.link && r.none === 1, '여러 줄 쪽지는 기록에서도 단계·링크를 펼쳐 보여 준다(한 줄짜리는 펼침 없음) ' + JSON.stringify(r));
    if (process.env.SHOT) await page.screenshot({ path: path.join(process.env.SHOT, 'history.png') });
    await page.click('#hslist button[data-go]');
    await page.waitForFunction(() => document.getElementById('hsback').hidden);
    ok(await page.evaluate(() => document.body.dataset.tab === 'chat'), '[대화에서 보기] → 창이 닫히고 그 메시지로(채팅 보기)');
    await page.click('#tabBoard'); await page.click('#histLink');
    await page.waitForFunction(() => !document.getElementById('hsback').hidden && document.querySelectorAll('#hslist .hsrow').length === 4);
    await page.keyboard.press('Escape');
    ok(await page.evaluate(() => document.getElementById('hsback').hidden), 'Esc 로 닫힘');
    await ctx.close();
  }

  console.log('㉛ 내 출퇴근 기록 — 같은 창의 둘째 탭, 본인 것만 (2026-10-29 원장님 "본인에게만 보이는 출퇴근 이력")');
  {
    PLOGS.length = 0;
    // 근무일(새벽 5시 경계) 기준 오늘·어제·지난달 15일에 기록을 둔다 — 시각은 한국 시각 고정(strings)
    const wy = new Date(Date.now() - 5 * 3600e3 + 9 * 3600e3).toISOString().slice(0, 10);
    const dayOf = (y, n) => { const d = new Date(y + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
    const yday = dayOf(wy, -1), pm = (() => { const d = new Date(wy.slice(0, 7) + '-01T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() - 1); return d.toISOString().slice(0, 8) + '15'; })();
    const at = (y, hm) => new Date(y + 'T' + hm + ':00+09:00').toISOString();
    let pid = 500;
    const plog = (y, hm, on, loc) => PLOGS.push({ id: ++pid, user_id: ME, name: '고희주', is_on: on, loc, at: at(y, hm) });
    plog(wy, '15:40', true, '본원'); plog(wy, '18:00', true, '화정센터'); plog(wy, '22:05', false, '화정센터');   // 오늘 — 센터 옮김 포함 6시간 25분
    plog(yday, '16:00', true, '본원');                                                                              // 어제 — 퇴근 기록 없음
    plog(pm, '16:00', true, '본원'); plog(pm, '20:00', false, '본원');                                             // 지난달 — 4시간
    PLOGS.push({ id: ++pid, user_id: EUNJI, name: '이은지', is_on: true, loc: '본원', at: at(wy, '14:00') });        // 남의 기록 — 안 보여야 한다
    ({ ctx, page } = await open({ width: 1280, height: 900 }));
    await page.waitForSelector('#msgs .m');
    await page.click('#tabBoard');
    ok(await page.evaluate(() => /출퇴근 기록/.test(document.querySelector('#histLink .meta').textContent)), '입구 설명에 출퇴근 기록');
    await page.click('#histLink');
    await page.waitForFunction(() => !document.getElementById('hsback').hidden && document.querySelectorAll('#hstiles .hstile').length === 3);
    ok(await page.evaluate(() => document.querySelectorAll('#hstabs button').length === 2 && document.querySelector('#hstabs button.on').dataset.hs === 'task' && document.getElementById('hstitle').textContent === '내 업무 기록'), '처음은 업무 기록 탭');
    calls.length = 0;
    await page.click('#hstabs button[data-hs="work"]');
    await page.waitForFunction(() => document.getElementById('hstitle').textContent === '내 출퇴근 기록' && document.querySelectorAll('#hslist .hwr').length === 4);
    const r = await page.evaluate(() => ({ tiles: [...document.querySelectorAll('#hstiles .hwt')].map(t => t.querySelector('.v').textContent + ' ' + t.querySelector('.lb').textContent), line: document.getElementById('hsline').textContent,
      days: [...document.querySelectorAll('#hslist .hwday .hd')].map(d => d.textContent.replace(/\s+/g, ' ').trim()), rows: [...document.querySelectorAll('#hslist .hwr')].map(x => [x.className, x.textContent.replace(/\s+/g, ' ').trim(), [...x.querySelectorAll('.g3 .v')].map(v => v.textContent), x.querySelector('.st') ? x.querySelector('.st').textContent : '']),
      note: document.getElementById('hsnote').textContent, link: !!document.querySelector('#hsnote a[href="worklog.html"]'), more: document.getElementById('hsMore').hidden, moreTxt: document.getElementById('hsMore').textContent,
      lineCls: document.getElementById('hsline').className, tileCls: [...document.querySelectorAll('#hstiles .hwt')].map(t => t.className), panel: getComputedStyle(document.querySelector('#hsback .ppanel')).maxWidth, seg: document.querySelector('#hstabs button.on').textContent, closeTop: !!document.querySelector('#hsback .wthead #hsClose') }));
    const sameWeek = (() => { const k = new Date(wy + 'T00:00:00Z').getUTCDay(); const wed = dayOf(wy, (k === 1 || k === 2) ? 3 - k : -((k - 3 + 7) % 7)); return yday >= wed; })();
    ok(r.tiles.length === 4 && /^6시간 25분 이번 주 · 1일$/.test(r.tiles[0]) && /^0분 지난주 · 0일$/.test(r.tiles[1]) && /^6시간 25분 이번 달 · 1일$/.test(r.tiles[2]) && /^4시간 지난달 · 1일$/.test(r.tiles[3]), '타일 넷 — 이번 주 6시간 25분 · 지난주 0분(퇴근 없는 어제는 0) · 이번 달 6시간 25분 · 지난달 4시간 ' + JSON.stringify(r.tiles) + (sameWeek ? '' : ' (어제는 지난 주)'));
    const mob = await page.evaluate(() => { const c = [...document.querySelectorAll('#hstiles .hwt')].map(e => e.getBoundingClientRect()); return { cols: new Set(c.map(x => Math.round(x.left))).size, bg: getComputedStyle(document.querySelector('#hstiles .hwt.top')).backgroundColor }; });
    ok(mob.cols === 2 && mob.bg === 'rgb(234, 241, 236)', '이번 주 카드 — 2열 격자에 배경 #eaf1ec(전용 클래스 top) ' + JSON.stringify(mob));
    ok(r.panel === '516px' && r.closeTop && r.seg === '출퇴근 기록' && r.tileCls.join(',') === 'hwt top,hwt zero,hwt,hwt' && /hwst miss/.test(r.lineCls), '디자인 1a — 폭 516·머리 원형 닫기·세그먼트 탭·이번 주 강조 카드·누락 상태 문구(분홍) ' + JSON.stringify([r.panel, r.tileCls, r.lineCls]));
    const ydMd = parseInt(yday.slice(5, 7), 10) + '/' + parseInt(yday.slice(8, 10), 10);
    ok(r.line.includes('퇴근을 누르지 않은 날이 1일 있어요 (' + ydMd + ')') && /합계에 들어가지 않습니다/.test(r.line), '상태 문구 — 퇴근 안 누른 날 1일 + 날짜 ' + r.line);
    ok(r.days.length === 3 && /오늘.*6시간 25분$/.test(r.days[0]) && /퇴근 기록 없음$/.test(r.days[1]) && !/오늘/.test(r.days[1]) && /4시간$/.test(r.days[2]), '날짜별 묶음 — 오늘(6시간 25분) → 어제(퇴근 기록 없음) → 지난달(4시간) ' + JSON.stringify(r.days));
    ok(r.rows[0][0] === 'hwr' && /화정센터/.test(r.rows[0][1]) && r.rows[0][2].join('|') === '오후 6:00|오후 10:05|4시간 5분' && r.rows[0][3] === '', '오늘 첫 줄 — 화정센터 · 출근 오후 6:00 / 퇴근 오후 10:05 / 근무 4시간 5분 ' + JSON.stringify(r.rows[0]));
    ok(r.rows[1][0] === 'hwr' && /본원/.test(r.rows[1][1]) && r.rows[1][2].join('|') === '오후 3:40|오후 6:00|2시간 20분' && r.rows[1][3] === '센터 옮김', '오늘 둘째 줄 — 본원 · 센터 옮김 칩 · 2시간 20분 ' + JSON.stringify(r.rows[1]));
    ok(r.rows[2][0] === 'hwr miss' && r.rows[2][2].join('|') === '오후 4:00|기록 없음|?' && r.rows[2][3] === '퇴근 기록 누락', '어제 — 분홍 줄 · 퇴근 기록 누락 칩 · 퇴근 "기록 없음" · 근무 "?" ' + JSON.stringify(r.rows[2]));
    ok(!JSON.stringify(r.rows).includes('오후 2:00'), '남의 기록(이은지 오후 2:00)은 보이지 않는다');
    ok(/조교 근무 일지/.test(r.note) && r.link && /누른 그대로/.test(r.note), '조교 안내 — 급여용 시간은 근무 일지로(링크) ' + r.note);
    ok(!r.more && r.moreTxt === '지난 달 더 보기', '[지난 달 더 보기] 버튼');
    const sent = (calls.filter(c => c[0] === 'plog').pop() || [])[1] || '';
    ok(sent && new RegExp('user_id=eq\\.' + ME).test(sent) && /select=is_on,loc,at/.test(sent) && /at=gte\./.test(sent), '조회는 내 줄만(user_id=eq.나) ' + sent);
    if (process.env.SHOT) await page.screenshot({ path: path.join(process.env.SHOT, 'work-history.png') });
    await page.click('#hsMore');
    await page.waitForFunction(() => !document.getElementById('hsMore').disabled && document.getElementById('hsMore').textContent === '지난 달 더 보기');
    await page.waitForTimeout(150);
    ok(calls.filter(c => c[0] === 'plog' && /at=lt\./.test(c[1])).length === 1 && await page.evaluate(() => document.querySelectorAll('#hslist .hwr').length === 4 && !document.getElementById('hsMore').hidden), '더 보기 — 한 달 앞 구간만 다시 받고(at=lt), 기록 없어 줄 그대로, 버튼은 남음(12달까지)');
    await page.click('#hstabs button[data-hs="task"]');
    await page.waitForFunction(() => document.getElementById('hstitle').textContent === '내 업무 기록' && document.querySelectorAll('#hslist .hsrow').length === 4 && document.getElementById('hsMore').hidden);
    ok(await page.evaluate(() => /수업 기록 줄은/.test(document.getElementById('hsnote').textContent) && document.querySelector('#hstabs button.on').dataset.hs === 'task' && document.getElementById('hstiles').className === 'hstiles' && document.getElementById('hsline').className === 'hsline'), '업무 기록 탭으로 돌아오면 안내·목록·타일 모양도 돌아온다');
    // Codex 검토 — 월·화의 '이번 주'는 다가오는 수요일이 아니라 지난 수요일부터 (weekWed는 수업 주차용)
    ok(await page.evaluate(() => { const f = window.__hsWeekStart; return f('2026-11-02') === '2026-10-28' && f('2026-11-03') === '2026-10-28' && f('2026-11-04') === '2026-11-04' && f('2026-11-08') === '2026-11-04'; }), '월·화의 이번 주 시작은 지난 수요일(11/2·11/3 → 10/28), 수~일은 그 주 수요일');
    // Codex 검토 — [지난 달 더 보기] 응답이 오기 전에 탭을 옮겼다 돌아와도 옛 구간이 새 목록에 섞이지 않는다
    slowPlog = true;
    await page.click('#hstabs button[data-hs="work"]');
    await page.waitForFunction(() => document.getElementById('hstitle').textContent === '내 출퇴근 기록' && document.querySelectorAll('#hslist .hwr').length === 4);
    await page.click('#hsMore');                       // 느린 응답(0.8초) 시작
    await page.click('#hstabs button[data-hs="task"]');
    await page.click('#hstabs button[data-hs="work"]'); // 돌아오면 첫 조회가 앞 요청에 막히지 않고 다시 돈다
    await page.waitForTimeout(1300);
    ok(await page.evaluate(() => document.querySelectorAll('#hslist .hwr').length === 4 && document.querySelectorAll('#hstiles .hwt')[2].querySelector('.v').textContent === '6시간 25분' && !document.getElementById('hsMore').disabled), '탭을 옮겼다 돌아와도 최근 기록·합계 그대로, [더 보기] 다시 눌림');
    slowPlog = false;
    await page.keyboard.press('Escape');
    await ctx.close();
  }

  console.log('㉜ 슈콩이 요청 — 슈국 스케쥴의 같은 창을 연다 (2026-12-10 원장님)');
  {
    ({ ctx, page } = await open({ width: 390, height: 844 }));
    await page.waitForSelector('#msgs .m');
    const r = await page.evaluate(() => { const a = document.getElementById('reqBtn'), w = document.querySelector('.wrow'); return { tag: a.tagName, href: a.href, tgt: a.target, txt: a.textContent.trim(), first: w.firstElementChild === a, rows: [...w.children].map(e => Math.round(e.getBoundingClientRect().height)) }; });
    ok(r.tag === 'A' && r.href === 'https://coke4497-sys.github.io/shueguk-report/timetable.html?req=1' && r.tgt === '_blank' && r.txt === '슈콩이 요청' && r.first, '[슈콩이 요청] = 슈국 스케쥴 창(timetable.html?req=1) 새 탭, 줄 맨 앞 ' + JSON.stringify(r));
    ok(r.rows.every(h => h === r.rows[0] && h < 40), '휴대폰 390px에서 버튼 넷이 같은 높이 한 줄 ' + JSON.stringify(r.rows));
    await ctx.close();
  }

  console.log('㉝ 폴링 정리 — 쓰는 중 6초 · 쉬는 창 30초 · 가려진 창 60초, 작은 표는 12초 (2026-12-16 원장님)');
  {
    ({ ctx, page } = await open(null, { pollCfg: true }));   // 실제 기본값 그대로(검사용 덮어쓰기 없이)
    await page.waitForSelector('#msgs .m');
    const cfg = await page.evaluate(() => window.__msgPoll.cfg);
    ok(cfg.on === 6000 && cfg.idle === 30000 && cfg.off === 60000 && cfg.idleAfter === 300000 && cfg.small === 12000 && cfg.home === 300000, '기본값 — 6초 / 30초 / 60초 · 쉬는 기준 5분 · 작은 표 12초 · 기본 센터 5분 ' + JSON.stringify(cfg));
    ok(await page.evaluate(() => window.__msgPoll.ms() === 6000 && !window.__msgPoll.idle()), '쓰는 중에는 6초마다');
    ok(await page.evaluate(() => { window.__msgPoll.act(Date.now() - 6 * 60000); return window.__msgPoll.idle() && window.__msgPoll.ms() === 30000; }), '창은 떠 있어도 5분 넘게 손대지 않으면 30초마다');
    const before = calls.length;
    await page.mouse.wheel(0, 10);                            // 손을 대면 다시 빠르게 + 바로 한 번
    await page.waitForTimeout(300);
    ok(await page.evaluate(() => !window.__msgPoll.idle() && window.__msgPoll.ms() === 6000), '손을 대면 다시 6초마다');
    ok(calls.slice(before).some(c => c[0] === 'reads' || c[0] === 'presq') || calls.length > before, '쉬던 창은 손을 대는 즉시 한 번 받아 온다');
    ok(await page.evaluate(() => { const d = Object.getOwnPropertyDescriptor(Document.prototype, 'hidden'); Object.defineProperty(document, 'hidden', { configurable: true, value: true }); const v = window.__msgPoll.ms(); Object.defineProperty(document, 'hidden', d || { configurable: true, value: false }); return v === 60000; }), '다른 탭·화면이 꺼지면 60초마다');
    const a = calls.filter(c => c[0] === 'reads').length, pa = calls.filter(c => c[0] === 'presq').length, ha = calls.filter(c => c[0] === 'homeq').length;
    await page.waitForTimeout(7000);                          // 메시지·할 일 폴링은 한 번 돌지만(6초)
    const b = calls.filter(c => c[0] === 'reads').length, pb = calls.filter(c => c[0] === 'presq').length, hb = calls.filter(c => c[0] === 'homeq').length;
    ok(b === a && pb === pa, '읽은 자리·출근은 폴링 때마다 묻지 않는다 — 12초마다 (읽은 자리 ' + a + '→' + b + ', 출근 ' + pa + '→' + pb + ')');
    ok(hb === ha, '기본 센터(msg_home_loc)는 5분마다 — 그 사이에는 다시 묻지 않는다 ' + ha + '→' + hb);
    await page.waitForTimeout(6000);
    ok(calls.filter(c => c[0] === 'reads').length > b && calls.filter(c => c[0] === 'presq').length > pb, '12초가 지나면 읽은 자리·출근을 다시 받아 온다');
    await ctx.close();
  }


  console.log('㉞ 조기퇴근 확인·초과근무 승인 — 슈톡 업무 카드에서 바로 (2027-01-01 원장님)');
  {
    const mE = addMsg(BOSS, '[기타요청] @고희주 조기퇴근 확인 요청 — 고희주 1/1 본원 · 퇴근 21:00', [], ts());
    const tE = addTask(mE, ME, '조기퇴근 확인 요청 — 고희주 1/1 본원');
    const mO = addMsg(BOSS, '[기타요청] @고희주 초과근무 승인 요청 — 고희주 1/1 본원', [], ts());
    const tO = addTask(mO, ME, '초과근무 승인 요청 — 고희주 1/1 본원');
    EARLYREC = [{ id: 77, early_task_id: tE.id, early_status: '대기' }, { id: 78, ot_task_id: tO.id, ot_status: '대기' }];
    ({ ctx, page } = await open());
    await page.waitForSelector('#msgs .m');
    await page.evaluate(() => document.getElementById('tabBoard') && document.getElementById('tabBoard').click());
    await page.waitForTimeout(600);
    ok(await page.locator('[data-eok]').count() === 0, '조교 화면에는 확인 버튼이 없다');
    await ctx.close();
    asRole = 'admin';
    ({ ctx, page } = await open());
    await page.waitForSelector('#msgs .m');
    await page.evaluate(() => document.getElementById('tabBoard') && document.getElementById('tabBoard').click());
    await page.waitForSelector('[data-eok="77|1"]', { state: 'attached' });
    ok(calls.some(c => c[0] === 'earlyq' && /early_status=eq/.test(c[1])), '원장님 화면은 대기 중인 조기퇴근 기록을 읽는다');
    ok(await page.locator('[data-eok="77|0"]').count() === 1, '[반려] 버튼도 있다');
    await page.waitForSelector('[data-ook="78|1"]', { state: 'attached' });
    ok(await page.locator('[data-ook="78|0"]').count() === 1, '초과근무 승인 요청에는 [초과근무 승인]/[반려]');
    await page.locator('[data-ook="78|1"]').first().click({ force: true });
    await page.waitForTimeout(800);
    const od = calls.filter(c => c[0] === 'odec').pop();
    ok(od && od[1].p_id === 78 && od[1].p_ok === true, '[초과근무 승인] = work_ot_decide(78, 승인)');
    await page.locator('[data-eok="77|1"]').first().click({ force: true });
    await page.waitForTimeout(800);
    const d = calls.filter(c => c[0] === 'edec').pop();
    ok(d && d[1].p_id === 77 && d[1].p_ok === true, '[조기퇴근 확인] = work_early_decide(77, 확인)');
    await page.waitForTimeout(3500);
    ok(await page.locator('[data-eok="77|1"]').count() === 0, '확인하면 버튼이 사라진다');
    await ctx.close();
    asRole = null; EARLYREC = [];
  }

  await browser.close(); server.close();
  console.log(`\n${n - bad} / ${n} 통과`);
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
