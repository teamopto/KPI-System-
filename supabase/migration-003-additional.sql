-- Update 003: add the Additional count (tasks a client added after the week
-- started; shown, not scored). Run once in Supabase > SQL Editor, after
-- migration-002-completion.sql. Safe to run twice.
set client_min_messages = warning;
alter table entry add column if not exists additional int not null default 0;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'entry_additional_check') then
    alter table entry add constraint entry_additional_check check (additional >= 0);
  end if;
end $$;
