// 슈톡 휴대폰 푸시 공용 — msg-push · closhu 가 함께 쓴다 (2026-10-20 클로슈 = 진짜 클로드)
import webpush from 'npm:web-push@3.6.7'

export const SUBJECT = 'https://coke4497-sys.github.io/shueguk-hub/messenger.html'
export const PAGE = 'https://coke4497-sys.github.io/shueguk-hub/messenger.html'
export const ACT_PAGE = 'https://coke4497-sys.github.io/shueguk-hub/activity.html'   // 티쳐스 활동 알림(원장님 전용 화면, 202610290001)

export function cut(s: string, n: number) {
  const t = String(s || '').replace(/\s+/g, ' ').trim()
  return t.length > n ? t.slice(0, n - 1) + '…' : t
}

export type Msg = { id: number; author: string | null; author_name: string; body: string; files: { name?: string }[]; deleted_at: string | null; bot?: { to?: string[] } | null }
export type Task = { assignee: string | null; text: string }
export type Sub = { id: number; user_id: string; endpoint: string; p256dh: string; auth: string; mode: string; fail_count: number }

// 받는 기기마다 보낼 내용 — 순수 함수(시험용으로 따로 내보냄)
// active = 지금 활성 교사 user_id — 퇴사 등으로 비활성이 된 사람의 기기는 받지 않는다(Codex 검토 P1)
// work = 오늘 근무하는 사람(workSet) — null 이면 거르지 않는다(조회 실패 때 알림을 잃지 않게).
// 쉬는 날에도 받는 경우: 이 메시지로 나에게 할 일이 생김 · 클로슈가 나를 받을 사람으로 정함(bot.to) · workSet 이 늘 넣는 원장님·대표님 (2026-10-25 원장님)
export function plan(msg: Msg, tasks: Task[], subs: Sub[], active: Set<string>, work: Set<string> | null = null) {
  const mine = new Map<string, Task>()
  tasks.forEach((t) => { if (t.assignee) mine.set(t.assignee, t) })
  const files = (msg.files || []).length
  const text = cut(msg.body, 140) || (files ? '파일 ' + files + '개를 보냈습니다.' : '')
  // 클로슈 메시지에 받을 사람(bot.to)이 정해져 있으면 그 사람 기기에만(약속 지남 알림 등 — 202610200007)
  const only = msg.bot && Array.isArray(msg.bot.to) ? new Set(msg.bot.to) : null
  return subs
    .filter((s) => s.user_id !== msg.author && active.has(s.user_id))
    .filter((s) => !only || only.has(s.user_id))
    .filter((s) => !work || work.has(s.user_id) || mine.has(s.user_id) || !!(only && only.has(s.user_id)))
    // 클로슈·카카오채널 글(bot)은 옛 'mention' 범위로 저장된 기기여도 받는다 — 그 글에는 받는 사람 할 일이 없다.
    // bot.to 가 없는 글(오늘 정리 등)은 모두에게 (Codex 검토)
    .filter((s) => !!msg.bot || s.mode !== 'mention' || mine.has(s.user_id))
    .map((s) => {
      const t = mine.get(s.user_id)
      return {
        sub: s,
        payload: {
          title: t ? msg.author_name + ' → 나에게 할 일' : msg.author_name,
          body: t ? cut(t.text, 140) : text,
          url: PAGE + '#m' + msg.id,
          tag: 'msg' + msg.id,
          task: !!t,
        },
      }
    })
}

