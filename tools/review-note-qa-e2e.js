/* 영상보충 과제 필기 · 학생 질문 브라우저 E2E (2026-12-17, 리포트 118)
 *   ① 교사 review.html — 결과 표 '과제 필기'·필기 확인 창·[확인했어요] PATCH·#v 주소로 펼치기·3단계 완료
 *   ② 교사 student_qa.html — 답장 기다림 목록·대화 열기·답장 POST
 *   ③ 학생 s.html — 과제 필기 올리기(review_note_put)·알림(hwork-ask)·[선생님께 질문] 카드·영상에서 질문(영상·시각)
 * 가짜 수파베이스로 돈다. 실행: LC_ALL=C.UTF-8 NODE_PATH=$(npm root -g) node tools/review-note-qa-e2e.js  (옆에 shueguk-report 필요)
 */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..'), REPORT = path.join(ROOT, '..', 'shueguk-report'), PORT = 8947;
const SB = 'https://bangdbhqpphqqdwcledg.supabase.co';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };
let n = 0, bad = 0;
function ok(c, l){ n++; if (!c){ bad++; console.error('  ✗', l); } else console.log('  ✓', l); }
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

const VIDS = [{ id: 1, yt_id: 'dQw4w9WgXcQ', title: '12/17 문학 보충', memo: '', classes: [], duration: 600, active: true, created_at: '2026-12-17T01:00:00Z', note_req: true }];
const TGTS = [
  { video_id: 1, code: 'tok-kim', student_id: '1', name: '김철수', school: '화정고', grade: '2026 고등 1학년', class_name: '고1 가' },
  { video_id: 1, code: 'tok-park', student_id: '2', name: '박민수', school: '화정고', grade: '2026 고등 1학년', class_name: '고1 가' }];
const WATCH = [{ video_id: 1, code: 'tok-kim', pct: 90, total_sec: 500, updated_at: '2026-12-17T02:00:00Z', completed_at: '2026-12-17T02:00:00Z', note_checked_at: null, note_checked_by: '', note_comment: '' },
               { video_id: 1, code: 'tok-park', pct: 80, total_sec: 480, updated_at: '2026-12-17T02:00:00Z', completed_at: '2026-12-17T02:00:00Z', note_checked_at: null, note_checked_by: '', note_comment: '' }];
const NOTES = [{ id: 1, video_id: 1, code: 'tok-kim', created_at: '2026-12-17T02:10:00Z', data: 'data:image/png;base64,' + PNG.toString('base64') },
               { id: 2, video_id: 1, code: 'tok-kim', created_at: '2026-12-17T02:11:00Z', data: 'data:image/png;base64,' + PNG.toString('base64') }];
const QA = [{ id: 1, code: 'tok-kim', student_id: '1', name: '김철수', school: '화정고', grade: '2026 고등 1학년', who: '학생', author_name: '', body: '3:20쯤 화자가 누구인가요?', video_id: 1, video_title: '12/17 문학 보충', at_sec: 200, photo: null, created_at: '2026-12-17T03:00:00Z', read_at: null }];
const calls = [], rpcs = [], pushes = [];

