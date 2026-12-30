#!/usr/bin/env python3
# 슈톡 클로슈(진짜 클로드) 도구 — 클로드 세션이 순찰할 때 쓴다. 지침: docs/클로슈-지침.md
#   python3 tools/closhu.py feed                                  지난번 읽은 곳 뒤 새 메시지·남은 일·사람·출근·답 안 한 @클로슈
#   python3 tools/closhu.py get students "name=eq.김민준"           읽기 전용 조회(학생은 이름·학교·학년·담당·재원만)
#   python3 tools/closhu.py say answer "글" --reply 123 --to 고희주 --key answer:123
#   python3 tools/closhu.py say ask "글" --reply 123 --opt "김민준A · 서정중 중3 · 이은지 선생님=이은지" --key ask:123
#   python3 tools/closhu.py task 이수경 "솔라피 승인 확인" --due "2026-10-30 15:00" --note "알림톡 마무리" --key task:alim-1030
#                                                                 그 사람 업무 카드에 할 일 한 줄(메시지 없음, --due 는 한국 시각 'YYYY-MM-DD HH:MM')
#   python3 tools/closhu.py cursor 456                            여기까지 읽음
#   python3 tools/closhu.py leave 김민준 --school 화정고           [퇴원] 글 정리 — 마지막 등원일·이달 수납 주차 + 올릴 글(text)
#                                                                 (클로슈 계정으로 출석 기록을 읽기만 한다 — 2026-12-17 원장님)
#   python3 tools/closhu.py waitseat                              재원생 반 이동 대기 중 희망 반에 자리가 난 줄(open) + 올릴 글(text)·열쇠(key)
# 비밀값은 환경 변수 CLOSHU_TOKEN 에서만 읽는다(저장소·대화에 넣지 않는다).
import argparse
import datetime as DT
import hashlib
import json
import os
import re
import sys
import urllib.error
import urllib.request

URL = 'https://bangdbhqpphqqdwcledg.supabase.co/functions/v1/closhu'
SB = 'https://bangdbhqpphqqdwcledg.supabase.co'
KEY = 'sb_publishable_dE9d1KIbpgYaQkaS2MSrlg_-7SiRJuT'
WD = '월화수목금토일'
LEFT_RE = re.compile(r'^(퇴원|n|no|off|x|중단|비재원|졸업)$', re.I)


def call(body):
    token = os.environ.get('CLOSHU_TOKEN', '')
    if not token:
        sys.exit('CLOSHU_TOKEN 환경 변수가 없습니다 — 클로드 환경 설정의 비밀값을 확인하세요.')
    req = urllib.request.Request(URL, data=json.dumps(body).encode(), method='POST',
                                 headers={'Content-Type': 'application/json', 'x-closhu-token': token})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return r.status, json.loads(r.read().decode() or 'null')
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read().decode() or 'null')
        except ValueError:
            return e.code, None


# ── [퇴원] 정리 (2026-12-17 원장님 "마지막 등원일과 수납해야 하는 이달의 주차를 슈톡에 올리고 퇴원처리할까요?를 물어봐 주세요.
#    통통통에서는 따로 처리해야 합니다") ── 출석 기록은 엣지 함수가 내주지 않아 클로슈 계정으로 직접 읽는다(읽기만).
def rest(path, _t={}):
    import urllib.parse  # noqa: F401
    if 'tok' not in _t:
        tok = os.environ.get('CLOSHU_TOKEN', '')
        if not tok:
            sys.exit('CLOSHU_TOKEN 환경 변수가 없습니다.')
        pw = hashlib.sha256(('shueguk-closhu-sb:' + tok).encode()).hexdigest()
        req = urllib.request.Request(SB + '/auth/v1/token?grant_type=password', method='POST',
                                     data=json.dumps({'email': 'closhu@shueguk.internal', 'password': pw}).encode(),
                                     headers={'apikey': KEY, 'Content-Type': 'application/json'})
        _t['tok'] = json.load(urllib.request.urlopen(req, timeout=30))['access_token']
    req = urllib.request.Request(SB + '/rest/v1' + path, headers={'apikey': KEY, 'Authorization': 'Bearer ' + _t['tok']})
    return json.load(urllib.request.urlopen(req, timeout=60))


def q(v):
    import urllib.parse
    return urllib.parse.quote(v, safe='')


def sch_short(x):
    x = re.sub(r'\s+', '', str(x or ''))
    return re.sub(r'(고등학교|중학교|초등학교)$', lambda m: m.group(1)[0], x)