// ── 출근 날에만 알림 (2026-10-25 원장님 "슈톡 알림을 출근 날에만" → '근무 일정이 있는 날' 선택) ──
// 오늘 근무 일정 = 조교 근무표(work_shifts, 아직 안 채운 날은 기본 근무표 work_roster) · 오늘 시간표 수업(messenger.html loadLessons 와 같은 규칙)
//   · 오늘 슈톡 출근·퇴근 기록(msg_presence_log). 원장님(admin)·박언호 대표님(parkeh)은 늘 받는다.
// 근무일은 새벽 5시에 바뀐다(private.work_today 와 같음). 쉬는 날에도 나에게 생긴 할 일·넘긴 일은 받는다(plan·handPlan).
export const ALWAYS_LOGIN = ['parkeh']
export const WORK_DAY_H = 5
export const TEACHER_DOWS = [3, 4, 5, 6, 7]   // 선생님 기본 근무 요일 1=월…7=일 (2026-11-09 원장님 "선생님들은 모두 수목금토일 근무")
const WDAY = '일월화수목금토'
function addDay(y: string, n: number) { const d = new Date(y + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
export function workYmd(now = Date.now()) { return new Date(now + (9 - WORK_DAY_H) * 3600e3).toISOString().slice(0, 10) }
export function weekWed(y: string) { const k = new Date(y + 'T00:00:00Z').getUTCDay(); return addDay(y, (k === 1 || k === 2) ? 3 - k : -((k - 3 + 7) % 7)) }
function gradeOfName(n: string) { const m = /([중고])\s*([1-3])/.exec(String(n || '')); return m ? m[1] + m[2] : '' }
// 시간표 담당T('은지'·'슈'·'김지원T') ↔ 표시 이름 — 끝 두 글자, '슈'는 이수경 (messenger.html teacherKey 와 같은 규칙)
export function teacherKey(t: string) {
  t = String(t || '').replace(/\s+/g, '').replace(/T$/, '').replace(/(선생님|쌤|대표님)$/, '').replace(/[A-Z]$/, '')   // '박언호대표님' → 언호
  if (t === '이수경' || t === '수경' || t === '슈') return '슈'
  return t.length >= 3 ? t.slice(-2) : t
}
export type Member = { user_id: string; display_name: string; role: string; login_id: string }
export type WorkIn = {
  day: string
  members: Member[]
  shifts: { loc: string; slot: number; user_id: string | null }[]
  roster: { loc: string; slot: number; user_id: string }[]
  presence: { user_id: string }[]
  classes: { book: string; class_id: string; name: string; teacher: string; roster: string }[]
  period: { book?: string; overrides?: Record<string, string> | null } | null
  off: string[]
  days?: { user_id: string; start_on: string | null; dows: number[] | null }[]
}
// 순수 함수(시험용) — 오늘 알림을 받을 사람 user_id
export function workSet(w: WorkIn) {
  const set = new Set<string>()
  w.members.forEach((m) => { if (m.role === 'admin' || ALWAYS_LOGIN.includes(m.login_id)) set.add(m.user_id) })
  const taken = new Set<string>()
  w.shifts.forEach((r) => { taken.add(r.loc + '|' + r.slot); if (r.user_id) set.add(r.user_id) })
  w.roster.forEach((r) => { if (!taken.has(r.loc + '|' + r.slot)) set.add(r.user_id) })   // 그 칸을 아직 안 채운 날(work_fill 전)
  w.presence.forEach((r) => set.add(r.user_id))
  // 근무 요일로 정해 둔 사람(msg_alert_days — 2026-11-09) — 시작일부터 그 요일이면 근무일
  const dow = ((new Date(w.day + 'T00:00:00Z').getUTCDay() + 6) % 7) + 1
  ;(w.days || []).forEach((d) => { if ((!d.start_on || d.start_on <= w.day) && (d.dows || []).map(Number).includes(dow)) set.add(d.user_id) })
  // 선생님(role teacher)은 담당 반이 없어도 모두 수~일 근무(2026-11-09 원장님) — msg_alert_days 에 줄이 있는 사람은 그 줄을 따른다
  const own = new Set((w.days || []).map((d) => d.user_id))
  if (TEACHER_DOWS.includes(dow)) w.members.forEach((m) => { if (m.role === 'teacher' && !own.has(m.user_id)) set.add(m.user_id) })
  const book0 = (w.period && w.period.book) || '정규'
  const ov = (w.period && w.period.overrides && typeof w.period.overrides === 'object') ? w.period.overrides : {}
  const off = new Set(w.off)
  w.classes.forEach((c) => {
    if (!/^w/.test(c.class_id)) {
      const g = gradeOfName(c.name), book = (g && ov[g]) ? ov[g] : book0
      if (c.book !== book || !String(c.roster || '').trim()) return
    }
    if (off.has(c.class_id)) return
    const k = teacherKey(c.teacher); if (!k) return
    const hit = w.members.filter((m) => teacherKey(m.display_name) === k)
    if (hit.length === 1) set.add(hit[0].user_id)   // 둘 이상과 맞으면 붙이지 않는다(messenger.html lessonUid 와 같음)
  })
  return set
}
// 오늘 근무하는 사람을 읽어 온다 — 하나라도 못 읽으면 null(거르지 않음)
// deno-lint-ignore no-explicit-any
export async function workingToday(admin: any, now = Date.now()): Promise<Set<string> | null> {
  try {
    const day = workYmd(now), dn = WDAY[new Date(day + 'T00:00:00Z').getUTCDay()]
    const dow = ((new Date(day + 'T00:00:00Z').getUTCDay() + 6) % 7) + 1
    const start = new Date(Date.parse(day + 'T00:00:00+09:00') + WORK_DAY_H * 3600e3).toISOString()
    const wid = 'w' + day.slice(2).replace(/-/g, '')
    const sel = 'book,class_id,name,teacher,roster'
    const r = await Promise.all([
      admin.from('teacher_accounts').select('user_id,display_name,role,login_id').eq('active', true),
      admin.from('work_shifts').select('loc,slot,user_id').eq('ymd', day),
      admin.from('work_roster').select('loc,slot,user_id').eq('dow', dow),
      admin.from('msg_presence_log').select('user_id').gte('at', start),
      admin.from('tt_classes').select(sel).eq('day', dn).not('class_id', 'like', 'w*').limit(1000),
      admin.from('tt_classes').select(sel).like('class_id', wid + '*').limit(200),
      admin.from('tt_period').select('book,overrides').eq('week_wednesday', weekWed(day)).limit(1),
      admin.from('tt_log').select('from_class_id').in('kind', ['주간반휴강', '주간반이동']).eq('apply_date', day).limit(500),
      admin.from('msg_alert_days').select('user_id,start_on,dows'),
    ])
    // deno-lint-ignore no-explicit-any
    if (r.slice(0, 8).some((x: any) => x.error)) { console.error('workingToday lookup failed'); return null }
    return workSet({
      day, members: r[0].data || [], shifts: r[1].data || [], roster: r[2].data || [], presence: r[3].data || [],
      classes: (r[4].data || []).concat(r[5].data || []), period: (r[6].data || [])[0] || null,
      // deno-lint-ignore no-explicit-any
      off: (r[7].data || []).map((x: any) => x.from_class_id),
      days: r[8].error ? [] : (r[8].data || []),   // 표가 없어도(마이그레이션 전) 종전처럼
    })
  } catch (_) { return null }
}

// 근무 시작 전인 사람(msg_alert_days.start_on > 오늘 근무일) — 어떤 슈톡 알림도 보내지 않는다. 못 읽으면 빈 집합(종전처럼).
export function mutedSet(days: { user_id: string; start_on: string | null }[], day: string) {
  return new Set(days.filter((d) => d.start_on && d.start_on > day).map((d) => d.user_id))
}
// ── 밤 시간 알림 끄기 (2026-12-19 원장님 "슈톡 알림이 밤 11시 이후에는 선생님들에게 울리지 않도록") ──
// 한국 시각 23:00~07:00 에는 선생님·조교 기기에 어떤 슈톡 알림도 보내지 않는다(@이름·넘긴 일·DM·클로슈 글까지).
// 원장님(admin)·박언호 대표님(ALWAYS_LOGIN)은 그대로 받는다. 그 사이 글은 뒤에 따로 보내지 않는다 — 아침에 슈톡을 열면 보인다.
export const QUIET = { from: 23, to: 7 }
export function quietNow(now = Date.now()) {
  const h = new Date(now + 9 * 3600e3).getUTCHours()
  return h >= QUIET.from || h < QUIET.to
}
export function loudAtNight(r: { role?: string; login_id?: string }) { return r.role === 'admin' || ALWAYS_LOGIN.includes(r.login_id || '') }

// set = 지금 알림을 받을 사람(근무 시작 전·밤 시간은 뺌), data = 활성 교사(이름 찾기용 — 밤에도 그대로)
// deno-lint-ignore no-explicit-any
export async function activeUsers(admin: any, now = Date.now()) {
  const [a, d] = await Promise.all([
    admin.from('teacher_accounts').select('user_id,display_name,role,login_id').eq('active', true),
    admin.from('msg_alert_days').select('user_id,start_on'),
  ])
  if (a.error) return { error: a.error, data: null, set: new Set<string>() }
  const mute = d.error ? new Set<string>() : mutedSet(d.data || [], workYmd(now))
  const data = (a.data || []).filter((r: { user_id: string }) => !mute.has(r.user_id))
  const night = quietNow(now)
  return { error: null, data, set: new Set<string>(data.filter((r: { role?: string; login_id?: string }) => !night || loudAtNight(r)).map((r: { user_id: string }) => r.user_id)) }
}

// 넘겨받은 사람에게 보낼 내용 — 순수 함수(시험용). 쪽지(note — 202610290003)도 같은 길로 가고 제목만 '○○ → 나에게 쪽지'.
export const STU_KINDS: Record<string, string> = { 'H WORK 질문': 'H WORK 학생 질문', '영상보충 질문': '영상보충 학생 질문', '영상보충 필기': '영상보충 과제 필기' }
export type Hand = { id: number; message_id: number | null; text: string; to: string; status: string; note?: boolean; requester_name?: string }
export function handPlan(t: Hand, byName: string, subs: Sub[], active: Set<string>) {
  if (t.status !== '대기' || !active.has(t.to)) return []
  return subs.filter((s) => s.user_id === t.to).map((s) => ({
    sub: s,
    payload: STU_KINDS[t.requester_name || '']   // 학생 글(H WORK 질문 리포트 072 · 영상보충 질문·필기 리포트 118) — 누르면 글 속 주소
      ? { title: STU_KINDS[t.requester_name || ''], body: cut(t.text.split('\n').filter((x) => !/^https?:/.test(x)).join(' · ').replace(/^\[[^\]]+\]\s*/, ''), 140), url: (t.text.match(/https:\/\/\S+/) || [PAGE])[0], tag: 'tk' + t.id, task: true }
      : { title: byName + (t.note ? ' → 나에게 DM' : ' → 나에게 넘긴 일'), body: cut(t.text, 140), url: t.message_id ? PAGE + '#m' + t.message_id : PAGE, tag: 'tk' + t.id, task: true },   // 내가 직접 추가한 업무(202610250002)·쪽지는 메시지가 없다
  }))
}

// ── 티쳐스 활동 알림 (202610290001 — 슈톡 글 대신 activity_notices 표 + 원장님 기기에만 푸시) ──
// 받는 기기 = 활성 원장님(admin)의 기기 전부(출근 여부·mode 와 상관없이 — 원장님은 늘 받는다). 알림을 누르면 허브 activity.html 로.
// badge:false — 슈톡 앱 아이콘의 빨간 숫자는 올리지 않는다(슈톡 대화에 없는 글이라 숫자를 지울 길이 없어서).
export type Notice = { id: number; kind: string; text: string }
export function activityPlan(n: Notice, subs: Sub[], admins: Set<string>) {
  const lines = String(n.text || '').split('\n').map((x) => x.trim()).filter(Boolean)
  const title = cut(lines[0] || '티쳐스 활동', 60)
  const body = cut(lines.slice(1).map((x) => x.replace(/^·\s*/, '')).join(' · ') || lines[0] || '', 140)   // 요약 글의 '· ' 항목은 점을 떼고 이어 붙인다
  return subs.filter((s) => admins.has(s.user_id)).map((s) => ({
    sub: s,
    payload: { title, body, url: ACT_PAGE + '#n' + n.id, tag: 'act' + n.id, task: false, badge: false },
  }))
}
// deno-lint-ignore no-explicit-any
async function adminSubs(admin: any) {
  const [a, s] = await Promise.all([
    admin.from('teacher_accounts').select('user_id').eq('active', true).eq('role', 'admin'),
    admin.from('msg_push_subs').select('*'),
  ])
  if (a.error || s.error) return null
  return { admins: new Set<string>((a.data || []).map((r: { user_id: string }) => r.user_id)), subs: (s.data || []) as Sub[] }
}
// 알림 글 한 건 — 보낼 자리(pushed_at)를 잡고 보낸다. 한 기기에도 못 보냈고 실패가 있으면 자리를 되돌린다(다음 호출이 다시 보냄),
// 일부 기기만 실패하면 그 기기를 push_retry 에 적어 둔다(retryActivity). pushMessage 와 같은 짜임.
// deno-lint-ignore no-explicit-any
export async function pushActivity(admin: any, id: number) {
  const got = await adminSubs(admin)
  if (!got) return { status: 503, body: { error: 'lookup_failed' } }
  const at = new Date().toISOString()
  const { data: claimed, error: ce } = await admin.from('activity_notices').update({ pushed_at: at }).eq('id', id).is('pushed_at', null).select('id,kind,text')
  if (ce) return { status: 503, body: { error: 'claim_failed' } }
  if (!claimed || !claimed.length) return { status: 200, body: { skipped: true } }
  const items = activityPlan(claimed[0], got.subs, got.admins)
  const r = await deliver(admin, items)
  const { failedIds, ...cnt } = r
  if (!r.sent && r.failed) {
    await checked(() => admin.from('activity_notices').update({ pushed_at: null }).eq('id', id).eq('pushed_at', at), 'unclaim notice ' + id)
    return { status: 503, body: { error: 'deliver_failed', targets: items.length, ...cnt } }
  }
  if (failedIds.length && !(await saveRetry(admin, 'activity_notices', id, { push_retry: failedIds }))) {
    await checked(() => admin.from('activity_notices').update({ pushed_at: null }).eq('id', id).eq('pushed_at', at), 'unclaim notice ' + id)
    return { status: 503, body: { error: 'retry_save_failed', targets: items.length, ...cnt } }
  }
  return { status: 200, body: { targets: items.length, ...cnt } }
}
// 일부 기기만 못 받은 알림 글을 그 기기에만 다시 — 목록을 비우며 잡고(두 호출이 겹쳐도 한쪽만), 또 실패한 기기만 다시 적는다
// deno-lint-ignore no-explicit-any
export async function retryActivity(admin: any, id: number) {
  const { data: c, error: ce } = await admin.from('activity_notices').update({ push_retry: null }).eq('id', id).not('push_retry', 'is', null).select('id,kind,text,push_retry')
  if (ce) return { status: 503 }
  if (!c || !c.length) return { status: 200, skipped: true }
  const ids = c[0].push_retry
  const restore = (v: unknown) => keepRetry(admin, 'activity_notices', id, 'push_retry', v)
  const got = await adminSubs(admin)
  if (!got) { await restore(ids); return { status: 503 } }
  const r = await deliver(admin, onlySubs(activityPlan(c[0], got.subs, got.admins), ids))
  if (r.failedIds.length && !(await restore(r.failedIds))) return { status: 503, lost: r.failedIds }
  return { status: r.failed ? 503 : 200 }
}
// 못 보낸 알림 글을 다시 — 엣지 함수 activity 가 불릴 때마다(1분 넘게 안 보낸 것·일부 기기만 못 받은 것, 이레 안)
// deno-lint-ignore no-explicit-any
export async function repushActivity(admin: any) {
  if (!setup()) return { tried: 0 }
  const since = new Date(Date.now() - 7 * 86400e3).toISOString(), before = new Date(Date.now() - 60e3).toISOString()
  const [w, p] = await Promise.all([
    admin.from('activity_notices').select('id').is('pushed_at', null).gte('at', since).lte('at', before).order('id').limit(20),
    admin.from('activity_notices').select('id').not('push_retry', 'is', null).gte('at', since).order('id').limit(20),
  ])
  let tried = 0, failed = 0
  for (const n of w.data || []) { tried++; if ((await pushActivity(admin, n.id)).status !== 200) failed++ }
  for (const n of p.data || []) { tried++; if ((await retryActivity(admin, n.id)).status !== 200) failed++ }
  return { tried, failed }
}

let ready = false
export function setup() {
  if (ready) return true
  const pub = Deno.env.get('VAPID_PUBLIC_KEY'), priv = Deno.env.get('VAPID_PRIVATE_KEY')
  if (!pub || !priv) return false
  webpush.setVapidDetails(SUBJECT, pub, priv)
  ready = true
  return true
}

// deno-lint-ignore no-explicit-any
export async function deliver(admin: any, items: { sub: Sub; payload: Record<string, unknown> }[]) {
  let sent = 0, gone = 0, failed = 0
  const failedIds: number[] = []
  await Promise.all(items.map(async ({ sub, payload }) => {
    try {
      await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        JSON.stringify(payload),
        { TTL: 6 * 3600, urgency: 'high' },
      )
      sent++
      await admin.from('msg_push_subs').update({ last_ok_at: new Date().toISOString(), fail_count: 0 }).eq('id', sub.id)
    } catch (e) {
      // deno-lint-ignore no-explicit-any
      const code = (e as any)?.statusCode
      if (code === 404 || code === 410) { gone++; await admin.from('msg_push_subs').delete().eq('id', sub.id) }
      else {
        failed++
        failedIds.push(sub.id)
        if (sub.fail_count >= 9) await admin.from('msg_push_subs').delete().eq('id', sub.id)
        else await admin.from('msg_push_subs').update({ fail_count: sub.fail_count + 1 }).eq('id', sub.id)
      }
    }
  }))
  return { sent, gone, failed, failedIds }
}

