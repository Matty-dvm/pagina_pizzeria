begin;

create table public.store_settings (
  id integer primary key default 1 check (id = 1),
  is_open boolean not null default false,
  closed_message text not null default 'El horno está pausado por el momento.',
  max_pizzas_per_slot integer not null default 4 check (max_pizzas_per_slot > 0),
  preorder_mode boolean not null default false,
  bank_alias text not null,
  whatsapp_phone text not null check (whatsapp_phone ~ '^549[0-9]{10}$')
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text not null default '',
  price integer not null check (price >= 0),
  category text not null check (category in ('pizzas', 'combos', 'bebidas', 'extras')),
  available boolean not null default true,
  allow_half_and_half boolean not null default false check (not allow_half_and_half or category = 'pizzas'),
  image_url text,
  oven_pizzas jsonb not null default '{}'::jsonb check (jsonb_typeof(oven_pizzas) = 'object')
);

create table public.delivery_zones (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  fee integer not null check (fee >= 0),
  active boolean not null default true
);

create table public.time_slots (
  id uuid primary key default gen_random_uuid(),
  date date not null,
  label text not null check (label ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  max_capacity integer not null default 4 check (max_capacity > 0),
  reserved_count integer not null default 0 check (reserved_count between 0 and max_capacity),
  active boolean not null default true,
  unique (date, label)
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number serial not null unique,
  customer_name text not null,
  customer_phone text not null check (customer_phone ~ '^549[0-9]{10}$'),
  delivery_type text not null check (delivery_type in ('retiro', 'envio')),
  delivery_zone_id uuid references public.delivery_zones,
  delivery_zone_name text,
  delivery_address text,
  shipping_fee integer not null default 0 check (shipping_fee >= 0),
  time_slot_id uuid not null references public.time_slots,
  payment_method text not null check (payment_method in ('transferencia', 'efectivo')),
  payment_status text not null default 'pending' check (payment_status in ('pending', 'paid')),
  order_status text not null default 'recibido' check (order_status in ('recibido', 'en_horno', 'en_camino', 'entregado')),
  total_amount integer not null check (total_amount >= 0),
  tracking_token text not null unique default replace(gen_random_uuid()::text, '-', ''),
  notes text,
  created_at timestamptz not null default now(),
  pizza_count integer not null check (pizza_count >= 0),
  cancelled_at timestamptz,
  request_id uuid not null unique,
  request_fingerprint bytea not null,
  check (
    (delivery_type = 'retiro' and delivery_zone_id is null and delivery_address is null and shipping_fee = 0) or
    (delivery_type = 'envio' and delivery_zone_id is not null and delivery_address is not null)
  )
);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders on delete cascade,
  product_id uuid references public.products on delete set null,
  product_name text not null,
  quantity integer not null check (quantity > 0),
  unit_price integer not null check (unit_price >= 0),
  oven_pizzas jsonb not null default '{}'::jsonb
);

create index orders_slot_idx on public.orders(time_slot_id);
create index order_items_order_idx on public.order_items(order_id);

create table public.admin_login_attempts (
  id integer primary key check (id = 1),
  started_at timestamptz not null,
  attempts integer not null
);

alter table public.store_settings enable row level security;
alter table public.products enable row level security;
alter table public.delivery_zones enable row level security;
alter table public.time_slots enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.admin_login_attempts enable row level security;

revoke all on public.store_settings, public.products, public.delivery_zones, public.time_slots,
  public.orders, public.order_items, public.admin_login_attempts from anon, authenticated;
grant all on public.store_settings, public.products, public.delivery_zones, public.time_slots,
  public.orders, public.order_items, public.admin_login_attempts to service_role;
grant usage, select on sequence public.orders_order_number_seq to service_role;

create function public.place_order(p jsonb)
returns jsonb language plpgsql set search_path = '' as $$
declare
  cfg public.store_settings;
  slot public.time_slots;
  zone public.delivery_zones;
  placed public.orders;
  product public.products;
  second public.products;
  line jsonb;
  lines jsonb := '[]';
  flavors jsonb;
  item_name text;
  item_price integer;
  qty integer;
  pizzas integer := 0;
  subtotal integer := 0;
  request uuid := (p->>'requestId')::uuid;
  fingerprint bytea := sha256(convert_to(p::text, 'UTF8'));
  local_time timestamp := statement_timestamp() at time zone 'America/Argentina/Buenos_Aires';
