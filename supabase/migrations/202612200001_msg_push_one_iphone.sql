-- 같은 아이폰에 '슈국 티쳐스'·'슈톡' 두 홈 화면 앱을 깔면 알림이 두 번 온다 (2026-12-20 원장님)
-- 아이폰은 홈 화면 앱마다 저장소·서비스 워커가 따로라 구독(endpoint)이 둘 생긴다.
-- 한 사람의 아이폰 구독은 하나만 남긴다 — 슈톡 앱 구독이 있으면 그것, 없으면 마지막에 저장한 것.
-- app: 'shuetalk'(슈톡 앱) / 'teachers'(티쳐스 앱 안에서 연 슈톡) / ''(옛 화면). 컴퓨터·안드로이드는 그대로.
alter table public.msg_push_subs add column if not exists app text not null default '';
do $$ begin
  alter table public.msg_push_subs add constraint msg_push_subs_app_check check (app in ('', 'shuetalk', 'teachers'));
exception when duplicate_object then null; end $$;

drop function if exists public.msg_push_save(jsonb, text, text);
create or replace function public.msg_push_save(p_sub jsonb, p_mode text default 'all', p_ua text default '', p_app text default '')
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.teacher_accounts := private.msg_me();
  v_ep text := coalesce(p_sub->>'endpoint', '');
  v_p text := coalesce(p_sub#>>'{keys,p256dh}', '');
  v_a text := coalesce(p_sub#>>'{keys,auth}', '');
  v_mode text := case when p_mode = 'mention' then 'mention' else 'all' end;
  v_app text := case when p_app in ('shuetalk', 'teachers') then p_app else '' end;
  v_ua text := left(coalesce(p_ua, ''), 300);
  v_iph boolean := coalesce(p_ua, '') ~ 'iPhone';
  v_row public.msg_push_subs;
begin
  if v_me.user_id is null then
    raise exception 'not_teacher' using errcode = '42501';
  end if;
  if v_ep !~ '^https://' or length(v_ep) > 1000 or length(v_p) not between 20 and 200 or length(v_a) not between 8 and 100 then
    raise exception 'bad_sub';
  end if;
  -- 슈톡 앱이 아닌 곳에서 연 슈톡은, 같은 사람의 슈톡 앱 아이폰 구독이 있으면 저장하지 않는다
  if v_iph and v_app <> 'shuetalk' and exists (
       select 1 from public.msg_push_subs s
        where s.user_id = v_me.user_id and s.endpoint <> v_ep and s.app = 'shuetalk' and s.ua ~ 'iPhone') then
    delete from public.msg_push_subs where endpoint = v_ep and user_id = v_me.user_id;
    return jsonb_build_object('skipped', 'shuetalk', 'mode', v_mode);
  end if;
  insert into public.msg_push_subs (user_id, endpoint, p256dh, auth, mode, ua, app)
  values (v_me.user_id, v_ep, v_p, v_a, v_mode, v_ua, v_app)
  on conflict (endpoint) do update set
    user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
    mode = excluded.mode, ua = excluded.ua, app = excluded.app, updated_at = now(), fail_count = 0
  returning * into v_row;
  -- 같은 사람의 다른 아이폰 구독은 지운다
  if v_iph then
    delete from public.msg_push_subs s
     where s.user_id = v_me.user_id and s.endpoint <> v_ep and s.ua ~ 'iPhone';
  end if;
  return jsonb_build_object('id', v_row.id, 'mode', v_row.mode, 'app', v_row.app);
end;
$$;

create or replace function public.msg_push_state(p_endpoint text)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_me public.teacher_accounts := private.msg_me();
  v_row public.msg_push_subs;
begin
  if v_me.user_id is null then
    raise exception 'not_teacher' using errcode = '42501';
  end if;
  select * into v_row from public.msg_push_subs where endpoint = p_endpoint and user_id = v_me.user_id;
  return jsonb_build_object(
    'saved', v_row.id is not null,
    'mode', coalesce(v_row.mode, 'all'),
    'app', coalesce(v_row.app, ''),
    'devices', (select count(*) from public.msg_push_subs s where s.user_id = v_me.user_id));
end;
$$;

revoke all on function public.msg_push_save(jsonb, text, text, text) from public, anon;
grant execute on function public.msg_push_save(jsonb, text, text, text) to authenticated;
revoke all on function public.msg_push_state(text) from public, anon;
grant execute on function public.msg_push_state(text) to authenticated;
