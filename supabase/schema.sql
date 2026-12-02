-- Optogrow Team KPIs: database schema
-- Run this once in Supabase: Dashboard > SQL Editor > New query > paste > Run.
-- Safe to re-run: tables are created only if missing, seed data only if empty.
--
-- Access model: the app has no sign-in. Anyone with the link can read, add and
-- edit. Nobody can delete through the app (people, clients and assignments are
-- deactivated or ended instead). Every change is written to the audit table.

set client_min_messages = warning;
create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- tables

create table if not exists settings (
  id          int primary key default 1 check (id = 1),
  rules       jsonb not null,
  updated_by  text,
  updated_at  timestamptz not null default now()
);

create table if not exists person (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  short_name  text not null,
  title       text not null default '',
  role        text not null default 'builder'
              check (role in ('builder', 'lead', 'csm', 'owner')),
  lead_id     uuid references person(id),
  hours_floor numeric(4,1) check (hours_floor between 0 and 80),  -- null = team default
  sort_order  int not null default 100,
  active      boolean not null default true,
  updated_by  text,
  updated_at  timestamptz not null default now()
);

create table if not exists client (
  id               uuid primary key default gen_random_uuid(),
  code             text not null unique,
  name             text not null default '',
  contracted_hours numeric(5,1) check (contracted_hours >= 0),
  tech_lead_id     uuid references person(id),
  sort_order       int not null default 100,
  active           boolean not null default true,
  updated_by       text,
  updated_at       timestamptz not null default now()
);

-- An assignment covers the weeks from start_week up to (not including) end_week.
-- Changing one ends the old row and starts a new one, so past weeks keep the
-- assignments they were scored under.
create table if not exists assignment (
  id             uuid primary key default gen_random_uuid(),
  person_id      uuid not null references person(id),
  client_id      uuid not null references client(id),
  hours_per_week numeric(4,1) check (hours_per_week between 0 and 80),
  start_week     date not null check (extract(isodow from start_week) = 1),
  end_week       date check (end_week is null or (extract(isodow from end_week) = 1 and end_week >= start_week)),
  updated_by     text,
  updated_at     timestamptz not null default now()
);

-- rules is a copy of settings.rules taken when the week is first used, so a
-- later change to the targets never restates an old week.
create table if not exists week (
  id          uuid primary key default gen_random_uuid(),
  start_date  date not null unique check (extract(isodow from start_date) = 1),
  rules       jsonb not null,
  locked_at   timestamptz,
  locked_by   text,
  updated_by  text,
  updated_at  timestamptz not null default now()
);

create table if not exists entry (
  id            uuid primary key default gen_random_uuid(),
  week_id       uuid not null references week(id),
  person_id     uuid not null references person(id),
  client_id     uuid not null references client(id),
  -- planned: tasks due this week (each recurring task once)
  -- completed: of those, approved by the lead by Friday end of shift
  -- reverted: times a lead sent a task back this week (shown, not scored)
  -- additional: tasks a client added after the week started (shown, not scored)
  planned       int not null default 0,
  completed     int not null default 0,
  reverted      int not null default 0,
  additional    int not null default 0 check (additional >= 0),
  updated_by    text,
  updated_at    timestamptz not null default now(),
  unique (week_id, person_id, client_id),
  constraint entry_counts_check check (planned >= 0 and completed >= 0 and reverted >= 0),
  constraint entry_completed_check check (completed <= planned)
);

create table if not exists timesheet (
  id          uuid primary key default gen_random_uuid(),
  week_id     uuid not null references week(id),
  person_id   uuid not null references person(id),
  hours       numeric(4,1) check (hours between 0 and 80),  -- null = not logged
  source      text not null default 'manual' check (source in ('manual', 'clickup')),
  updated_by  text,
  updated_at  timestamptz not null default now(),
  unique (week_id, person_id)
);

create table if not exists lead_check (
  id               uuid primary key default gen_random_uuid(),
  week_id          uuid not null references week(id),
  person_id        uuid not null references person(id),
  handed_in        int not null default 0 check (handed_in >= 0),
  checked_on_time  int not null default 0 check (checked_on_time >= 0),
  updated_by       text,
  updated_at       timestamptz not null default now(),
  unique (week_id, person_id),
  check (checked_on_time <= handed_in)
);

create table if not exists audit (
  id          bigint generated always as identity primary key,
  actor       text,
  table_name  text not null,
  row_id      text,
  week_id     uuid,
  person_id   uuid,
  before      jsonb,
  after       jsonb,
  created_at  timestamptz not null default now()
);
create index if not exists audit_created_at on audit (created_at desc);

-- ---------------------------------------------------------------- triggers

create or replace function touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- Locked weeks are read-only for everyone.
create or replace function guard_locked_week() returns trigger
language plpgsql as $$
begin
  if exists (select 1 from week where id = new.week_id and locked_at is not null) then
    raise exception 'This week is locked. Unlock it in the app before editing.'
      using errcode = 'P0001';
  end if;
  return new;
end $$;

create or replace function guard_week_rules() returns trigger
language plpgsql as $$
begin
  if old.locked_at is not null and new.locked_at is not null
     and new.rules is distinct from old.rules then
    raise exception 'This week is locked, so its targets cannot change.'
      using errcode = 'P0001';
  end if;
  return new;
end $$;

-- Writes one audit row per real change. No-op saves are skipped.
create or replace function log_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  a jsonb := to_jsonb(new);
  b jsonb := null;
  noise text[] := array['updated_at', 'updated_by'];