def md(d):
    return '%d/%d (%s)' % (d.month, d.day, WD[d.weekday()])


def tuition_period(today, middle):
    # 월별 수업 회차(sessions.html)와 같은 규칙 — 중등 1일~말일, 고등 7일~다음 달 6일
    if middle:
        s = today.replace(day=1)
        e = (s.replace(day=28) + DT.timedelta(days=4)).replace(day=1) - DT.timedelta(days=1)
        return s, e, s.month
    s = today.replace(day=7) if today.day >= 7 else (today.replace(day=1) - DT.timedelta(days=1)).replace(day=7)
    e = (s.replace(day=28) + DT.timedelta(days=10)).replace(day=6)
    return s, e, s.month


def leave_info(name, school='', today=None):
    today = today or (DT.datetime.now(DT.timezone.utc) + DT.timedelta(hours=9)).date()
    name = re.sub(r'\s+', '', name)
    base = re.sub(r'[A-Z]$', '', name)
    stus = [x for x in rest('/students?select=name,school,grade,enrolled,teacher&limit=5000') if x.get('name')]
    def b(x): return re.sub(r'[A-Z]$', '', re.sub(r'\s+', '', x['name']))
    cand = [x for x in stus if (x['name'] == name if name != base else b(x) == base)]
    if school:
        ss = sch_short(school)
        cand = [x for x in cand if sch_short(x.get('school')).startswith(ss) or ss.startswith(sch_short(x.get('school')) or '-')]
    if len(cand) > 1:
        live = [x for x in cand if not LEFT_RE.match(str(x.get('enrolled') or '').strip())]
        if len(live) == 1:
            cand = live
    if not cand:
        return {'error': 'not_found', 'name': name, 'school': school}
    if len(cand) > 1:
        return {'error': 'ambiguous', 'candidates': ['%s · %s · %s' % (x['name'], x.get('school') or '', x.get('grade') or '') for x in cand]}
    st = cand[0]
    # 출석 이름: 정확히 + (같은 바탕 이름이 이 학생뿐이면) 끝 A 를 떼거나 붙인 이름 — 학교가 다른 학생과 잇지 않는다
    names = [st['name']]
    same = [x for x in stus if b(x) == b(st)]
    if len(same) == 1:
        names += [b(st), b(st) + 'A']
    names = sorted(set(names))
    att = rest('/attendance?select=date,class_id,book,status,memo&student_plain=in.(' + ','.join(q('"%s"' % n) for n in names) + ')'
               + '&date=lte.' + today.isoformat() + '&order=date.desc&limit=1000')
    cids = sorted({a['class_id'] for a in att if a.get('class_id')})
    cls = {}
    if cids:
        for c in rest('/tt_classes?select=class_id,name,day,start_time&class_id=in.(' + ','.join(q(c) for c in cids) + ')'):
            cls[c['class_id']] = c
    def cname(a):
        c = cls.get(a.get('class_id'))
        return (c['name'] + ' ' + c['day'] + c['start_time']) if c else ('수업(' + str(a.get('class_id')) + ')')
    came = [a for a in att if a.get('status') in ('출석', '지각')]
    last = came[0] if came else None
    middle = '중' in str(st.get('grade') or '') and '고' not in str(st.get('grade') or '')
    ps, pe, mon = tuition_period(today, middle)
    # 수업 주차는 수요일 시작(수~화) — 그 주 금요일이 이 기간에 들면 이달 주차로 센다(수~일 수업 날의 가운데)
    weds = [ps + DT.timedelta(days=i) for i in range(-6, (pe - ps).days + 1)
            if (ps + DT.timedelta(days=i)).weekday() == 2 and ps <= ps + DT.timedelta(days=i + 2) <= pe]
    def week_no(d): return max(1, sum(1 for w in weds if w <= d))
    in_p = [a for a in att if ps.isoformat() <= a['date'] <= pe.isoformat()]
    came_p = [a for a in in_p if a.get('status') in ('출석', '지각')]
    abs_p = [a for a in in_p if a.get('status') == '결석']
    out = {'student': {'name': st['name'], 'school': st.get('school') or '', 'grade': st.get('grade') or '',
                       'enrolled': st.get('enrolled') or '', 'teacher': st.get('teacher') or ''},
           'att_names': names, 'today': today.isoformat(),
           'period': {'month': mon, 'from': ps.isoformat(), 'to': pe.isoformat(), 'level': '중등' if middle else '고등',
                      'weeks': [w.isoformat() for w in weds]},
           'last_attend': ({'date': last['date'], 'class': cname(last), 'status': last['status']} if last else None),
           'in_period': {'came': [a['date'] for a in came_p], 'absent': [a['date'] for a in abs_p]}}
    lines = ['[퇴원 정리] %s · %s · %s' % (st['name'], st.get('school') or '학교 미상', st.get('grade') or '')]
    if last:
        ld = DT.date.fromisoformat(last['date'])
        lines.append('마지막 등원: %s %s (%s)' % (md(ld), cname(last), last['status']))
    else:
        lines.append('마지막 등원: 출석 기록이 없습니다.')
    lines.append('이달 수강 기간: %d월 (%d/%d~%d/%d, %s 기준) · %d주' % (mon, ps.month, ps.day, pe.month, pe.day, out['period']['level'], len(weds)))
    if last and ps.isoformat() <= last['date']:
        k = week_no(DT.date.fromisoformat(last['date']))
        out['pay_weeks'] = k
        lines.append('수납할 주차: %d월 %s (%d주 · 이 기간 등원 %d회%s)' % (
            mon, '1주차' if k == 1 else '1주차~%d주차' % k, k, len(came_p), (' · 결석 %d회' % len(abs_p)) if abs_p else ''))
    else:
        out['pay_weeks'] = 0
        lines.append('수납할 주차: 없음 — 이달 수강 기간에 등원 기록이 없습니다.')
    if LEFT_RE.match(str(st.get('enrolled') or '').strip()):
        lines.append('이미 학생정보에는 \'%s\'로 되어 있습니다.' % st.get('enrolled'))
    lines.append('퇴원 처리할까요? 아래 [퇴원 처리하기]를 누르면 슈퍼스타 관리에서 처리할 수 있어요.')
    lines.append('통통통에서는 따로 처리해야 합니다.')
    out['text'] = '\n'.join(lines)
    return out


