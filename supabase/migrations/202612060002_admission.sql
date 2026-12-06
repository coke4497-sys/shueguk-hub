-- 입학 메뉴 — 입학테스트 시험지·응시·채점 (2026-12-06 원장님 "중1 입학테스트지를 4개 영역으로 만들었어요. 입학 메뉴를 따로 분리하고
--   그 메뉴에서 시험지 인쇄 성적표 인쇄 상담 진행, 등록, 시간표 배치까지 모두 완료하고 싶어요"
--   → 고른 것: 슈국 운영에 새 카드 · 태블릿으로 학생이 직접 입력 · 정답·해설 뺀 학생용을 만들어 둠 ·
--     성적표 = 영역별 점수·막대 + 틀린 문항과 유형 + 영역별 진단 한 줄 + 상담 선생님 코멘트)
--
--   → 같은 날 원장님 "슈핏의 시험지 조판 기능과 H WORK 연결 기능을 이용해 제작": 시험지는 Shuefit 독서 문항 은행(reading_items, kind '입학')
--     + 문제지(shufit_reading_papers)로 조판·인쇄하고, 응시는 H WORK 과제 하나(태블릿에서 학생이 풀고 서버가 채점)로 받는다.
--
-- · adm_tests   : 입학테스트 하나(key 'm1') — items = [{no, area, ask}](성적표 '틀린 문항'의 묻는 내용), areas = [{name, from, to, good, mid, low}](진단 문장),
--                 paper_id(Shuefit 문제지 — 시험지 인쇄), hw_teacher·hw_code(H WORK 과제 — 응시·정답). 문항 글·정답은 이 표에 두지 않는다.
-- · adm_results : 응시 한 번 — wait_id(대기 슈스 줄, 지우면 비움)·이름·학교·학년, sub_id(H WORK 제출), answers {번호:고른 번호}, status '응시 중'|'제출',
--                 score(100점 만점)·correct·total·areas [{name, correct, total}]·wrong [번호], comment(선생님 종합 의견),
--                 observe(풀이 관찰 메모)·marks(집중도·체감 난도 상/중/하, 응시 시간 충분/적당/모자람)·slot_note(배정 예정 시간)·solve(H WORK 풀이 시간 기록 {sec, away_n, away_sec, breaks}).
--                 성적표 = 2쪽(같은 날 원장님) — 1쪽 문항 분석표·정오표·풀이 관찰 진단, 2쪽 국어 진단 결과지.
--                 채점은 H WORK(hwork_submit)가 하고, 입학 메뉴가 제출을 찾아 영역별로 나눠 적는다(선생님 신분 — 학생에게는 '제출 완료'만).
-- · 권한 = 045 규칙(authenticated 전체 허용, 공개 키 차단). 090 누가 기록. 두 번 돌려도 안전하다.

create table if not exists public.adm_tests (
  key        text primary key,
  title      text not null default '',
  grade      text not null default '',
  items      jsonb not null default '[]'::jsonb,
  areas      jsonb not null default '[]'::jsonb,
  paper_id   bigint,
  hw_teacher text not null default '',
  hw_code    text not null default '',
  minutes    int not null default 30,
  active     boolean not null default true,
  ord        int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint adm_tests_shape check (jsonb_typeof(items) = 'array' and jsonb_typeof(areas) = 'array')
);

create table if not exists public.adm_results (
  id           bigserial primary key,
  wait_id      bigint references public.student_waitlist(id) on delete set null,
  test_key     text not null references public.adm_tests(key) on update cascade,
  sub_id       bigint,
  name         text not null default '',
  school       text not null default '',
  grade        text not null default '',
  answers      jsonb not null default '{}'::jsonb,
  status       text not null default '응시 중' check (status in ('응시 중', '제출')),
  score        int,
  correct      int,
  total        int,
  areas        jsonb not null default '[]'::jsonb,
  wrong        int[] not null default '{}',
  comment      text not null default '' check (char_length(comment) <= 2000),
  observe      text not null default '' check (char_length(observe) <= 2000),
  slot_note    text not null default '' check (char_length(slot_note) <= 200),
  marks        jsonb not null default '{}'::jsonb,
  solve        jsonb not null default '{}'::jsonb,
  by_name      text not null default '',
  started_at   timestamptz not null default now(),
  submitted_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint adm_results_answers check (jsonb_typeof(answers) = 'object')
);
create index if not exists adm_results_wait_idx on public.adm_results (wait_id, created_at desc);

alter table public.adm_tests enable row level security;
alter table public.adm_results enable row level security;
drop policy if exists teacher_all on public.adm_tests;
create policy teacher_all on public.adm_tests for all to authenticated using (true) with check (true);
drop policy if exists teacher_all on public.adm_results;
create policy teacher_all on public.adm_results for all to authenticated using (true) with check (true);

revoke all on public.adm_tests, public.adm_results from public, anon, authenticated;
grant select, insert, update, delete on public.adm_tests, public.adm_results to authenticated;
grant usage, select on sequence public.adm_results_id_seq to authenticated;
grant all on public.adm_tests, public.adm_results to service_role;
grant usage, select on sequence public.adm_results_id_seq to service_role;

do $$ begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'private' and p.proname = 'audit_attach') then
    perform private.audit_attach('adm_tests');
    perform private.audit_attach('adm_results');
  end if;
end $$;