// 다시 보낼 기기만 남긴다 — 이미 받은 기기에는 두 번 보내지 않게 (Codex 검토)
export function onlySubs<T extends { sub: Sub }>(items: T[], ids: unknown): T[] {
  const want = new Set((Array.isArray(ids) ? ids : []).map(Number))
  return items.filter((x) => want.has(Number(x.sub.id)))
}

// 메시지 한 건 알림 — 아직 안 보냈고 안 지운 메시지만, 보낼 자리(pushed_at)를 잡고 보낸다.
// 한 기기에도 못 보냈고 일시적 실패가 있으면 자리를 되돌린다(다시 부르면 다시 보냄). extra 는 잡을 때 더할 조건.
// deno-lint-ignore no-explicit-any
export async function pushMessage(admin: any, id: number, extra?: (q: any) => any) {
  const [t, s, a, work] = await Promise.all([
    admin.from('msg_tasks').select('assignee,text').eq('message_id', id),
    admin.from('msg_push_subs').select('*'),
    activeUsers(admin),   // 근무 시작 전인 사람은 뺀다(msg_alert_days)
    workingToday(admin),
  ])
  if (t.error || s.error || a.error) return { status: 503, body: { error: 'lookup_failed' } }
  const at = new Date().toISOString()
  let q = admin.from('msg_messages').update({ pushed_at: at }).eq('id', id).is('pushed_at', null).is('deleted_at', null)
  if (extra) q = extra(q)
  const { data: claimed, error: ce } = await q.select('id,author,author_name,body,files,deleted_at,bot')
  if (ce) return { status: 503, body: { error: 'claim_failed' } }
  if (!claimed || !claimed.length) return { status: 200, body: { skipped: true } }
  const active = a.set
  const items = plan(claimed[0], t.data || [], s.data || [], active, work)
  const r = await deliver(admin, items)
  const { failedIds, ...cnt } = r
  if (!r.sent && r.failed) {
    await checked(() => admin.from('msg_messages').update({ pushed_at: null }).eq('id', id).eq('pushed_at', at), 'unclaim msg ' + id)
    return { status: 503, body: { error: 'deliver_failed', targets: items.length, ...cnt } }
  }
  // 일부 기기만 실패 — 그 기기만 적어 두고 순찰이 다시 보낸다(retryPush).
  // 적기마저 실패하면 보낼 자리(pushed_at)를 되돌려 전체를 다시 보내게 한다 — 같은 tag 라 받은 기기에는 알림이 겹쳐 쌓이지 않는다 (Codex 검토)
  if (failedIds.length && !(await saveRetry(admin, 'msg_messages', id, { push_retry: failedIds }))) {
    await checked(() => admin.from('msg_messages').update({ pushed_at: null }).eq('id', id).eq('pushed_at', at), 'unclaim msg ' + id)
    return { status: 503, body: { error: 'retry_save_failed', targets: items.length, ...cnt } }
  }
  return { status: 200, body: { targets: items.length, ...cnt } }
}

