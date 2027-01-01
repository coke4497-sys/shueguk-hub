-- 2027-01-01 원장님 "기본 근무표대로": 그 날 근무표(work_shifts)에 그 사람 칸이 없으면(근무 일지 명단 등록 전 근무 등)
-- 기본 근무표(work_roster)의 그 요일 시각으로 근무 시작·끝을 잡는다. 그 날 기록한 센터 칸이 있으면 그 칸을, 없으면 그 요일 가장 이른 시작·늦은 끝.
-- 월·화처럼 기본 근무표가 없는 요일은 종전대로 누른 시각 그대로.
create or replace function private.work_sched_start(p_user uuid, p_ymd date)
 returns timestamptz language sql stable security definer set search_path to '' as $$
  select (p_ymd + coalesce(
    (select min(start_hm) from public.work_shifts where ymd = p_ymd and user_id = p_user),
    (select min(r.start_hm) from public.work_roster r where r.dow = extract(isodow from p_ymd)::int
       and r.loc = coalesce((select w.loc from public.work_records w where w.user_id = p_user and w.ymd = p_ymd order by w.id limit 1), r.loc)),
    (select min(start_hm) from public.work_roster where dow = extract(isodow from p_ymd)::int)
  )::time) at time zone 'Asia/Seoul'
$$;
create or replace function private.work_sched_end(p_user uuid, p_ymd date)
 returns timestamptz language sql stable security definer set search_path to '' as $$
  select (p_ymd + coalesce(
    (select max(end_hm) from public.work_shifts where ymd = p_ymd and user_id = p_user),
    (select max(r.end_hm) from public.work_roster r where r.dow = extract(isodow from p_ymd)::int
       and r.loc = coalesce((select w.loc from public.work_records w where w.user_id = p_user and w.ymd = p_ymd order by w.id desc limit 1), r.loc)),
    (select max(end_hm) from public.work_roster where dow = extract(isodow from p_ymd)::int)
  )::time) at time zone 'Asia/Seoul'
$$;
revoke all on function private.work_sched_start(uuid, date) from public, anon, authenticated;
revoke all on function private.work_sched_end(uuid, date) from public, anon, authenticated;