# ── 재원생 반 이동 대기 · 여석 (2026-12-30 원장님 "재원생 대기 중 해당 반에 여석이 나면 슈톡에 대표님을 태그해서 알려줘") ──
#    희망 반(want_class_id)을 고른 '재원' 대기 줄만 본다. 자리 = 그 반 명단 인원 < 정원(대기 줄 cap, 없으면 반 cap).
def _tok_name(t):
    return re.sub(r'^\([^)]*\)|\([^)]*\)$', '', t).strip()


def waitseat_info():
    import urllib.parse as U
    rows = rest('/student_waitlist?select=id,name,school,grade,want_book,want_class_id,want_class_name,cap,started_on'
                '&kind=eq.' + U.quote('재원') + '&status=eq.' + U.quote('대기') + '&want_class_id=neq.')
    ids = sorted({r['want_class_id'] for r in rows if r.get('want_class_id')})
    cls = {}
    if ids:
        for c in rest('/tt_classes?select=book,class_id,name,day,start_time,teacher,location,roster,cap&class_id=in.(%s)'
                      % ','.join(U.quote(i) for i in ids)):
            cls.setdefault(c['class_id'], []).append(c)
    out = []
    for r in rows:
        cs = cls.get(r['want_class_id']) or []
        if r.get('want_book'):
            cs = [c for c in cs if c['book'] == r['want_book']] or cs
        if len(cs) != 1:
            out.append({'wid': r['id'], 'name': r['name'], 'error': 'class_not_found' if not cs else 'class_ambiguous'})
            continue
        c = cs[0]
        toks = [t for t in (c.get('roster') or '').split() if t]
        n = len(toks)
        cap = r.get('cap') or c.get('cap')
        base = re.sub(r'[A-Z]$', '', r['name'])
        already = any(_tok_name(t) in (r['name'], base) for t in toks)
        item = {'wid': r['id'], 'name': r['name'], 'school': r.get('school') or '', 'grade': r.get('grade') or '',
                'class_id': c['class_id'], 'book': c['book'], 'class': c['name'],
                'when': '%s %s' % (c.get('day') or '', c.get('start_time') or ''), 'teacher': c.get('teacher') or '',
                'count': n, 'cap': cap, 'already': already, 'open': bool(cap) and n < cap and not already}
        if item['open']:
            item['key'] = 'waitseat:%s:%s:%d' % (r['id'], c['class_id'], n)
            # 마지막 줄 '#대기 줄번호 반ID'는 슈톡 화면이 [반 옮기기] 버튼을 만들 때 읽고 글에서는 숨긴다(messenger.html wsOf)
            item['text'] = ('[대기 여석] %s(%s %s) 학생이 기다리는 반에 자리가 났습니다.\n'
                            '희망 반: %s · %s · %s선생님 — 지금 %d명 / 정원 %d명\n'
                            '박언호대표님, 이 반으로 옮길까요? [반 옮기기]를 누르면 슈국 스케쥴에서 이동 확인 창이 열립니다.\n'
                            '#대기 %s %s') % (
                r['name'], item['school'], item['grade'], c['name'], item['when'], item['teacher'], n, cap,
                r['id'], c['class_id'])
        out.append(item)
    return {'rows': out, 'open': [x for x in out if x.get('open')]}