// 되돌림 같은 마지막 갱신 — 결과를 확인하며 세 번까지, 끝내 안 되면 로그에 남긴다(DB 가 계속 안 되면 더 할 수 있는 일이 없다)
// deno-lint-ignore no-explicit-any
export async function checked(run: () => any, what: string) {
  for (let i = 0; i < 3; i++) {
    const { error } = await run()
    if (!error) return true
    await new Promise((r) => setTimeout(r, 300 * (i + 1)))
  }
  console.error('update failed', what)
  return false
}

// 다시 보낼 목록 적기 — 한 번 더 해 보고 결과를 돌려준다
// deno-lint-ignore no-explicit-any
// same 이 있으면 그 열이 그대로일 때만 적는다(그 사이 다시 넘겼으면 낡은 정보를 적지 않게 — 0줄이어도 성공으로 본다)
export async function saveRetry(admin: any, table: string, id: number, row: Record<string, unknown>, ...same: [string, unknown][]) {
  for (let i = 0; i < 2; i++) {
    let q = admin.from(table).update(row).eq('id', id)
    for (const c of same) q = q.eq(c[0], c[1])
    const { error } = await q
    if (!error) return true
  }
  return false
}

// 일부 실패한 메시지를 그 기기에만 다시 — 적어 둔 목록을 한 문장으로 비우며 옛 값을 받아(동시에 두 번 안 가게), 또 실패한 기기만 다시 적는다 (Codex 검토)
// deno-lint-ignore no-explicit-any
export async function retryPush(admin: any, id: number) {
  const c = await admin.rpc('msg_push_retry_claim', { p_id: id })
  if (c.error) return { status: 503 }
  const ids = c.data
  if (!Array.isArray(ids) || !ids.length) return { status: 200, skipped: true }
  const restore = (v: unknown) => keepRetry(admin, 'msg_messages', id, 'push_retry', v)
  const [m, t, s, a, work] = await Promise.all([
    admin.from('msg_messages').select('id,author,author_name,body,files,deleted_at,bot').eq('id', id).maybeSingle(),
    admin.from('msg_tasks').select('assignee,text').eq('message_id', id),
    admin.from('msg_push_subs').select('*').in('id', ids),
    activeUsers(admin),   // 근무 시작 전인 사람은 뺀다(msg_alert_days)
    workingToday(admin),
  ])
  if (m.error || t.error || s.error || a.error) { await restore(ids); return { status: 503 } }
  if (!m.data || m.data.deleted_at) return { status: 200, skipped: true }
  const active = a.set
  const r = await deliver(admin, onlySubs(plan(m.data, t.data || [], s.data || [], active, work), ids))
  if (r.failedIds.length && !(await restore(r.failedIds))) return { status: 503, lost: r.failedIds }
  return { status: r.failed ? 503 : 200 }
}

