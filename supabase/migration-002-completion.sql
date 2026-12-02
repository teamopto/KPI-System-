-- Update 002: score tasks by weekly completion instead of checks.
-- Run once in Supabase > SQL Editor on a database set up with the first
-- version of schema.sql. Safe to run twice: it does nothing the second time.
--
-- done       -> completed  (tasks approved by Friday end of shift)
-- sent_back  -> reverted   (times sent back; shown, not scored)
-- passed_2nd -> removed
-- new column planned       (tasks due this week; existing rows get planned = completed)

set client_min_messages = warning;

do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'entry' and column_name = 'done') then
    alter table entry disable trigger entry_locked;
    alter table entry disable trigger entry_audit;

    alter table entry drop constraint if exists entry_check;
    alter table entry drop constraint if exists entry_check1;
    alter table entry drop constraint if exists entry_check2;
    alter table entry rename column done to completed;
    alter table entry rename column sent_back to reverted;
    alter table entry drop column passed_second;
    alter table entry add column planned int not null default 0;
    update entry set planned = completed;
    alter table entry add constraint entry_counts_check check (planned >= 0 and completed >= 0 and reverted >= 0);
    alter table entry add constraint entry_completed_check check (completed <= planned);

    alter table entry enable trigger entry_locked;
    alter table entry enable trigger entry_audit;
  end if;
end $$;

-- Drop the old 2nd-check points from the current targets and bump the version.
update settings
set rules = (rules - 'secondCheckPoints') || jsonb_build_object('version', coalesce((rules->>'version')::int, 1) + 1),
    updated_by = 'update 002'
where rules ? 'secondCheckPoints';
