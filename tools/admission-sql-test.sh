#!/usr/bin/env bash
# 입학 메뉴 마이그레이션(202612060002_admission.sql) 로컬 PostgreSQL 검사
#   PGHOST=/home/pgtest PGPORT=5499 PGUSER=postgres bash tools/admission-sql-test.sh
# 원격 수파베이스에는 절대 돌리지 말 것.
set -u
cd "$(dirname "$0")/.."
DB=admtest
psql -q -d postgres -c "drop database if exists $DB" -c "create database $DB" >/dev/null
P() { psql -q -X -v ON_ERROR_STOP=1 -d $DB "$@"; }
Q() { psql -q -X -tA -d $DB "$@" 2>&1; }
pass=0; fail=0
ok(){ if [ "$1" = "$2" ]; then pass=$((pass+1)); echo "  ✓ $3"; else fail=$((fail+1)); echo "  ✗ $3 — 기대 [$2] 실제 [$1]"; fi; }
P >/dev/null <<'SQL'
do $$ begin
  if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname='service_role') then create role service_role nologin bypassrls; end if;
end $$;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create function auth.role() returns text language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), current_user::text) $$;
grant usage on schema auth to anon, authenticated;
grant execute on all functions in schema auth to anon, authenticated;
grant usage on schema public to anon, authenticated, service_role;
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint);
create table storage.objects (id bigserial, bucket_id text, name text);
alter table storage.objects enable row level security;
create table public.students (id bigint generated always as identity primary key, name text not null default '', school text not null default '', grade text not null default '');
grant select on public.students to authenticated;
SQL
for f in 202610290001_waitlist 202610300001_waitlist_status 202612060001_waitlist_consult 202612060002_admission; do
  P -f supabase/migrations/$f.sql >/dev/null || { echo "마이그레이션 실패 $f"; exit 1; }
done
P -f supabase/migrations/202612060002_admission.sql >/dev/null && ok y y "다시 실행해도 오류 없음"
ok "$(Q -c "select public from storage.buckets where id='adm-files'")" "f" "비공개 버킷"

AUTH="set role authenticated; set request.jwt.claim.role = 'authenticated'; set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';"
echo "① 공개 키 차단"
r=$(Q -c "set role anon; select count(*) from public.adm_tests;"); case "$r" in *"permission denied"*) ok y y "anon 시험 읽기 거절";; *) ok "$r" denied "anon 시험 읽기 거절";; esac
r=$(Q -c "set role anon; select public.adm_submit(1, '{}');"); case "$r" in *"permission denied"*) ok y y "anon 채점 거절";; *) ok "$r" denied "anon 채점 거절";; esac

echo "② 채점"
Q -c "$AUTH insert into public.adm_tests (key, title, grade, items, areas) values ('t1','중1 입학 테스트','중1',
  '[{\"no\":1,\"area\":\"사고\",\"ans\":\"5\"},{\"no\":2,\"area\":\"사고\",\"ans\":\"1\"},{\"no\":3,\"area\":\"문법\",\"ans\":\"2\"},{\"no\":4,\"area\":\"문법\",\"ans\":\"4\"}]',
  '[{\"name\":\"사고\"},{\"name\":\"문법\"}]');" >/dev/null
wid=$(Q -c "$AUTH insert into public.student_waitlist (kind,name,year,grade,cs_stage) values ('예비','박보검',2027,'중1','상담 완료') returning id;" | head -1)
rid=$(Q -c "$AUTH insert into public.adm_results (wait_id,test_key,name,by_name) values ($wid,'t1','박보검','고희주') returning id;" | head -1)
r=$(Q -c "$AUTH select score||'|'||correct||'|'||total||'|'||wrong::text||'|'||status from public.adm_submit($rid, '{\"1\":\"5\",\"2\":\"3\",\"3\":\"2\"}');")
ok "$r" "50|2|4|{2,4}|제출" "점수·맞힌 수·틀린 번호(빈 답은 틀림)"
ok "$(Q -c "select areas::text from public.adm_results where id=$rid")" '[{"name": "사고", "total": 2, "correct": 1}, {"name": "문법", "total": 2, "correct": 1}]' "영역별"
ok "$(Q -c "select test_score||'|'||cs_stage||'|'||jsonb_array_length(cs_log) from public.student_waitlist where id=$wid")" "50점|입테 완료|1" "대기 슈스 줄에 점수·단계·기록"
Q -c "$AUTH update public.student_waitlist set cs_stage='결과 안내' where id=$wid" >/dev/null
Q -c "$AUTH select public.adm_submit($rid, '{\"1\":\"5\",\"2\":\"1\",\"3\":\"2\",\"4\":\"4\"}');" >/dev/null
ok "$(Q -c "select score||'|'||cs_stage||'|'||test_score from public.adm_results r join public.student_waitlist w on w.id=r.wait_id where r.id=$rid")" "100|결과 안내|100점" "다시 내면 다시 채점 · 뒤 단계는 그대로"
r=$(Q -c "$AUTH select public.adm_submit($rid, '[1]');"); case "$r" in *bad_answers*) ok y y "모양이 틀린 답 거절";; *) ok "$r" bad_answers "모양이 틀린 답 거절";; esac
r=$(Q -c "$AUTH select public.adm_submit(99999, '{}');"); case "$r" in *not_found*) ok y y "없는 응시 거절";; *) ok "$r" not_found "없는 응시 거절";; esac
Q -c "$AUTH delete from public.student_waitlist where id=$wid" >/dev/null
ok "$(Q -c "select coalesce(wait_id::text,'null') from public.adm_results where id=$rid")" "null" "대기 줄을 지워도 응시 기록은 남음"
echo "통과 $pass · 실패 $fail"; [ $fail -eq 0 ]