// 잡아 비운 목록을 되돌려 적기 — 결과를 확인하며 세 번까지 (Codex 검토). 그 사이 새 목록이 생겼으면 그대로 둔다
// deno-lint-ignore no-explicit-any
async function keepRetry(admin: any, table: string, id: number, col: string, v: unknown, same?: [string, unknown]) {
  for (let i = 0; i < 3; i++) {
    let q = admin.from(table).update({ [col]: v }).eq('id', id).is(col, null)
    if (same) q = q.eq(same[0], same[1])
    const { error } = await q
    if (!error) return true
    await new Promise((r) => setTimeout(r, 300 * (i + 1)))
  }
  console.error('keepRetry failed', table, id)
  return false
}

// 넘김 알림도 같은 방식 — hand_retry = {to, by, subs:[id…]} 의 기기에만 다시 (Codex 검토)
// deno-lint-ignore no-explicit-any
export async function retryHand(admin: any, id: number) {
  const c = await admin.rpc('msg_hand_retry_claim', { p_id: id })
  if (c.error) return { status: 503 }
  const h = c.data as { to?: string; by?: string; by_id?: string; gen?: number; subs?: number[] } | null
  if (!h || !Array.isArray(h.subs) || !h.subs.length || !h.to) return { status: 200, skipped: true }
  // 위임 차례 = 맡은 사람(to) + 넘긴 사람(by_id). B→C→B 로 다시 넘기면 hand_by 가 C 로 바뀌어 갈린다 (Codex 검토)
  // 되돌릴 때도 같은 차례일 때만 — 조회 실패·전송 실패 어느 쪽이든 낡은 정보를 되살리지 않게
  // 세대 번호(hand_gen, 202610200011)가 있으면 그것으로 — 같은 두 사람 사이를 다시 오간 경우도 가린다
  const turn: [string, unknown] | undefined = typeof h.gen === 'number' ? ['hand_gen', h.gen] : h.by_id ? ['hand_by', h.by_id] : undefined
  const restore = (v: unknown) => keepRetry(admin, 'msg_tasks', id, 'hand_retry', v, turn)
  const [t, s, a] = await Promise.all([
    admin.from('msg_tasks').select('*').eq('id', id).maybeSingle(),   // * — note(쪽지, 202610290003) 열이 아직 없는 DB 에서도 돈다
    admin.from('msg_push_subs').select('*').in('id', h.subs),
    activeUsers(admin),   // 근무 시작 전인 사람은 뺀다(msg_alert_days)
  ])
  if (t.error || s.error || a.error) { await restore(h); return { status: 503 } }
  // 그 사이 다른 사람에게 다시 넘겼으면 옛 사람에게는 보내지 않는다
  if (!t.data || t.data.assignee !== h.to || (h.by_id && t.data.hand_by !== h.by_id) || (typeof h.gen === 'number' && t.data.hand_gen !== h.gen)) return { status: 200, skipped: true }
  const active = a.set
  const r = await deliver(admin, onlySubs(handPlan({ ...t.data, to: h.to }, h.by || '', s.data || [], active), h.subs))
  // 보내는 사이 다시 넘겼으면(hand_by 가 바뀜) 옛 정보를 되살리지 않는다 (Codex 검토)
  if (r.failedIds.length && !(await restore({ ...h, subs: r.failedIds }))) return { status: 503, lost: r.failedIds }
  return { status: r.failed ? 503 : 200 }
}

