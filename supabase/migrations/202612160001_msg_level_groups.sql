-- 슈톡 @고등티쳐스 · @중등티쳐스 (2026-12-16 원장님 "슈톡에 태그 고등티쳐스, 중등티쳐스 나눠서 만들어주세요")
-- 원장님 선택: 구성원 = H WORK 학년 담당 표 그대로(선생님만, 조교 제외) · 받은 사람 할 일 = 일반 할 일(체크해야 끝, 확인만이 아님) · 보낸 사람은 뺀다.
--   고등 = 이수경·배선주·우현정·김현지·김덕기·이한슬·남주혜·김지원·이승연·김사명
--   중등 = 이은지·박예솔·남주혜
-- 명단은 private.msg_level_names 한 곳(화면 messenger.html LEVEL_NAMES 와 두 벌 — 선생님이 바뀌면 함께).
-- msg_send 는 실제 DB 본문(202611270001 hidden 포함) + 두 묶음, msg_edit 는 할 일 글에서 두 태그를 뺀다.
-- 이 뒤에 msg_send 를 다시 정의하는 마이그레이션은 두 묶음을 빠뜨리지 말 것.

create or replace function private.msg_level_names(p_level text)
returns text[] language sql immutable set search_path = '' as $$
  select case p_level
    when '고등' then array['이수경','배선주','우현정','김현지','김덕기','이한슬','남주혜','김지원','이승연','김사명']
    when '중등' then array['이은지','박예솔','남주혜']
    else '{}'::text[] end;
$$;
revoke all on function private.msg_level_names(text) from public, anon, authenticated;

create or replace function public.msg_send(p_body text, p_files jsonb default '[]'::jsonb, p_mentions uuid[] default '{}'::uuid[], p_reply bigint default null::bigint)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_me public.teacher_accounts := private.msg_me();
  v_body text := btrim(coalesce(p_body, ''));
  v_files jsonb := coalesce(p_files, '[]'::jsonb);
  v_text text;
  v_all boolean := v_body ~ '@(모두|전체)';
  v_att boolean := v_body ~ '^\[(결석|지각|이동)\]';   -- 결석·지각·이동 꼬리표 = 담당 선생님 '확인'만 (202610200003)
  v_ast boolean := v_body ~ '@조교';                  -- @조교 = 나를 뺀 조교 모두 (202610200007)
  v_tch boolean := v_body ~ '@선생님';                -- @선생님 = 나를 뺀 선생님 모두(원장님 포함)
  v_hs boolean := v_body ~ '@고등티쳐스';             -- @고등티쳐스 = 고등 담당 선생님(나 빼고), 일반 할 일 (202612160001)
  v_ms boolean := v_body ~ '@중등티쳐스';             -- @중등티쳐스 = 중등 담당 선생님(나 빼고), 일반 할 일
  v_grp boolean;
  v_ids uuid[] := coalesce(p_mentions, '{}'::uuid[]);
  v_id bigint;
  r record;