function filt(rows, url){
  const u = new URL(url);
  u.searchParams.forEach((v, k) => {
    if (['select', 'order', 'limit', 'offset'].includes(k)) return;
    const m = v.match(/^eq\.(.*)$/); if (m) rows = rows.filter(r => String(r[k]) === m[1]);
  });
  return rows;
}
function rpc(fn, p){
  rpcs.push({ fn, p });
  if (fn === 'review_list') return { ok: true, done_pct: 75, items: [{ id: 1, yt: 'dQw4w9WgXcQ', title: '12/17 문학 보충', duration: 600, cls: '고1 가', pct: 90, sec: 500, pos: 0, done: false, watched: true, note_req: true, notes: 0, checked: false, nfiles: 0 }] };
  if (fn === 'review_open') return { ok: true, done_pct: 75, id: 1, yt: 'dQw4w9WgXcQ', title: '12/17 문학 보충', duration: 600, bits: '', pct: 90, sec: 500, pos: 0, done: false, watched: true, note_req: true, checked: false, files: [] };
  if (fn === 'review_note_list') return { ok: true, checked: false, checked_by: '', comment: '', photos: rpcs.some(r => r.fn === 'review_note_put') ? [{ id: 9, data: 'data:image/png;base64,' + PNG.toString('base64'), w: 1, h: 1 }] : [] };
  if (fn === 'review_note_put') return { ok: true, id: 9, push: [501] };
  if (fn === 'review_save') return { ok: true, pct: 90, done: false, first: false };
  if (fn === 'sqa_list') return { ok: true, msgs: [{ id: 5, who: '선생님', name: '테스트', body: '좋은 질문이에요', at: '2026-12-17T04:00:00Z', read: null }] };
  if (fn === 'sqa_post') return { ok: true, id: 6, push: [777], msgs: [{ id: 6, who: '학생', body: p.text, video: p.video, video_title: '12/17 문학 보충', at_sec: p.at, at: '2026-12-17T05:00:00Z' }] };
  return null;
}