// 넘김 알림 처음 보내기 — msg-push hand(넘긴 사람 화면)와 클로슈 순찰(화면이 못 부른 것)이 함께 쓴다 (Codex 검토)
// 다 읽고 → hand_push 를 비우며 잡고 → 보냄. 전체 실패면 자리를 되돌리고, 일부 실패면 그 기기만 hand_retry 에. by 가 있으면 그 사람이 넘긴 일만.
// deno-lint-ignore no-explicit-any
export async function pushHand(admin: any, id: number, by?: string) {
  let tq = admin.from('msg_tasks').select('*').eq('id', id).not('hand_push', 'is', null)   // * — note(쪽지, 202610290003) 열이 아직 없는 DB 에서도 돈다
  if (by) tq = tq.eq('hand_by', by)
  const [t, a] = await Promise.all([tq.maybeSingle(), activeUsers(admin)])
  if (t.error || a.error) return { status: 503, body: { error: 'lookup_failed' } }
  if (!t.data) return { status: 200, body: { skipped: true } }
  const to = t.data.hand_push as string
  // 밤 시간에 받을 수 없는 사람의 학생 글 알림은 잡지 않고 남겨 둔다 — 아침 7시에 pushStuMorning 이 사람마다 한 번에 보낸다
  // (2026-12-19 원장님 "밤 질문은 아침 7시에 모아서 보내줘"). 근무 시작 전(mute)이라 빠진 사람은 종전대로 잡고 보내지 않는다.
  if (STU_KINDS[t.data.requester_name || ''] && quietNow() && !a.set.has(to) && (a.data || []).some((r: { user_id: string }) => r.user_id === to)) {
    return { status: 200, body: { deferred: true } }
  }
  const byName = ((a.data || []).find((r: { user_id: string }) => r.user_id === t.data.hand_by) || {}).display_name
    || (await admin.from('teacher_accounts').select('display_name').eq('user_id', t.data.hand_by).maybeSingle()).data?.display_name || ''
  const s = await admin.from('msg_push_subs').select('*').eq('user_id', to)
  if (s.error) return { status: 503, body: { error: 'lookup_failed' } }
  // 새 넘김 알림을 잡을 때 앞 넘김의 재시도 정보도 비운다 — A→B→A 처럼 다시 넘겼을 때 낡은 알림이 가지 않게
  // 처음 읽은 위임 차례(맡은 사람·넘긴 사람)가 그대로일 때만 잡는다 — 그 사이 B→C→B 로 다시 넘겼으면 옛 이름으로 보내지 않게 (Codex 검토)
  const cq = admin.from('msg_tasks').update({ hand_push: null, hand_retry: null }).eq('id', id).eq('hand_push', to)
    .eq('hand_by', t.data.hand_by).eq('hand_gen', t.data.hand_gen)
  const { data: claimed, error: ce } = await cq.select('*')
  if (ce) return { status: 503, body: { error: 'claim_failed' } }
  if (!claimed || !claimed.length) return { status: 200, body: { skipped: true } }
  // 위임 차례 = 맡은 사람 + 넘긴 사람. updated_at 은 확인·미루기·진행 표시에도 바뀌어 차례로 쓰지 않는다 (Codex 검토)
  // 세대 번호(hand_gen)는 맡은 사람이 바뀔 때마다 오른다 — B→C→B 로 쌍이 되돌아와도 갈린다 (Codex 검토)
  const gen = t.data.hand_gen
  const turn: [string, unknown][] = [['assignee', to], ['hand_by', t.data.hand_by], ['hand_gen', gen]]
  const unclaim = () => checked(() => admin.from('msg_tasks').update({ hand_push: to }).eq('id', id).is('hand_push', null).eq('assignee', to).eq('hand_by', t.data.hand_by).eq('hand_gen', gen), 'unclaim hand ' + id)
  const active = a.set
  const items = handPlan({ ...claimed[0], to }, byName, s.data || [], active)
  const r = await deliver(admin, items)
  const { failedIds, ...cnt } = r
  // 한 기기에도 못 보냈고 일시적 실패가 있으면 자리를 되돌린다(보내는 사이 다시 넘겼으면 그대로 둠)
  if (!r.sent && r.failed) { await unclaim(); return { status: 503, body: { error: 'deliver_failed', targets: items.length, ...cnt } } }
  // 일부 기기만 실패 — 그 기기만 적어 두고 순찰이 retryHand 로. 적기마저 실패하면 자리를 되돌린다(같은 tag 라 겹쳐 쌓이지 않음)
  if (failedIds.length && !(await saveRetry(admin, 'msg_tasks', id, { hand_retry: { to, by: byName, by_id: t.data.hand_by, gen, subs: failedIds } }, ...turn))) {
    await unclaim()
    return { status: 503, body: { error: 'retry_save_failed', targets: items.length, ...cnt } }
  }
  return { status: 200, body: { targets: items.length, ...cnt } }
}