begin
  if v_me.user_id is null then
    raise exception 'not_teacher' using errcode = '42501';
  end if;
  if jsonb_typeof(v_files) <> 'array' or jsonb_array_length(v_files) > 10 then
    raise exception 'bad_files';
  end if;
  if exists (
    select 1 from jsonb_array_elements(v_files) f
    where jsonb_typeof(f) <> 'object'
       or coalesce(f->>'path', '') !~ '^m/[0-9]{6}/[A-Za-z0-9]{16,40}(\.[A-Za-z0-9]{1,10})?$'
       or length(coalesce(f->>'name', '')) not between 1 and 200
  ) then
    raise exception 'bad_files';
  end if;
  if v_body = '' and jsonb_array_length(v_files) = 0 then
    raise exception 'empty';
  end if;
  if length(v_body) > 4000 then
    raise exception 'too_long';
  end if;

  -- @모두(@전체) = 나를 뺀 활성 교사 모두에게 '확인만 하면 되는' 할 일
  if v_all then
    v_ids := v_ids || array(select t.user_id from public.teacher_accounts t where t.active and not t.hidden and t.user_id <> v_me.user_id);
  end if;
  -- @조교·@선생님 = 그 역할의 활성 계정 모두(나 빼고), @모두처럼 '확인만 하면 되는' 할 일
  if v_ast then
    v_ids := v_ids || array(select t.user_id from public.teacher_accounts t where t.active and not t.hidden and t.role = 'assistant' and t.user_id <> v_me.user_id);
  end if;
  if v_tch then
    v_ids := v_ids || array(select t.user_id from public.teacher_accounts t where t.active and not t.hidden and t.role in ('teacher', 'admin') and t.user_id <> v_me.user_id);
  end if;
  -- @고등티쳐스·@중등티쳐스 = 그 학년 담당 선생님(나 빼고), @이름처럼 일반 할 일
  if v_hs then
    v_ids := v_ids || array(select t.user_id from public.teacher_accounts t where t.active and not t.hidden and t.display_name = any (private.msg_level_names('고등')) and t.user_id <> v_me.user_id);
  end if;
  if v_ms then
    v_ids := v_ids || array(select t.user_id from public.teacher_accounts t where t.active and not t.hidden and t.display_name = any (private.msg_level_names('중등')) and t.user_id <> v_me.user_id);
  end if;
  v_grp := v_all or v_ast or v_tch;

  if p_reply is not null and not exists (select 1 from public.msg_messages where id = p_reply) then
    raise exception 'bad_reply';
  end if;

  insert into public.msg_messages (author, author_name, body, files, reply_to)
  values (v_me.user_id, v_me.display_name, v_body, v_files, p_reply)
  returning id into v_id;

  -- 할 일 글 = 메시지에서 @이름(뒤의 T·선생님·쌤·조교·님 — 한 칸 띄어도 — 포함)을 뺀 것
  v_text := v_body;
  for r in
    select t.display_name from public.teacher_accounts t
    where t.active and t.user_id = any (v_ids)
    order by length(t.display_name) desc
  loop
    v_text := regexp_replace(v_text,
      '@' || regexp_replace(r.display_name, '([.^$|?*+()\[\]{}\\])', '\\\1', 'g') || '( ?(T|선생님|쌤|조교|님))?',
      '', 'g');
  end loop;
  v_text := regexp_replace(v_text, '@(모두|전체)( ?(선생님|님|에게))?', '', 'g');
  v_text := regexp_replace(v_text, '@(조교|선생님)(들)?( ?(님|에게))?', '', 'g');
  v_text := regexp_replace(v_text, '@(고등|중등)티쳐스( ?(님|에게))?', '', 'g');
  v_text := btrim(regexp_replace(v_text, '\s+', ' ', 'g'));
  if v_text = '' then
    v_text := case when jsonb_array_length(v_files) > 0 then '파일 확인' else '메시지 확인' end;
  end if;
  v_text := left(v_text, 300);

  insert into public.msg_tasks (message_id, assignee, assignee_name, requester, requester_name, text, ack_only)
  select v_id, t.user_id, t.display_name, v_me.user_id, v_me.display_name, v_text, v_grp or v_att
  from public.teacher_accounts t
  where t.active and t.user_id = any (v_ids)
    and (not (v_grp or v_att or v_hs or v_ms) or t.user_id <> v_me.user_id)   -- 묶음·결석/지각/이동은 나를 늘 뺀다
  order by t.display_name;

  return (
    select jsonb_build_object(
      'message', to_jsonb(m),
      'tasks', coalesce((select jsonb_agg(to_jsonb(k) order by k.id) from public.msg_tasks k where k.message_id = v_id), '[]'::jsonb))
    from public.msg_messages m where m.id = v_id
  );
end;
$function$;

create or replace function public.msg_edit(p_id bigint, p_body text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_me public.teacher_accounts := private.msg_me();
  v_m public.msg_messages;
  v_body text := btrim(coalesce(p_body, ''));
  v_text text;
  r record;
begin
  if v_me.user_id is null then
    raise exception 'not_teacher' using errcode = '42501';
  end if;
  select * into v_m from public.msg_messages where id = p_id for update;
  if v_m.id is null then
    raise exception 'not_found';
  end if;
  -- 글쓴이 본인만 — 작성자 없는 글(클로슈·카카오채널·활동 알림)도 고칠 수 없다
  if v_m.author is null or v_m.author is distinct from v_me.user_id then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if v_m.deleted_at is not null then
    raise exception 'msg_deleted';
  end if;
  if v_body = '' and jsonb_array_length(v_m.files) = 0 then
    raise exception 'empty';
  end if;
  if length(v_body) > 4000 then
    raise exception 'too_long';
  end if;

  if v_body is distinct from v_m.body then
    update public.msg_messages set body = v_body, edited_at = now(), updated_at = now()
    where id = p_id returning * into v_m;

    -- 아직 '대기'인 할 일 글을 새 글에 맞춘다(msg_send 와 같은 규칙)
    if exists (select 1 from public.msg_tasks k where k.message_id = p_id and k.status = '대기') then
      v_text := v_body;
      for r in
        select t.display_name from public.teacher_accounts t
        where t.active and position('@' || t.display_name in v_body) > 0
        order by length(t.display_name) desc
      loop
        v_text := regexp_replace(v_text,
          '@' || regexp_replace(r.display_name, '([.^$|?*+()\[\]{}\\])', '\\\1', 'g') || '( ?(T|선생님|쌤|조교|님))?',
          '', 'g');
      end loop;
      v_text := regexp_replace(v_text, '@(모두|전체)( ?(선생님|님|에게))?', '', 'g');
      v_text := regexp_replace(v_text, '@(조교|선생님)(들)?( ?(님|에게))?', '', 'g');
      v_text := regexp_replace(v_text, '@(고등|중등)티쳐스( ?(님|에게))?', '', 'g');
      v_text := btrim(regexp_replace(v_text, '\s+', ' ', 'g'));
      if v_text = '' then
        v_text := case when jsonb_array_length(v_m.files) > 0 then '파일 확인' else '메시지 확인' end;
      end if;
      v_text := left(v_text, 300);
      update public.msg_tasks set text = v_text, updated_at = now()
      where message_id = p_id and status = '대기' and text is distinct from v_text;
    end if;
  end if;

  return jsonb_build_object(
    'message', to_jsonb(v_m),
    'tasks', coalesce((select jsonb_agg(to_jsonb(k) order by k.id) from public.msg_tasks k where k.message_id = p_id), '[]'::jsonb));
end;
$function$;