begin
  perform pg_advisory_xact_lock(hashtextextended(request::text, 0));
  select * into placed from public.orders where request_id = request;
  if found then
    if placed.request_fingerprint <> fingerprint then raise exception 'REQUEST_CHANGED'; end if;
    return jsonb_build_object('order_number', placed.order_number, 'tracking_token', placed.tracking_token, 'total_amount', placed.total_amount);
  end if;

  select * into cfg from public.store_settings where id = 1 for share;
  if not found or not cfg.is_open then raise exception 'STORE_CLOSED'; end if;
  if cfg.whatsapp_phone = '5491100000000' or trim(cfg.bank_alias) in ('', 'CAMBIAR.ALIAS') then
    raise exception 'STORE_UNCONFIGURED';
  end if;
  select * into slot from public.time_slots where id = (p->>'slotId')::uuid for update;
  if not found or not slot.active or slot.date + slot.label::time <= local_time
    or (not cfg.preorder_mode and slot.date <> local_time::date) then
    raise exception 'SLOT_UNAVAILABLE';
  end if;

  if p->>'deliveryType' = 'envio' then
    select * into zone from public.delivery_zones where id = (p->>'zoneId')::uuid for share;
    if not found or not zone.active then raise exception 'ZONE_UNAVAILABLE'; end if;
  end if;

  if coalesce(jsonb_array_length(p->'items'), 0) not between 1 and 30 then raise exception 'INVALID_ITEMS'; end if;

  -- Lock referenced products in a common order, including both halves.
  perform id from public.products where id in (
    select (value->>'productId')::uuid from jsonb_array_elements(p->'items')
    union select (value->>'secondId')::uuid from jsonb_array_elements(p->'items')
  ) order by id for share;

  for line in select value from jsonb_array_elements(p->'items') loop
    qty := (line->>'quantity')::integer;
    if qty is null or qty not between 1 and 20 then raise exception 'INVALID_ITEMS'; end if;
    select * into product from public.products where id = (line->>'productId')::uuid;
    if not found or not product.available then raise exception 'PRODUCT_UNAVAILABLE'; end if;
    flavors := case when product.category = 'pizzas' then jsonb_build_object(product.name, 1) else product.oven_pizzas end;
    item_name := product.name;
    item_price := product.price;

    if line->>'secondId' is not null then
      select * into second from public.products where id = (line->>'secondId')::uuid;
      if not found or not second.available or not second.allow_half_and_half
        or not product.allow_half_and_half or second.id = product.id then raise exception 'INVALID_HALVES'; end if;
      flavors := jsonb_build_object(product.name, 0.5, second.name, 0.5);
      item_name := 'Mitad ' || product.name || ' / Mitad ' || second.name;
      item_price := greatest(product.price, second.price);
    end if;

    pizzas := pizzas + qty * coalesce((select sum(value::numeric)::integer from jsonb_each_text(flavors)), 0);
    subtotal := subtotal + item_price * qty;
    lines := lines || jsonb_build_array(jsonb_build_object(
      'product_id', case when line->>'secondId' is null then product.id else null end,
      'product_name', item_name, 'quantity', qty, 'unit_price', item_price, 'oven_pizzas', flavors
    ));
  end loop;

  if pizzas > 0 and slot.reserved_count + pizzas > least(slot.max_capacity, cfg.max_pizzas_per_slot) then
    raise exception 'SLOT_FULL';
  end if;

  if (p->>'expectedTotal')::integer is distinct from subtotal + coalesce(zone.fee, 0) then
    raise exception 'PRICE_CHANGED';
  end if;

  insert into public.orders (
    customer_name, customer_phone, delivery_type, delivery_zone_id, delivery_zone_name,
    delivery_address, shipping_fee, time_slot_id, payment_method, total_amount, notes,
    pizza_count, request_id, request_fingerprint
  ) values (
    p->>'name', p->>'phone', p->>'deliveryType', zone.id, zone.name,
    case when zone.id is not null then p->>'address' end, coalesce(zone.fee, 0), slot.id,
    p->>'paymentMethod', subtotal + coalesce(zone.fee, 0), nullif(p->>'notes', ''), pizzas, request, fingerprint
  ) returning * into placed;

  insert into public.order_items (order_id, product_id, product_name, quantity, unit_price, oven_pizzas)
    select placed.id, product_id, product_name, quantity, unit_price, oven_pizzas
    from jsonb_to_recordset(lines) as x(product_id uuid, product_name text, quantity integer, unit_price integer, oven_pizzas jsonb);

  update public.time_slots set reserved_count = reserved_count + pizzas where id = slot.id;
  return jsonb_build_object('order_number', placed.order_number, 'tracking_token', placed.tracking_token, 'total_amount', placed.total_amount);
end;
$$;

create function public.change_order(p_id uuid, p_action text, p_expected text default null)
returns boolean language plpgsql set search_path = '' as $$
declare
  item public.orders;
  next_state text;