// ── 밤사이 학생 글 알림을 아침에 모아서 (2026-12-19 원장님 "밤 질문은 아침 7시에 모아서 보내줘") ──
// 밤 시간(QUIET)에 pushHand 가 남겨 둔 학생 글 할 일(STU_KINDS · 대기 · hand_push 남음)을 받을 사람마다 묶어
// 알림 한 통으로 보낸다. 한 건뿐이면 종전 pushHand 그대로. pg_cron 이 아침 7시에 hwork-ask {action:'morning'} 으로 부르고,
// 클로슈 순찰·hwork-ask 도 낮에 부른다(남은 것이 있으면 그때 보냄). 밤에는 아무것도 하지 않는다.
export const HW_LIST = 'https://coke4497-sys.github.io/shueguk-h-work/hwork_result.html'
export type StuTask = { id: number; text: string; requester_name?: string }
export function stuDigestPayload(tasks: StuTask[]) {
  const n = tasks.length
  const allHw = tasks.every((t) => t.requester_name === 'H WORK 질문')
  const title = (allHw ? 'H WORK 학생 질문' : '학생 질문·과제') + ' ' + n + '개 · 밤사이 도착'
  const body = cut(tasks.slice(0, 3).map((t) => String(t.text || '').split('\n')[0].replace(/^\[[^\]]+\]\s*/, '')).join(' · ')
    + (n > 3 ? ' 외 ' + (n - 3) + '개' : ''), 140)
  return { title, body, url: allHw ? HW_LIST : PAGE, tag: 'stu-morning', task: true }
}
// deno-lint-ignore no-explicit-any
export async function pushStuMorning(admin: any, now = Date.now()) {
  if (quietNow(now)) return { status: 200, body: { quiet: true } }
  const kinds = Object.keys(STU_KINDS)
  const q = await admin.from('msg_tasks').select('*').not('hand_push', 'is', null).eq('status', '대기').in('requester_name', kinds).order('id').limit(500)
  if (q.error) return { status: 503, body: { error: 'lookup_failed' } }
  const groups = new Map<string, { id: number; text: string; requester_name?: string; hand_by: string; hand_gen: number }[]>()
  for (const t of q.data || []) { const k = t.hand_push as string; if (!groups.has(k)) groups.set(k, []); groups.get(k)!.push(t) }
  let sent = 0, single = 0, digests = 0, failed = 0
  const a = await activeUsers(admin, now)
  if (a.error) return { status: 503, body: { error: 'lookup_failed' } }
  for (const [to, list] of groups) {
    if (list.length === 1) { single++; const r = await pushHand(admin, list[0].id); if (r.status !== 200) failed++; continue }
    const ids = list.map((t) => t.id)
    const { data: claimed, error: ce } = await admin.from('msg_tasks').update({ hand_push: null, hand_retry: null }).in('id', ids).eq('hand_push', to).eq('status', '대기').select('id,text,requester_name')
    if (ce) { failed++; continue }
    if (!claimed || !claimed.length) continue
    if (!a.set.has(to)) continue   // 근무 시작 전 등 — 보내지 않는다(종전 pushHand 와 같음)
    const s = await admin.from('msg_push_subs').select('*').eq('user_id', to)
    if (s.error) { await admin.from('msg_tasks').update({ hand_push: to }).in('id', claimed.map((t: { id: number }) => t.id)).is('hand_push', null); failed++; continue }
    const payload = stuDigestPayload(claimed)
    const r = await deliver(admin, (s.data || []).map((sub: Sub) => ({ sub, payload })))
    if (!r.sent && r.failed) { await admin.from('msg_tasks').update({ hand_push: to }).in('id', claimed.map((t: { id: number }) => t.id)).is('hand_push', null); failed++; continue }
    digests++; sent += r.sent
  }
  return { status: 200, body: { people: groups.size, digests, single, sent, failed } }
}
