-- 입학 메뉴 2단계 '1차 상담 · 입학테스트 일정 예약'(2026-12-06 원장님)
-- cs_mode = 1차 상담 방식('' / 대면 / 전화), test_loc = 입학테스트 장소(센터 이름)
-- 다시 돌려도 안전하다.
alter table public.student_waitlist add column if not exists cs_mode text not null default '';
alter table public.student_waitlist add column if not exists test_loc text not null default '';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'student_waitlist_cs_mode_check') then
    alter table public.student_waitlist add constraint student_waitlist_cs_mode_check check (cs_mode in ('', '대면', '전화'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'student_waitlist_test_loc_check') then
    alter table public.student_waitlist add constraint student_waitlist_test_loc_check check (char_length(test_loc) <= 30);
  end if;
end $$;
