-- 입학 상담 신청서 → 대기 슈스 예비 명단 (2026-12-07 원장님 "상담 신청이 대기 슈스로 바로 들어가게" · "탈리와 노션을 거칠 필요가 없어요")
-- 학부모님이 공개 페이지(리포트 consult.html)에서 낸 신청을 공개 키로 이 함수에 바로 넣는다(Tally·노션·엣지 함수 없음 — 수파베이스에 쌓기만).
-- · student_waitlist 예비 줄 하나 — author_name '상담 신청서', cs_stage '문의', cs_via '상담 신청서', cs_note = 상담 가능 시간 + 문의 사항
-- · 슈톡 글(작성자 없음, author_name '상담 신청서', bot {kind:'consult', wid, to}) + 원장님(admin)·박언호 대표님(parkeh) 업무 카드 할 일
-- · 같은 학부모님 번호는 하루 3건, 전체는 하루 60건까지(장난 신청 막기)
-- · 연도 = 학원 학년도(12월 둘째 월요일에 바뀜 — superstar.html wtNowYear 와 같은 규칙), 학년은 신청서에 적은 '지금 학년'

alter table public.student_waitlist drop constraint if exists student_waitlist_cs_via_check;
alter table public.student_waitlist add constraint student_waitlist_cs_via_check
  check (cs_via in ('', '전화', '카카오톡', '카카오채널', '방문', '소개', '상담 신청서', '기타'));

create or replace function public.consult_apply(p jsonb)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_name text := left(btrim(coalesce(p->>'name', '')), 30);
  v_sex text := left(btrim(coalesce(p->>'sex', '')), 4);
  v_school text := left(btrim(coalesce(p->>'school', '')), 40);
  v_grade text := left(btrim(coalesce(p->>'grade', '')), 10);
  v_pp text := regexp_replace(coalesce(p->>'phone_parent', ''), '[^0-9]', '', 'g');
  v_ps text := regexp_replace(coalesce(p->>'phone_student', ''), '[^0-9]', '', 'g');
  v_when text := left(btrim(coalesce(p->>'when', '')), 300);
  v_ask text := left(btrim(coalesce(p->>'ask', '')), 1500);
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_y int := extract(year from v_today)::int;
  v_d1 date; v_mon date; v_year int; v_g text; v_memo text; v_note text;
  v_to uuid[]; v_w public.student_waitlist; v_m public.msg_messages; v_fmt text;
begin
  if v_name = '' then raise exception 'no_name'; end if;
  if v_pp !~ '^01[0-9]{8,9}$' then raise exception 'bad_phone'; end if;
  if v_ps <> '' and v_ps !~ '^01[0-9]{8,9}$' then raise exception 'bad_phone'; end if;
  perform pg_advisory_xact_lock(hashtext('consult_apply:' || v_pp));
  if (select count(*) from public.student_waitlist w where w.cs_via = '상담 신청서'
      and regexp_replace(w.phone_parent, '[^0-9]', '', 'g') = v_pp and w.created_at > now() - interval '1 day') >= 3 then
    raise exception 'too_many';
  end if;
  if (select count(*) from public.student_waitlist w where w.cs_via = '상담 신청서' and w.created_at > now() - interval '1 day') >= 60 then
    raise exception 'too_many';
  end if;
  -- 학원 학년도: 12월 둘째 월요일부터 다음 해
  v_d1 := make_date(v_y, 12, 1);
  v_mon := v_d1 + ((8 - extract(isodow from v_d1)::int) % 7) + 7;
  v_year := case when v_today >= v_mon then v_y + 1 else v_y end;
  v_g := case when v_grade ~ '^(초[1-6]|중[1-3]|고[1-3])$' then v_grade else '' end;
  v_fmt := regexp_replace(v_pp, '^(01[0-9])([0-9]{3,4})([0-9]{4})$', '\1-\2-\3');
  v_memo := left(concat_ws(' · ',
    nullif(case when v_sex in ('남', '여') then v_sex || '학생' else '' end, ''),
    nullif(case when v_g = '' and v_grade <> '' then v_grade else '' end, ''),
    nullif(case when v_ps <> '' then '학생 ' || regexp_replace(v_ps, '^(01[0-9])([0-9]{3,4})([0-9]{4})$', '\1-\2-\3') else '' end, '')), 300);
  v_note := left(concat_ws(chr(10),
    nullif(case when v_when <> '' then '상담 가능 시간: ' || v_when else '' end, ''),
    nullif(case when v_ask <> '' then '문의: ' || v_ask else '' end, '')), 2000);
  insert into public.student_waitlist (kind, name, year, grade, school, phone_parent, memo, author_name, updated_by_name,
                                       cs_stage, cs_via, cs_note, cs_log)
  values ('예비', v_name, v_year, v_g, v_school, v_fmt, v_memo, '상담 신청서', '상담 신청서',
          '문의', '상담 신청서', v_note,
          jsonb_build_array(jsonb_build_object('at', to_char(now() at time zone 'Asia/Seoul', 'YYYY-MM-DD HH24:MI'),
                                               'by', '상담 신청서', 'what', '홈페이지 상담 신청서로 문의')))
  returning * into v_w;

  select array_agg(t.user_id order by t.display_name) into v_to
    from public.teacher_accounts t where t.active and (t.role = 'admin' or t.login_id = 'parkeh');
  insert into public.msg_messages (author, author_name, body, files, reply_to, bot)
  values (null, '상담 신청서',
          '[입학상담] 새 상담 신청 — ' || v_name || ' (' || concat_ws(' ', nullif(v_school, ''), nullif(v_grade, '')) || ')' || chr(10)
            || '학부모님 ' || v_fmt || chr(10) || coalesce(nullif(v_note, ''), '(문의 내용 없음)') || chr(10)
            || '대기 슈스 예비 명단에 올렸습니다.',
          '[]'::jsonb, null,
          jsonb_build_object('kind', 'consult', 'wid', v_w.id, 'to', to_jsonb(coalesce(v_to, '{}'::uuid[]))))
  returning * into v_m;
  insert into public.msg_tasks (message_id, assignee, assignee_name, requester, requester_name, text)
  select v_m.id, t.user_id, t.display_name, null, '상담 신청서',
         left('[입학상담] 상담 신청 확인 — ' || v_name || ' ' || concat_ws(' ', nullif(v_school, ''), nullif(v_grade, '')) || ' · 학부모님 ' || v_fmt, 300)
    from public.teacher_accounts t where t.active and (t.role = 'admin' or t.login_id = 'parkeh');
  return jsonb_build_object('wid', v_w.id, 'mid', v_m.id);
end;
$$;
revoke all on function public.consult_apply(jsonb) from public, authenticated;
grant execute on function public.consult_apply(jsonb) to anon, service_role;