begin
  if tg_op = 'UPDATE' then
    b := to_jsonb(old);
    if (a - noise) = (b - noise) then
      return new;
    end if;
  end if;
  insert into audit (actor, table_name, row_id, week_id, person_id, before, after)
  values (
    a->>'updated_by',
    tg_table_name,
    a->>'id',
    coalesce((a->>'week_id')::uuid, case when tg_table_name = 'week' then (a->>'id')::uuid end),
    coalesce((a->>'person_id')::uuid, case when tg_table_name = 'person' then (a->>'id')::uuid end),
    case when b is null then null else b - noise end,
    a - noise
  );
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['settings','person','client','assignment','week','entry','timesheet','lead_check'] loop
    execute format('drop trigger if exists %I_touch on %I', t, t);
    execute format('create trigger %I_touch before update on %I for each row execute function touch_updated_at()', t, t);
    execute format('drop trigger if exists %I_audit on %I', t, t);
    execute format('create trigger %I_audit after insert or update on %I for each row execute function log_change()', t, t);
  end loop;
  foreach t in array array['entry','timesheet','lead_check'] loop
    execute format('drop trigger if exists %I_locked on %I', t, t);
    execute format('create trigger %I_locked before insert or update on %I for each row execute function guard_locked_week()', t, t);
  end loop;
end $$;

drop trigger if exists week_rules_locked on week;
create trigger week_rules_locked before update on week
  for each row execute function guard_week_rules();

-- ---------------------------------------------------------------- access
-- Row-level security on, with policies that allow read, insert and update for
-- the public (anon) key. There are no delete policies, so deletes are refused.

do $$
declare t text;
begin
  foreach t in array array['settings','person','client','assignment','week','entry','timesheet','lead_check'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists %I on %I', t || '_read', t);
    execute format('create policy %I on %I for select to anon, authenticated using (true)', t || '_read', t);
    execute format('drop policy if exists %I on %I', t || '_insert', t);
    execute format('create policy %I on %I for insert to anon, authenticated with check (true)', t || '_insert', t);
    execute format('drop policy if exists %I on %I', t || '_update', t);
    execute format('create policy %I on %I for update to anon, authenticated using (true) with check (true)', t || '_update', t);
    execute format('revoke delete, truncate on %I from anon, authenticated', t);
    execute format('grant select, insert, update on %I to anon, authenticated', t);
  end loop;
end $$;

-- The audit log can be read but never written or changed from the app.
alter table audit enable row level security;
drop policy if exists audit_read on audit;
create policy audit_read on audit for select to anon, authenticated using (true);
revoke insert, update, delete, truncate on audit from anon, authenticated;
grant select on audit to anon, authenticated;

-- ---------------------------------------------------------------- seed
-- Only runs on an empty database. Edit everything afterwards in Settings.
-- Hours per client are derived from the mockup's min/cap and need confirming.

insert into settings (id, rules, updated_by) values (1, '{
  "version": 1,
  "hoursFloor": 38,
  "hoursBarMax": 45,
  "qualityGreen": 0.85,
  "qualityRed": 0.70,
  "checksGreen": 1.0,
  "checksRed": 0.90,
  "minDivisor": 5,
  "capDivisor": 2
}'::jsonb, 'setup') on conflict (id) do nothing;

do $$
declare
  start date := date '2026-11-02';
begin
  if exists (select 1 from person) then
    return;
  end if;

  insert into person (name, short_name, title, role, sort_order, updated_by) values
    ('Kevin Rei Odi',          'Kevin',   'CSM / Tech',     'csm',     10, 'setup'),
    ('Jassel Guillen',         'Jassel',  'Builder',        'builder', 20, 'setup'),
    ('Franz Enriquez',         'Franz',   'Builder',        'builder', 30, 'setup'),
    ('Renzo Aguinaldo',        'Renzo',   'CSM / Tech',     'csm',     40, 'setup'),
    ('Peter Allen Soriano',    'Peter',   'Builder',        'builder', 50, 'setup'),
    ('Nathaniel Uy',           'Nathaniel','Builder',       'builder', 60, 'setup'),
    ('Diego Navarro',          'Diego',   'Tech lead',      'lead',    70, 'setup'),
    ('Frangel Florendo',       'Frangel', 'Tech lead',      'lead',    80, 'setup'),
    ('John Nicolas Oandasan',  'Nico',    'CSM · finance',  'csm',     90, 'setup'),
    ('Cody Lardizabal',        'Cody',    'Owner',          'owner',  100, 'setup');

  insert into client (code, name, contracted_hours, tech_lead_id, sort_order, updated_by)
  select c.code, c.code, c.hours, p.id, c.ord, 'setup'
  from (values
    ('7FA', 40, 'Diego',   10),
    ('GOA', 20, 'Diego',   20),
    ('PHM', 20, 'Diego',   30),
    ('LSS', 35, 'Diego',   40),
    ('EWM', 10, 'Frangel', 50),
    ('PWM', null, 'Frangel', 60),
    ('Internal', null, 'Frangel', 70)
  ) as c(code, hours, lead, ord)
  join person p on p.short_name = c.lead;

  insert into assignment (person_id, client_id, hours_per_week, start_week, updated_by)
  select p.id, c.id, a.hours, start, 'setup'
  from (values
    ('Kevin', 'LSS', 15), ('Kevin', 'EWM', 5),
    ('Jassel', 'LSS', 5), ('Jassel', 'GOA', 10), ('Jassel', 'PWM', null),
    ('Franz', 'PHM', 10), ('Franz', 'EWM', 5),
    ('Renzo', 'GOA', 10), ('Renzo', 'PHM', 10),
    ('Peter', 'LSS', 15),
    ('Nathaniel', '7FA', 20),
    ('Diego', '7FA', 20),
    ('Frangel', 'Internal', null)
  ) as a(who, code, hours)
  join person p on p.short_name = a.who
  join client c on c.code = a.code;
end $$;
