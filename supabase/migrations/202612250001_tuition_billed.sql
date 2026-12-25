-- 실제로 청구한 수강료 기록 (2026-12-25 원장님 "12월에 청구 금액이 화면상에 달라서는 안됩니다")
-- 월별 수업 회차(sessions.html)는 수업 회차로 금액을 계산하는데, 2026년 12월은 14일에 학년 승급·시간표 개편이 있어 계산값이 실제 청구와 달라졌다.
-- 그 달에 기록이 있으면 화면은 계산 대신 이 표의 금액을 보여 준다. 학생 이름이 있어 줄(데이터)은 저장소에 두지 않는다. 교사는 읽기만.
create table if not exists public.tuition_billed (
  id         bigint generated always as identity primary key,
  ym         text    not null check (ym ~ '^\d{4}-\d{2}$'),
  name       text    not null check (char_length(name) between 1 and 40),
  grade      text    not null,                 -- 그 달 화면의 학년('고1' …)
  base       integer not null check (base >= 0),
  extra      integer not null default 0,       -- 추가 횟수
  unit       integer not null default 0,       -- 추가 1회 금액
  amount     integer generated always as (base + extra * unit) stored,
  is_new     boolean not null default false,   -- 그 달 신입
  created_at timestamptz not null default now(),
  unique (ym, name)
);
alter table public.tuition_billed enable row level security;
revoke all on public.tuition_billed from public, anon, authenticated;
drop policy if exists tuition_billed_read on public.tuition_billed;
create policy tuition_billed_read on public.tuition_billed for select to authenticated using (true);
grant select on public.tuition_billed to authenticated;
grant all on public.tuition_billed to service_role;
do $$ begin
  if to_regprocedure('private.audit_attach(text)') is not null then perform private.audit_attach('tuition_billed'); end if;
end $$;
