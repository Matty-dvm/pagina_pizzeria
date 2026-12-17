begin;

create table if not exists public.weekly_hours (
  weekday smallint primary key check (weekday between 0 and 6),
  times time[] not null check (cardinality(times) between 1 and 12)
);

alter table public.weekly_hours enable row level security;
revoke all on public.weekly_hours from anon, authenticated;
grant select, insert, update, delete on public.weekly_hours to service_role;

alter table public.time_slots add column if not exists weekly_managed boolean not null default false;

create or replace function public.sync_weekly_slots(p_days jsonb default null)
returns void language plpgsql set search_path = '' as $$
declare
  today date := (statement_timestamp() at time zone 'America/Argentina/Buenos_Aires')::date;
  capacity integer;
begin
  perform pg_advisory_xact_lock(193420671, 41907);
  if p_days is not null then
    delete from public.weekly_hours;
    insert into public.weekly_hours (weekday, times)
      select key::smallint, array(select time_value::time from jsonb_array_elements_text(value) as x(time_value))
      from jsonb_each(p_days)
      where jsonb_array_length(value) > 0;
  end if;

  select max_pizzas_per_slot into strict capacity from public.store_settings where id = 1;

  update public.time_slots as slot set active = false
  where slot.weekly_managed and slot.active and slot.date between today and today + 20
    and not exists (
      select 1 from public.weekly_hours as h
      where h.weekday = extract(dow from slot.date)
        and slot.label::time = any(h.times)
    );

  insert into public.time_slots (date, label, max_capacity, active, weekly_managed)
    select today + n, to_char(today + t, 'HH24:MI'), capacity, true, true
    from generate_series(0, 20) as days(n)
    join public.weekly_hours as h on h.weekday = extract(dow from today + n)
    cross join lateral unnest(h.times) as hours(t)
  on conflict (date, label) do update
    set active = true, max_capacity = greatest(excluded.max_capacity, time_slots.reserved_count)
    where time_slots.weekly_managed and (
      not time_slots.active or time_slots.max_capacity <> greatest(excluded.max_capacity, time_slots.reserved_count)
    );
end;
$$;

revoke execute on function public.sync_weekly_slots(jsonb) from public, anon, authenticated;
grant execute on function public.sync_weekly_slots(jsonb) to service_role;
commit;