(async () => {
  const server = http.createServer((req, res) => {
    const p = decodeURIComponent(req.url.split('?')[0]);
    const f = p.startsWith('/report/') ? path.join(REPORT, p.slice(8)) : path.join(ROOT, p);
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()){ res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'text/plain' }); res.end(fs.readFileSync(f));
  }).listen(PORT);
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 } });
  await ctx.addInitScript(() => localStorage.setItem('shueguk_teacher_session_v2', JSON.stringify({ access_token: 'tok', refresh_token: 'r', expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: 'u1' } })));
  ctx.setDefaultTimeout(8000);
  ctx.on('dialog', d => d.accept());
  await ctx.route('**/*', async route => {
    const req = route.request(), url = req.url();
    const json = (o, s = 200) => route.fulfill({ status: s, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }, body: o === null ? '' : JSON.stringify(o) });
    if (req.method() === 'OPTIONS') return json(null, 204);
    if (url.startsWith('https://www.youtube.com/iframe_api')) return route.fulfill({ status: 200, contentType: 'text/javascript', body: 'window.YT={Player:function(id,o){this.getCurrentTime=function(){return 200};this.pauseVideo=function(){};this.destroy=function(){};setTimeout(function(){o.events.onReady({})},10)}};setTimeout(function(){window.onYouTubeIframeAPIReady&&onYouTubeIframeAPIReady()},5)' });
    if (url.includes('ytimg.com') || url.includes('fonts.g')) return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
    if (url.startsWith(SB)){
      const rec = { method: req.method(), path: url.slice(SB.length), auth: req.headers()['authorization'] || '', body: req.postData() };
      calls.push(rec);
      if (rec.path.startsWith('/auth/v1/')) return json({ access_token: 'tok', refresh_token: 'r', expires_in: 3600, user: { id: 'u1' } });
      if (rec.path.startsWith('/rest/v1/teacher_accounts')) return json([{ user_id: 'u1', login_id: 't', display_name: '테스트', role: 'teacher', active: true }]);
      if (rec.path.startsWith('/functions/v1/hwork-ask')){ pushes.push(JSON.parse(rec.body).task_id); return json({ ok: true }); }
      if (rec.path.startsWith('/rest/v1/rpc/student_bundle')) return json({ error: 'x' }, 500);
      if (rec.path.startsWith('/rest/v1/rpc/')){ const o = rpc(rec.path.slice(13).split('?')[0], (JSON.parse(rec.body || '{}').p) || {}); return o ? json(o) : json({ error: 'unknown' }, 404); }
      const tbl = rec.path.slice(9).split('?')[0];
      const M = { review_videos: VIDS, review_targets: TGTS, review_watch: WATCH, review_notes: NOTES, review_files: [], student_qa: QA, tt_classes: [], students: [] };
      if (!M[tbl]) return json({ error: 'unhandled ' + tbl }, 404);
      if (rec.method === 'GET'){ const off = +(new URL(url).searchParams.get('offset') || 0); return json(off ? [] : filt(M[tbl], url)); }
      if (rec.method === 'PATCH' && tbl === 'review_watch'){ filt(WATCH, url).forEach(w => Object.assign(w, JSON.parse(rec.body))); return json(null, 204); }
      if (rec.method === 'POST' && tbl === 'student_qa'){ const r = Object.assign({ id: QA.length + 1, created_at: new Date().toISOString(), read_at: null }, JSON.parse(rec.body)); QA.push(r); return json(null, 201); }
      return json({ error: 'unhandled' }, 404);
    }
    if (url.includes('script.google')){
      if (/[?&]key=/.test(url) && !/action=/.test(url))
        return json({ result: 'success', info: { name: '김철수', id: '12345678', school: '화정고', grade: '2026 고등 1학년', teacher: '이수경', enrolled: '재원' }, authed: false, examCount: 0, notices: [], homework: [], analyses: [], clinic: null, stars: null, mockGates: { grades: [], open: false }, clinicEligible: false, vocaTaken: false, mockSignups: [] });
      return json({ result: 'success', grades: [], open: false });
    }
    if (url.includes('coke4497-sys.github.io')) return route.fulfill({ status: 200, contentType: 'text/javascript', body: '' });
    return route.continue();
  });

  console.log('① 교사 review.html');
  const tp = await ctx.newPage();
  tp.on('pageerror', e => { bad++; console.error('  ✗ pageerror', e.message); });
  await tp.goto(`http://localhost:${PORT}/review.html#v1`);
  await tp.waitForSelector('.res tbody tr');
  await tp.waitForSelector('#qaLink .qn').catch(() => {});
  ok(/학생 질문\s*\d+/.test(await tp.textContent('#qaLink')), '[학생 질문] 옆 답장 기다리는 수');
  ok(/필기 확인 기다림 1명/.test(await tp.textContent('.vid .stat')), '영상 요약에 필기 확인 기다림 1명');
  ok(await tp.locator('.res tbody tr').count() === 1 && /김철수/.test(await tp.textContent('.res tbody')), '#v1 로 열면 그 영상의 필기 확인 기다림만 펼침');
  ok(/필기 2장 보기/.test(await tp.textContent('.res tbody')) && /필기 확인 기다림/.test(await tp.textContent('.res tbody')), '과제 필기 칸·상태');
  await tp.click('.res tbody .nbtn');
  await tp.waitForSelector('#nv.on img.ph');
  ok(await tp.locator('#nv img.ph').count() === 2, '필기 확인 창에 사진 2장');
  await tp.fill('#nvComment', '정리가 깔끔해요');
  await tp.click('#nvOk');
  await tp.waitForFunction(() => !document.getElementById('nv').classList.contains('on'));
  const pt = calls.find(c => c.method === 'PATCH' && c.path.startsWith('/rest/v1/review_watch'));
  const pb = pt && JSON.parse(pt.body);
  ok(pt && /video_id=eq\.1/.test(pt.path) && /code=eq\.tok-kim/.test(pt.path) && pb.note_checked_by === '테스트' && pb.note_comment === '정리가 깔끔해요' && pb.note_checked_at, '[확인했어요] PATCH(로그인 이름·한마디)');
  await tp.selectOption('.res select', 'all');
  ok(/완료 ✓/.test(await tp.textContent('.res tbody')) && /시청 완료 · 필기 전/.test(await tp.textContent('.res tbody')), '3단계 완료 — 김철수 완료, 박민수 필기 전');

  console.log('② 교사 student_qa.html');
  const qp = await ctx.newPage();
  qp.on('pageerror', e => { bad++; console.error('  ✗ pageerror', e.message); });
  await qp.goto(`http://localhost:${PORT}/student_qa.html`);
  await qp.waitForSelector('#list .row');
  ok(/답장 기다림 1/.test(await qp.textContent('[data-f="wait"]')) && /김철수/.test(await qp.textContent('#list')), '답장 기다림 목록');
  await qp.click('#list .row');
  await qp.waitForSelector('#msgs .msg');
  ok(/3:20쯤 화자가/.test(await qp.textContent('#msgs')) && /3:20쯤/.test(await qp.textContent('#msgs .ref')), '대화 열기 — 영상·시각 표시');
  await qp.fill('#reply', '화자는 어린아이예요.');
  await qp.click('#sendBtn');
  await qp.waitForFunction(() => /어린아이/.test(document.getElementById('msgs').textContent));
  const qr = QA[QA.length - 1];
  ok(qr.who === '선생님' && qr.author_name === '테스트' && qr.code === 'tok-kim' && qr.name === '김철수', '답장 POST(선생님·로그인 이름·같은 학생)');

  console.log('③ 학생 s.html');
  const sp = await ctx.newPage();
  sp.on('pageerror', e => { bad++; console.error('  ✗ pageerror', e.message); });
  await sp.goto(`http://localhost:${PORT}/report/s.html?key=tok-kim`);
  await sp.waitForFunction(() => /선생님께 질문/.test(document.getElementById('menu').textContent) && /복습 영상/.test(document.getElementById('menu').textContent));
  ok(/선생님 답장이 왔습니다/.test(await sp.locator('#menu .card', { hasText: '선생님께 질문' }).textContent()), '[선생님께 질문] 카드 — 안 읽은 답장');
  await sp.locator('#menu .card', { hasText: '복습 영상' }).click();
  await sp.waitForSelector('.rv-item');
  ok(/시청/.test(await sp.textContent('.rv-item .rv-steps')) && /필기/.test(await sp.textContent('.rv-item .rv-steps')), '목록에 시청·필기·확인 단계');
  await sp.click('.rv-item');
  await sp.waitForSelector('#rvNoteBox .rv-up');
  ok(/과제 필기/.test(await sp.textContent('#rvNoteBox')) && /나와 선생님만/.test(await sp.textContent('#rvNoteBox')), '과제 필기 상자(나와 선생님만)');
  await sp.setInputFiles('#rvNoteBox input[type=file]', { name: 'note.png', mimeType: 'image/png', buffer: PNG });
  await sp.waitForSelector('#rvNoteBox .rv-th');
  const put = rpcs.find(r => r.fn === 'review_note_put');
  ok(put && put.p.key === 'tok-kim' && put.p.video === 1 && /^data:image\/jpeg/.test(put.p.data), 'review_note_put(접근코드·영상·사진)');
  ok(pushes.includes(501), '필기 알림 hwork-ask 호출');
  await sp.click('#rvAskBtn');
  await sp.waitForSelector('#sqView[style*="block"]');
  ok(/12\/17 문학 보충 · 3:20쯤/.test(await sp.textContent('#sqRef')), '영상에서 질문 — 영상·시각 붙음');
  ok(rpcs.some(r => r.fn === 'sqa_list' && r.p.read === true), '대화를 열면 답장 읽음 처리');
  await sp.fill('#sqText', '이 부분이 헷갈려요');
  await sp.click('#sqSend');
  await sp.waitForFunction(() => /헷갈려요/.test(document.getElementById('sqList').textContent));
  const post = rpcs.find(r => r.fn === 'sqa_post');
  ok(post && post.p.text === '이 부분이 헷갈려요' && post.p.video === 1 && post.p.at === 200, 'sqa_post(글·영상·시각)');
  ok(pushes.includes(777), '질문 알림 hwork-ask 호출');
  await sp.click('#sqBack');
  ok(await sp.isVisible('#rvPlayBox'), '[영상으로] 돌아감');

  await browser.close(); server.close();
  console.log(bad ? `실패 ${bad} / ${n}건` : `통과 ${n}건`);
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
