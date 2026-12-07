-- Shuefit 과목 '입학'(이수경 국어학원 입학 테스트) — 2026-12-07 원장님 "슈핏에 과목명을 하나 설정해서 넣고 따로 관리"
-- 독서에 섞여 있던 입학 테스트 지문(kind '입학')과 그 문제지를 '입학'으로 옮기고, 영역(사고·독해·문학·문법)을 채운다.
-- 다시 돌려도 안전하다.
alter table public.reading_passages drop constraint if exists reading_passages_subject_check;
alter table public.reading_passages add constraint reading_passages_subject_check
  check (subject = any (array['독서','문학','화법','작문','입학']));
alter table public.shufit_reading_papers drop constraint if exists shufit_reading_papers_subject_check;
alter table public.shufit_reading_papers add constraint shufit_reading_papers_subject_check
  check (subject = any (array['독서','문학','화법','작문','입학']));

update public.reading_passages set subject = '입학',
  area = coalesce(nullif(area, ''), (regexp_match(srcname, '(사고|독해|문학|문법) 영역'))[1], '')
 where kind = '입학';

update public.shufit_reading_papers p set subject = '입학'
 where subject = '독서'
   and exists (select 1 from public.reading_items i join public.reading_passages g on g.id = i.passage_id
                where i.id = any (p.ids) and g.kind = '입학')
   and not exists (select 1 from public.reading_items i join public.reading_passages g on g.id = i.passage_id
                where i.id = any (p.ids) and g.kind <> '입학');
