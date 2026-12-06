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
create table public.students (id bigint generated always as identity primary key, name text not null default '', school text not null default '', grade text not null default '');
grant select on public.students to authenticated;
SQL
for f in 202610290001_waitlist 202610300001_waitlist_status 202612060001_waitlist_consult 202612060002_admission 202612060003_adm_intake; do
  P -f supabase/migrations/$f.sql >/dev/null || { echo "마이그레이션 실패 $f"; exit 1; }
done
P -f supabase/migrations/202612060002_admission.sql >/dev/null && ok y y "다시 실행해도 오류 없음"
AUTH="set role authenticated; set request.jwt.claim.role = 'authenticated'; set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';"
echo "① 공개 키 차단"
r=$(Q -c "set role anon; select count(*) from public.adm_tests;"); case "$r" in *"permission denied"*) ok y y "anon 시험 읽기 거절";; *) ok "$r" denied "anon 시험 읽기 거절";; esac
r=$(Q -c "set role anon; select count(*) from public.adm_results;"); case "$r" in *"permission denied"*) ok y y "anon 응시 읽기 거절";; *) ok "$r" denied "anon 응시 읽기 거절";; esac
echo "② 교사 쓰기"
Q -c "$AUTH insert into public.adm_tests (key, title, grade, items, areas, paper_id, hw_teacher, hw_code) values ('t1','중1 입학 테스트','중1',
  '[{\"no\":1,\"area\":\"사고\",\"ask\":\"연상\"}]', '[{\"name\":\"사고\",\"from\":1,\"to\":1}]', 7, '이수경', '입학 테스트 · 중1');" >/dev/null
ok "$(Q -c "select paper_id||'|'||hw_code from public.adm_tests where key='t1'")" "7|입학 테스트 · 중1" "시험 — 슈핏 문제지·H WORK 과제"
wid=$(Q -c "$AUTH insert into public.student_waitlist (kind,name,year,grade,cs_stage) values ('예비','박보검',2027,'중1','상담 완료') returning id;" | head -1)
rid=$(Q -c "$AUTH insert into public.adm_results (wait_id,test_key,name,by_name) values ($wid,'t1','박보검','고희주') returning id;" | head -1)
Q -c "$AUTH update public.adm_results set status='제출', score=100, correct=1, total=1, sub_id=1370, answers='{\"1\":\"5\"}' where id=$rid" >/dev/null
ok "$(Q -c "select status||'|'||score||'|'||sub_id from public.adm_results where id=$rid")" "제출|100|1370" "응시 기록 고치기(H WORK 제출 잇기)"
r=$(Q -c "$AUTH update public.adm_results set status='끝' where id=$rid"); case "$r" in *check*) ok y y "상태 제약";; *) ok "$r" check "상태 제약";; esac
r=$(Q -c "$AUTH update public.adm_results set answers='[1]' where id=$rid"); case "$r" in *check*) ok y y "답 모양 제약";; *) ok "$r" check "답 모양 제약";; esac
Q -c "$AUTH delete from public.student_waitlist where id=$wid" >/dev/null
ok "$(Q -c "select coalesce(wait_id::text,'null') from public.adm_results where id=$rid")" "null" "대기 줄을 지워도 응시 기록은 남음"
echo "③ 입학 신청서(202612060003)"
P -f supabase/migrations/202612060003_adm_intake.sql >/dev/null && ok y y "신청서 — 다시 실행해도 오류 없음"
r=$(Q -c "set role anon; select count(*) from public.adm_intakes;"); case "$r" in *"permission denied"*) ok y y "anon 신청서 읽기 거절";; *) ok "$r" denied "anon 신청서 읽기 거절";; esac
wid=$(Q -c "$AUTH insert into public.student_waitlist (kind,name,year,grade) values ('예비','김신청',2027,'중1') returning id;" | head -1)
iid=$(Q -c "$AUTH insert into public.adm_intakes (wait_id,data,terms_ver,terms,agree,signer_name,signer_rel,signature,signed_at) values ($wid,'{\"student\":{\"name\":\"김신청\"}}','v1','[{\"key\":\"privacy\"}]','{\"privacy\":{\"ok\":true}}','김엄마','어머니','data:image/png;base64,AAAA',now()) returning id;" | head -1)
ok "$(Q -c "select signer_name||'|'||terms_ver from public.adm_intakes where id=$iid")" "김엄마|v1" "교사 신분으로 신청서 저장"
r=$(Q -c "$AUTH insert into public.adm_intakes (wait_id,terms) values ($wid,'{}');"); case "$r" in *check*) ok y y "문구 사본 모양 제약";; *) ok "$r" check "문구 사본 모양 제약";; esac
Q -c "$AUTH delete from public.student_waitlist where id=$wid" >/dev/null
ok "$(Q -c "select coalesce(wait_id::text,'null') from public.adm_intakes where id=$iid")" "null" "대기 줄을 지워도 신청서(동의 기록)는 남음"
echo "통과 $pass · 실패 $fail"; [ $fail -eq 0 ]