def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest='cmd', required=True)
    sub.add_parser('feed')
    g = sub.add_parser('get'); g.add_argument('table'); g.add_argument('query', nargs='?', default='')
    s = sub.add_parser('say')
    s.add_argument('kind', choices=['note', 'answer', 'ask', 'summary']); s.add_argument('text')
    s.add_argument('--reply', type=int); s.add_argument('--to', action='append', default=[])
    s.add_argument('--opt', action='append', default=[], help='"보기 글=선생님 이름"')
    s.add_argument('--key')
    s.add_argument('--file', action='append', default=[], help='그림·PDF 경로 — 4개까지, 하나에 8MB (msg-files 버킷, 2026-12-20)')
    t = sub.add_parser('task')
    t.add_argument('to'); t.add_argument('text')
    t.add_argument('--due', help="언제까지 — 한국 시각 'YYYY-MM-DD HH:MM'")
    t.add_argument('--note', default=''); t.add_argument('--key')
    c = sub.add_parser('cursor'); c.add_argument('id', type=int)
    lv = sub.add_parser('leave'); lv.add_argument('name'); lv.add_argument('--school', default='')
    lv.add_argument('--today', help='검사용 — YYYY-MM-DD')
    sub.add_parser('waitseat')
    a = ap.parse_args()
    if a.cmd == 'waitseat':
        print(json.dumps(waitseat_info(), ensure_ascii=False, indent=1))
        return
    if a.cmd == 'leave':
        out = leave_info(a.name, a.school, DT.date.fromisoformat(a.today) if a.today else None)
        print(json.dumps(out, ensure_ascii=False, indent=1))
        return
    if a.cmd == 'feed':
        st, out = call({'action': 'feed'})
    elif a.cmd == 'get':
        st, out = call({'action': 'get', 'table': a.table, 'query': a.query})
    elif a.cmd == 'say':
        body = {'action': 'say', 'kind': a.kind, 'text': a.text}
        if a.reply: body['reply_to'] = a.reply
        if a.to: body['to'] = a.to
        if a.opt: body['options'] = [{'label': o.rsplit('=', 1)[0], 'name': o.rsplit('=', 1)[1]} for o in a.opt]
        if a.key: body['key'] = a.key
        if a.file:
            import base64, os
            mt = {'.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.pdf': 'application/pdf'}
            body['files'] = []
            for f in a.file:
                ext = os.path.splitext(f)[1].lower()
                if ext not in mt: raise SystemExit('첨부는 그림(png·jpg·webp·gif)·PDF 만: ' + f)
                with open(f, 'rb') as fh: data = fh.read()
                if len(data) > 8 * 1024 * 1024: raise SystemExit('8MB 넘는 파일: ' + f)
                body['files'].append({'name': os.path.basename(f), 'mime': mt[ext], 'data': base64.b64encode(data).decode()})
        st, out = call(body)
    elif a.cmd == 'task':
        body = {'action': 'task', 'to': a.to, 'text': a.text, 'note': a.note}
        if a.due:
            if not re.fullmatch(r'\d{4}-\d{2}-\d{2} \d{2}:\d{2}', a.due):
                sys.exit("--due 는 한국 시각 'YYYY-MM-DD HH:MM' 꼴로 적어 주세요.")
            body['due'] = a.due.replace(' ', 'T') + ':00+09:00'
        if a.key: body['key'] = a.key
        st, out = call(body)
    else:
        st, out = call({'action': 'cursor', 'id': a.id})
    print(json.dumps(out, ensure_ascii=False, indent=1))
    if st >= 400:
        sys.exit('HTTP %d' % st)


if __name__ == '__main__':
    main()
