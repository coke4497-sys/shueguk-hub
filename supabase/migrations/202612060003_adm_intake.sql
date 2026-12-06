-- 입학 신청서 · 동의서 (2026-12-06 원장님 "입학상담시 학부모님과 학생이 직접 패드에 개인 정보를 입력하는 절차가 있어요. 그때 학생 정보,
--   개인정보 활용동의, 수강료 환불 규정과 무단 결석 3회 시 권고 퇴원, 잦은 지각이나 과제 미이행, 태도 불량 시 상담과 경고 절차를 거쳐
--   권고퇴원 처리됨을 동의받고 싶어요" → 고른 것: 손가락 서명 · 문구는 클로슈 초안 → 원장님 확인 ·
--   입력 항목 = 기본(이름·학교·학년·학부모님 연락처) + 학생 연락처·학부모님 2 + 알게 된 경로·형제 재원 + 학습 상황·희망 시간)
--
-- · adm_intakes : 패드에서 낸 신청서 한 장 — wait_id(대기 슈스 예비 줄, 지우면 비움), data(학생·학부모님·경로·학습 상황 — 화면이 정한 모양),
--                 terms_ver·terms(동의한 문구 그대로의 사본 — 문구를 나중에 고쳐도 그때 본 글이 남는다), agree(항목마다 동의 여부·시각),
--                 signer_name·signer_rel·signature(손가락 서명 PNG data URL, 300KB 이하)·signed_at, by_name(패드를 건넨 선생님).
-- · 쓰기 = 학원 패드(선생님 로그인 상태)에서만. 권한 = 045 규칙(authenticated 전체 허용, 공개 키 차단). 090 누가 기록. 두 번 돌려도 안전하다.

create table if not exists public.adm_intakes (
  id          bigserial primary key,
  wait_id     bigint references public.student_waitlist(id) on delete set null,
  data        jsonb not null default '{}'::jsonb,
  terms_ver   text not null default '',
  terms       jsonb not null default '[]'::jsonb,
  agree       jsonb not null default '{}'::jsonb,
  signer_name text not null default '' check (char_length(signer_name) <= 40),
  signer_rel  text not null default '' check (char_length(signer_rel) <= 20),
  signature   text not null default '' check (char_length(signature) <= 400000),
  signed_at   timestamptz,
  by_name     text not null default '',
  created_at  timestamptz not null default now(),
  constraint adm_intakes_shape check (jsonb_typeof(data) = 'object' and jsonb_typeof(terms) = 'array' and jsonb_typeof(agree) = 'object')
);
create index if not exists adm_intakes_wait_idx on public.adm_intakes (wait_id, created_at desc);

alter table public.adm_intakes enable row level security;
drop policy if exists teacher_all on public.adm_intakes;
create policy teacher_all on public.adm_intakes for all to authenticated using (true) with check (true);

revoke all on public.adm_intakes from public, anon, authenticated;
grant select, insert, update, delete on public.adm_intakes to authenticated;
grant usage, select on sequence public.adm_intakes_id_seq to authenticated;
grant all on public.adm_intakes to service_role;
grant usage, select on sequence public.adm_intakes_id_seq to service_role;

do $$ begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'private' and p.proname = 'audit_attach') then
    perform private.audit_attach('adm_intakes');
  end if;
end $$;
