-- 입학상담 — 대기 슈스 예비 명단에 상담 단계·기록 (2026-12-06 원장님 "입학상담 프로세스를 티쳐스 페이지에 탑재"
--   → 고른 것: 대기 슈스를 넓히기 · 단계 = 문의 접수 · 상담 예약·기록 · 입학테스트 · 결과 안내 후 등록/대기 ·
--     상담은 박언호 대표님·이은지 팀장님·남주혜 센터장님이 진행 · 슈톡으로 맡은 선생님께 · 선생님·조교 모두 씀)
--
-- · 새 표 없이 student_waitlist 줄에 칸을 더한다(예비 줄만 쓴다 — 재원 반 이동 대기는 쓰지 않음).
--   cs_stage = 진행 단계('' = 상담 기록 없음, 문의 → 상담 예정 → 상담 완료 → 입테 예정 → 입테 완료 → 결과 안내).
--   cs_via = 문의 경로, cs_by/cs_by_name = 상담 맡은 분, cs_at = 상담 일시, cs_note = 상담 내용,
--   test_by/test_by_name = 입학테스트 맡은 분, test_at = 테스트 일시, test_score = 점수(글자 — '85점'·'B' 등), test_result = 합격·보류·탈락,
--   test_note = 테스트 메모, result_note = 결과 안내 메모, cs_log = 단계 기록 [{at, by, what}](화면이 덧붙임, 최근 50개).
-- · 최종 결과(입학·입테탈락·회신없음 등)는 종전 status 그대로 — 등록으로 전환하면 '입학'.
-- · 권한·정책은 202610290001 그대로(authenticated 전체 허용). 새 칸도 표 권한을 따른다. 090 누가 기록(zz_audit)도 이미 붙어 있다.
-- · 두 번 돌려도 안전하다.
alter table public.student_waitlist
  add column if not exists cs_stage text not null default '',
  add column if not exists cs_via text not null default '',
  add column if not exists cs_by uuid,
  add column if not exists cs_by_name text not null default '',
  add column if not exists cs_at timestamptz,
  add column if not exists cs_note text not null default '',
  add column if not exists test_by uuid,
  add column if not exists test_by_name text not null default '',
  add column if not exists test_at timestamptz,
  add column if not exists test_score text not null default '',
  add column if not exists test_result text not null default '',
  add column if not exists test_note text not null default '',
  add column if not exists result_note text not null default '',
  add column if not exists cs_log jsonb not null default '[]'::jsonb;

alter table public.student_waitlist drop constraint if exists student_waitlist_cs_stage_check;
alter table public.student_waitlist add constraint student_waitlist_cs_stage_check
  check (cs_stage in ('', '문의', '상담 예정', '상담 완료', '입테 예정', '입테 완료', '결과 안내'));
alter table public.student_waitlist drop constraint if exists student_waitlist_cs_via_check;
alter table public.student_waitlist add constraint student_waitlist_cs_via_check
  check (cs_via in ('', '전화', '카카오톡', '카카오채널', '방문', '소개', '기타'));
alter table public.student_waitlist drop constraint if exists student_waitlist_test_result_check;
alter table public.student_waitlist add constraint student_waitlist_test_result_check
  check (test_result in ('', '합격', '보류', '탈락'));
alter table public.student_waitlist drop constraint if exists student_waitlist_cs_len_check;
alter table public.student_waitlist add constraint student_waitlist_cs_len_check
  check (char_length(cs_note) <= 2000 and char_length(test_note) <= 1000 and char_length(result_note) <= 1000
         and char_length(test_score) <= 30 and jsonb_typeof(cs_log) = 'array');

create index if not exists student_waitlist_cs_idx on public.student_waitlist (cs_stage) where cs_stage <> '';
