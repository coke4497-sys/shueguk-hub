-- 입학 메뉴 — 입학테스트 시험지·응시·채점 (2026-12-06 원장님 "중1 입학테스트지를 4개 영역으로 만들었어요. 입학 메뉴를 따로 분리하고
--   그 메뉴에서 시험지 인쇄 성적표 인쇄 상담 진행, 등록, 시간표 배치까지 모두 완료하고 싶어요"
--   → 고른 것: 슈국 운영에 새 카드 · 태블릿으로 학생이 직접 입력 · 정답·해설 뺀 학생용을 만들어 둠 ·
--     성적표 = 영역별 점수·막대 + 틀린 문항과 유형 + 영역별 진단 한 줄 + 상담 선생님 코멘트)
--
-- · adm_tests   : 입학테스트 하나(key 'm1') — items = [{no, area, ans, ask}], areas = [{name, from, to, good, mid, low}](진단 문장),
--                 files = {student:{path,name}, teacher:{path,name}} (비공개 버킷 adm-files). 시험지 글은 저장소(공개)에 두지 않는다 —
--                 문항 정답·진단 문장은 관리 API 로 넣는다(supabase/README 아님, CLAUDE.md 입학 절).
-- · adm_results : 응시 한 번 — wait_id(대기 슈스 줄, 지우면 비움)·이름·학교·학년, answers {번호:고른 번호}, status '응시 중'|'제출',
--                 score(100점 만점)·correct·total·areas [{name, correct, total}]·wrong [번호], comment(상담 선생님 코멘트).
-- · adm_submit(p_id, p_answers) : 태블릿·선생님 화면이 답을 보내면 서버가 채점해 적는다(화면에 정답을 내려보내지 않으려고).
--   대기 슈스 줄이 있으면 test_score('76점')·cs_stage(입테 완료 — 앞 단계일 때만)·cs_log 도 함께.
-- · 권한 = 045 규칙(authenticated 전체 허용, 공개 키 차단). 090 누가 기록. 두 번 돌려도 안전하다.

insert into storage.buckets (id, name, public, file_size_limit)
values ('adm-files', 'adm-files', false, 52428800)
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit;

create table if not exists public.adm_tests (
  key        text primary key,
  title      text not null default '',
  grade      text not null default '',
  items      jsonb not null default '[]'::jsonb,
  areas      jsonb not null default '[]'::jsonb,
  files      jsonb not null default '{}'::jsonb,
  active     boolean not null default true,
  ord        int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint adm_tests_shape check (jsonb_typeof(items) = 'array' and jsonb_typeof(areas) = 'array' and jsonb_typeof(files) = 'object')
);

create table if not exists public.adm_results (
  id           bigserial primary key,
  wait_id      bigint references public.student_waitlist(id) on delete set null,
  test_key     text not null references public.adm_tests(key) on update cascade,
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

drop policy if exists adm_files_teacher on storage.objects;
create policy adm_files_teacher on storage.objects for all to authenticated
  using (bucket_id = 'adm-files') with check (bucket_id = 'adm-files');

create or replace function public.adm_submit(p_id bigint, p_answers jsonb)
returns public.adm_results
language plpgsql security definer set search_path = public
as $$
declare
  r public.adm_results;
  t public.adm_tests;
  it jsonb; ar jsonb;
  v_ok int := 0; v_tot int := 0; v_wrong int[] := '{}';
  v_areas jsonb := '[]'::jsonb; a_ok int; a_tot int; v_no int; v_pick text;
  v_score int; w public.student_waitlist;
begin
  if coalesce(auth.role(), '') not in ('authenticated', 'service_role') then raise exception 'not_allowed'; end if;
  select * into r from public.adm_results where id = p_id for update;
  if not found then raise exception 'not_found'; end if;
  if p_answers is null or jsonb_typeof(p_answers) <> 'object' then raise exception 'bad_answers'; end if;
  select * into t from public.adm_tests where key = r.test_key;
  for it in select * from jsonb_array_elements(t.items) loop
    v_tot := v_tot + 1;
    v_no := (it->>'no')::int;
    v_pick := coalesce(p_answers->>(v_no::text), '');
    if v_pick <> '' and v_pick = it->>'ans' then v_ok := v_ok + 1; else v_wrong := v_wrong || v_no; end if;
  end loop;
  for ar in select * from jsonb_array_elements(t.areas) loop
    select count(*), count(*) filter (where coalesce(p_answers->>(x->>'no'), '') = x->>'ans')
      into a_tot, a_ok
      from jsonb_array_elements(t.items) x where x->>'area' = ar->>'name';
    v_areas := v_areas || jsonb_build_object('name', ar->>'name', 'correct', a_ok, 'total', a_tot);
  end loop;
  v_score := case when v_tot > 0 then round(v_ok * 100.0 / v_tot) else 0 end;
  update public.adm_results set answers = p_answers, status = '제출', score = v_score, correct = v_ok, total = v_tot,
         areas = v_areas, wrong = v_wrong, submitted_at = coalesce(submitted_at, now()), updated_at = now()
   where id = p_id returning * into r;
  if r.wait_id is not null then
    select * into w from public.student_waitlist where id = r.wait_id for update;
    if found then
      update public.student_waitlist set
        test_score = v_score || '점',
        cs_stage = case when cs_stage in ('', '문의', '상담 예정', '상담 완료', '입테 예정') then '입테 완료' else cs_stage end,
        cs_log = (case when jsonb_array_length(cs_log) >= 50 then cs_log - 0 else cs_log end)
                 || jsonb_build_array(jsonb_build_object('at', to_char(now() at time zone 'Asia/Seoul', 'YYYY-MM-DD HH24:MI'),
                      'by', coalesce(nullif(r.by_name, ''), '입학테스트'), 'what', t.title || ' 제출 · ' || v_score || '점 (' || v_ok || '/' || v_tot || ')')),
        updated_at = now()
       where id = r.wait_id;
    end if;
  end if;
  return r;
end $$;
revoke all on function public.adm_submit(bigint, jsonb) from public, anon;
grant execute on function public.adm_submit(bigint, jsonb) to authenticated, service_role;

do $$ begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'private' and p.proname = 'audit_attach') then
    perform private.audit_attach('adm_tests');
    perform private.audit_attach('adm_results');
  end if;
end $$;
