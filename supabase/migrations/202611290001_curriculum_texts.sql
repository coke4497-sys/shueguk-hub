-- 전체 커리큘럼 — 교재 사용 구간 (2026-11-29 원장님 "교재 사용 주차를 명시화하고 싶어요" → '학년별 교재 띠' · '구간으로 따로 저장')
--   curriculum_texts : 학년 × 수업(가 / 나 / 가·나)마다 교재 이름 · 시작 주 · 끝 주(둘 다 수요일, 끝 포함) · 메모
--   같은 교재를 두 번에 나눠 쓰면 줄을 둘 만든다(예: 고1 가 '독서 01' 12/16~12/30, 문법 집중 뒤 2/17~5/5).
--   읽기 = 교사 계정 모두(authenticated — 공용 교사 계정 규칙과 같이), 쓰기 = curriculum_text_set 만, 활성 관리자(원장님)만.
--   202610250003(curriculum_editor) 뒤에 실행. 다시 실행해도 안전.

create table if not exists public.curriculum_texts (
  id bigserial primary key,
  year integer not null check (year between 2020 and 2100),
  grade text not null check (grade in ('중1','중2','중3','고1','고2','고3')),
  part text not null check (part in ('가','나','가·나')),
  title text not null check (length(btrim(title)) between 1 and 60),
  start_week date not null check (extract(isodow from start_week) = 3),
  end_week date not null check (extract(isodow from end_week) = 3),
  note text not null default '' check (length(note) <= 200),
  updated_at timestamptz not null default now(),
  updated_by_name text not null default '',
  check (end_week >= start_week)
);
create index if not exists curriculum_texts_year_grade on public.curriculum_texts (year, grade, start_week);

alter table public.curriculum_texts enable row level security;
revoke all on table public.curriculum_texts from anon, authenticated;
grant select on table public.curriculum_texts to authenticated;
drop policy if exists curriculum_texts_read on public.curriculum_texts;
create policy curriculum_texts_read on public.curriculum_texts for select to authenticated using (true);
revoke all on sequence public.curriculum_texts_id_seq from anon, authenticated;

-- p_id 가 null 이면 새 줄, 있으면 그 줄 고치기, p_del 참이면 그 줄 지우기(지운 줄을 돌려준다)
create or replace function public.curriculum_text_set(p_id bigint, p_year integer, p_grade text, p_part text,
  p_title text, p_start date, p_end date, p_note text, p_del boolean default false)
returns public.curriculum_texts
language plpgsql security definer set search_path = ''
as $$
declare
  v_name text := private.curriculum_editor();
  v_row public.curriculum_texts;
begin
  if v_name is null then
    raise exception 'not_admin';
  end if;
  if coalesce(p_del, false) then
    delete from public.curriculum_texts where id = p_id returning * into v_row;
    if v_row.id is null then raise exception 'not_found'; end if;
    return v_row;
  end if;
  if extract(isodow from p_start) <> 3 or extract(isodow from p_end) <> 3 then
    raise exception 'not_wednesday';
  end if;
  if p_end < p_start then
    raise exception 'bad_range';
  end if;
  if p_id is null then
    insert into public.curriculum_texts (year, grade, part, title, start_week, end_week, note, updated_at, updated_by_name)
    values (p_year, p_grade, p_part, btrim(coalesce(p_title, '')), p_start, p_end, btrim(coalesce(p_note, '')), now(), v_name)
    returning * into v_row;
  else
    update public.curriculum_texts set grade = p_grade, part = p_part, title = btrim(coalesce(p_title, '')),
      start_week = p_start, end_week = p_end, note = btrim(coalesce(p_note, '')), updated_at = now(), updated_by_name = v_name
    where id = p_id and year = p_year
    returning * into v_row;
    if v_row.id is null then raise exception 'not_found'; end if;
  end if;
  return v_row;
end;
$$;
revoke all on function public.curriculum_text_set(bigint, integer, text, text, text, date, date, text, boolean) from public, anon;
grant execute on function public.curriculum_text_set(bigint, integer, text, text, text, date, date, text, boolean) to authenticated;

-- 누가 바꿨는지 기록(리포트 090 audit_log — 있을 때만)
do $$
begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'private' and p.proname = 'audit_attach') then
    perform private.audit_attach('curriculum_texts');
  end if;
end $$;