begin
  select * into item from public.orders where id = p_id for update;
  if not found or item.cancelled_at is not null then return false; end if;
  if p_action = 'pay' then
    update public.orders set payment_status = 'paid' where id = p_id and payment_status = 'pending';
    return true;
  end if;
  if item.order_status is distinct from p_expected then return false; end if;
  if p_action = 'cancel' and item.order_status = 'recibido' and item.payment_status = 'pending' then
    update public.orders set cancelled_at = now() where id = p_id;
    update public.time_slots set reserved_count = reserved_count - item.pizza_count where id = item.time_slot_id;
    return true;
  end if;
  if p_action <> 'advance' then return false; end if;
  next_state := case item.order_status when 'recibido' then 'en_horno'
    when 'en_horno' then 'en_camino' when 'en_camino' then 'entregado' end;
  if next_state is null then return false; end if;
  update public.orders set order_status = next_state where id = p_id;
  return true;
end;
$$;

create function public.allow_admin_login()
returns boolean language sql set search_path = '' as $$
  insert into public.admin_login_attempts as a (id, started_at, attempts) values (1, now(), 1)
  on conflict (id) do update set
    started_at = case when a.started_at <= now() - interval '5 minutes' then now() else a.started_at end,
    attempts = case when a.started_at <= now() - interval '5 minutes' then 1 else least(a.attempts + 1, 11) end
  returning attempts <= 10;
$$;

revoke execute on function public.place_order(jsonb), public.change_order(uuid,text,text), public.allow_admin_login() from public, anon, authenticated;
grant execute on function public.place_order(jsonb), public.change_order(uuid,text,text), public.allow_admin_login() to service_role;

alter publication supabase_realtime add table public.orders;

-- El tema privado tiene un UUID aleatorio. Solo difunde una invalidación, sin datos personales.
create function public.can_track_topic(p_topic text)
returns boolean language sql stable security definer set search_path = '' as $$
  select case when p_topic ~ '^pedido:[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    then exists(select 1 from public.orders where id = substring(p_topic from 8)::uuid)
    else false end;
$$;

revoke execute on function public.can_track_topic(text) from public;
grant execute on function public.can_track_topic(text) to anon, authenticated;
create policy "Read private order invalidations" on realtime.messages for select
  to anon, authenticated using (realtime.messages.extension = 'broadcast' and realtime.messages.topic = realtime.topic()
    and public.can_track_topic(realtime.topic()));

create function public.broadcast_order_update()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send('{}'::jsonb, 'actualizado', 'pedido:' || new.id::text, true);
  return new;
end;
$$;
revoke execute on function public.broadcast_order_update() from public, anon, authenticated;

create trigger order_status_notification after update on public.orders
  for each row when (old.order_status is distinct from new.order_status
    or old.payment_status is distinct from new.payment_status or old.cancelled_at is distinct from new.cancelled_at)
  execute function public.broadcast_order_update();

-- Los datos comerciales son ilustrativos. Se inicia con ventas pausadas.
insert into public.store_settings (bank_alias, whatsapp_phone)
values ('CAMBIAR.ALIAS', '5491100000000');

insert into public.products (name, description, price, category, allow_half_and_half, oven_pizzas) values
  ('Muzzarella', 'Salsa de tomate casera, muzzarella y aceitunas verdes.', 11900, 'pizzas', true, '{}'),
  ('Napolitana', 'Muzzarella, tomates frescos, ajo y orégano.', 13900, 'pizzas', true, '{}'),
  ('Fugazzeta', 'Muzzarella, cebolla fileteada y orégano.', 14900, 'pizzas', true, '{}'),
  ('Pepperoni', 'Muzzarella y pepperoni dorado al horno.', 15900, 'pizzas', true, '{}'),
  ('Jamón y morrón', 'Muzzarella, jamón cocido y morrones asados.', 15500, 'pizzas', true, '{}'),
  ('Cuatro quesos', 'Muzzarella, provolone, roquefort y parmesano.', 16900, 'pizzas', true, '{}'),
  ('Combo Clásico', 'Una Muzzarella grande y una gaseosa de 1,5 L.', 14900, 'combos', false, '{"Muzzarella":1}'),
  ('Combo Para compartir', 'Una Muzzarella, una Napolitana y una gaseosa de 1,5 L.', 27900, 'combos', false, '{"Muzzarella":1,"Napolitana":1}'),
  ('Cola 1,5 L', 'Gaseosa cola.', 3900, 'bebidas', false, '{}'),
  ('Lima limón 1,5 L', 'Gaseosa de lima limón.', 3900, 'bebidas', false, '{}');

insert into public.delivery_zones (name, fee) values ('Los Polvorines', 1700), ('San Miguel', 2200), ('Grand Bourg', 1900);
insert into public.time_slots (date, label)
  select (now() at time zone 'America/Argentina/Buenos_Aires')::date + 1, label
  from unnest(array['20:00','20:30','21:00','21:30']) as labels(label);

commit;
