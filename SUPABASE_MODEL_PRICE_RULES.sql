-- RubyRide migration: price rules can target a specific vehicle model.
-- Safe to run more than once; does not update existing prices or contracts.
alter table public.price_rules
  add column if not exists vehicle_model text;

create or replace function public.v3_create_contract(
  p_customer_id uuid,
  p_vehicles jsonb,
  p_deposit_required numeric default 0,
  p_deposit_received numeric default 0,
  p_payment_method text default 'cash',
  p_notes text default null,
  p_rental_start_at timestamptz default null
) returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_owner_id uuid := auth.uid();
  v_start timestamptz := coalesce(p_rental_start_at, now());
  v_local_date date;
  v_prefix text;
  v_next_number bigint;
  v_contract_code text;
  v_contract_id uuid;
  v_item jsonb;
  v_vehicle_id uuid;
  v_vehicle_model text;
  v_vehicle_type text;
  v_vehicle_code text;
  v_vehicle_status text;
  v_planned_return timestamptz;
  v_billable_days integer;
  v_daily_rate numeric(14,2);
  v_price_rule_id uuid;
  v_rule_count integer;
  v_vehicle_count integer;
  v_unique_count integer;
  v_payment_id uuid;
begin
  if v_owner_id is null then raise exception 'Bạn cần đăng nhập để tạo hợp đồng.'; end if;
  if p_customer_id is null then raise exception 'Chưa chọn khách hàng.'; end if;
  if not exists (select 1 from public.customers where id = p_customer_id and owner_id = v_owner_id) then
    raise exception 'Khách hàng không tồn tại hoặc không thuộc tài khoản của bạn.';
  end if;
  if v_start > now() + interval '5 minutes' then raise exception 'Ngày bắt đầu thuê không được ở tương lai.'; end if;
  if jsonb_typeof(p_vehicles) is distinct from 'array' then raise exception 'Danh sách xe phải là một mảng JSON.'; end if;

  select count(*), count(distinct value->>'vehicle_id') into v_vehicle_count, v_unique_count
  from jsonb_array_elements(p_vehicles) as t(value);
  if v_vehicle_count = 0 then raise exception 'Hợp đồng phải có ít nhất một xe.'; end if;
  if v_vehicle_count <> v_unique_count then raise exception 'Danh sách có xe bị trùng.'; end if;
  if p_deposit_required is null or p_deposit_required < 0 then raise exception 'Tiền cọc yêu cầu không hợp lệ.'; end if;
  if p_deposit_received is null or p_deposit_received < 0 then raise exception 'Tiền cọc thực nhận không hợp lệ.'; end if;
  if p_payment_method not in ('cash','bank_transfer','card','other') then raise exception 'Phương thức thanh toán không hợp lệ.'; end if;

  v_local_date := (v_start at time zone 'Asia/Ho_Chi_Minh')::date;
  v_prefix := 'RR-' || to_char(v_local_date, 'YYYYMMDD') || '-';
  perform pg_advisory_xact_lock(hashtext(v_owner_id::text), hashtext(v_prefix));
  select coalesce(max(substring(contract_code from 13)::bigint), 0) + 1 into v_next_number
  from public.contracts
  where owner_id = v_owner_id and left(contract_code, 12) = v_prefix and substring(contract_code from 13) ~ '^[0-9]+$';
  v_contract_code := v_prefix || lpad(v_next_number::text, 4, '0');

  insert into public.contracts(owner_id, contract_code, customer_id, signed_at, status, deposit_required, notes)
  values (v_owner_id, v_contract_code, p_customer_id, v_start, 'active', p_deposit_required, p_notes)
  returning id into v_contract_id;

  for v_item in select value from jsonb_array_elements(p_vehicles) as t(value) order by value->>'vehicle_id' loop
    if jsonb_typeof(v_item) is distinct from 'object' or nullif(v_item->>'vehicle_id','') is null or nullif(v_item->>'planned_return_at','') is null then
      raise exception 'Thông tin xe thiếu vehicle_id hoặc planned_return_at.';
    end if;
    v_vehicle_id := (v_item->>'vehicle_id')::uuid;
    v_planned_return := (v_item->>'planned_return_at')::timestamptz;
    if v_planned_return <= v_start then raise exception 'Thời gian trả dự kiến phải sau ngày bắt đầu thuê.'; end if;

    select model, vehicle_type, status, vehicle_code into v_vehicle_model, v_vehicle_type, v_vehicle_status, v_vehicle_code
    from public.vehicles where id = v_vehicle_id and owner_id = v_owner_id for update;
    if not found then raise exception 'Xe không tồn tại hoặc không thuộc tài khoản của bạn.'; end if;
    if exists (select 1 from public.contract_vehicles cv where cv.vehicle_id = v_vehicle_id and cv.owner_id = v_owner_id and cv.status = 'active') then
      raise exception 'Xe % đang có hợp đồng thuê chưa trả. Hãy trả xe ở hợp đồng cũ trước khi cho thuê tiếp.', v_vehicle_code;
    end if;
    if v_vehicle_status <> 'available' then raise exception 'Xe % hiện không ở trạng thái “Đang rảnh” nên chưa thể cho thuê (đang bảo trì hoặc ngừng hoạt động).', v_vehicle_code; end if;

    v_billable_days := public.v3_calculate_billable_days(v_start, v_planned_return);
    if v_billable_days < 1 then raise exception 'Số ngày thuê không hợp lệ.'; end if;
    v_price_rule_id := null; v_daily_rate := null;

    if v_item ? 'daily_rate' and v_item->>'daily_rate' is not null then
      v_daily_rate := (v_item->>'daily_rate')::numeric;
      if v_daily_rate <= 0 then raise exception 'Giá thuê thủ công phải lớn hơn 0.'; end if;
    else
      if nullif(btrim(v_vehicle_model), '') is not null then
        select count(*), (array_agg(id))[1], (array_agg(daily_price))[1] into v_rule_count, v_price_rule_id, v_daily_rate
        from public.price_rules
        where owner_id = v_owner_id and is_active and btrim(vehicle_model) = btrim(v_vehicle_model)
          and min_billable_days <= v_billable_days and (max_billable_days is null or max_billable_days >= v_billable_days)
          and (effective_from is null or effective_from <= v_local_date) and (effective_until is null or effective_until >= v_local_date);
        if v_rule_count > 1 then raise exception 'Có nhiều bảng giá riêng cùng phù hợp với dòng xe % (xe %). Cần xử lý bảng giá trùng.', v_vehicle_model, v_vehicle_code; end if;
        if v_rule_count = 0 then v_price_rule_id := null; v_daily_rate := null; end if;
      end if;

      if v_price_rule_id is null and v_vehicle_type is not null then
        select count(*), (array_agg(id))[1], (array_agg(daily_price))[1] into v_rule_count, v_price_rule_id, v_daily_rate
        from public.price_rules
        where owner_id = v_owner_id and is_active and vehicle_model is null and vehicle_type = v_vehicle_type
          and min_billable_days <= v_billable_days and (max_billable_days is null or max_billable_days >= v_billable_days)
          and (effective_from is null or effective_from <= v_local_date) and (effective_until is null or effective_until >= v_local_date);
        if v_rule_count > 1 then raise exception 'Có nhiều bảng giá riêng cùng phù hợp với loại xe của xe %. Cần xử lý bảng giá trùng.', v_vehicle_code; end if;
        if v_rule_count = 0 then v_price_rule_id := null; v_daily_rate := null; end if;
      end if;

      if v_price_rule_id is null then
        select count(*), (array_agg(id))[1], (array_agg(daily_price))[1] into v_rule_count, v_price_rule_id, v_daily_rate
        from public.price_rules
        where owner_id = v_owner_id and is_active and vehicle_model is null and vehicle_type is null
          and min_billable_days <= v_billable_days and (max_billable_days is null or max_billable_days >= v_billable_days)
          and (effective_from is null or effective_from <= v_local_date) and (effective_until is null or effective_until >= v_local_date);
        if v_rule_count > 1 then raise exception 'Có nhiều bảng giá chung cùng phù hợp với xe %. Cần xử lý bảng giá trùng.', v_vehicle_code; end if;
        if v_rule_count = 0 then v_price_rule_id := null; v_daily_rate := null; end if;
      end if;
      if v_daily_rate is null then raise exception 'Xe % chưa có bảng giá phù hợp với số ngày thuê này. Hãy nhập giá thủ công hoặc thêm bảng giá.', v_vehicle_code; end if;
      if v_daily_rate <= 0 then raise exception 'Bảng giá của xe % phải lớn hơn 0.', v_vehicle_code; end if;
    end if;

    insert into public.contract_vehicles(owner_id, contract_id, vehicle_id, price_rule_id, rental_start_at, planned_return_at, daily_rate, billable_days, status, notes)
    values (v_owner_id, v_contract_id, v_vehicle_id, v_price_rule_id, v_start, v_planned_return, v_daily_rate, v_billable_days, 'active', nullif(v_item->>'notes',''));
    update public.vehicles set status = 'rented' where id = v_vehicle_id and owner_id = v_owner_id;
  end loop;

  if p_deposit_received > 0 then
    insert into public.payments(owner_id, contract_id, payment_type, direction, amount, payment_method, paid_at, notes)
    values (v_owner_id, v_contract_id, 'deposit', 'in', p_deposit_received, p_payment_method, v_start, 'Tiền cọc nhận khi tạo hợp đồng')
    returning id into v_payment_id;
  end if;

  return jsonb_build_object('success', true, 'contract_id', v_contract_id, 'contract_code', v_contract_code, 'vehicle_count', v_vehicle_count,
    'deposit_required', p_deposit_required, 'deposit_received', p_deposit_received, 'payment_id', v_payment_id);
end;
$$;

revoke all on function public.v3_create_contract(uuid,jsonb,numeric,numeric,text,text,timestamptz) from public, anon;
grant execute on function public.v3_create_contract(uuid,jsonb,numeric,numeric,text,text,timestamptz) to authenticated;

-- Copy current shared electric-bike rates into per-model rules without replacing custom rules.
with models(vehicle_model) as (
  values
    ('Evo Grand Lite 50cc'),
    ('Evo Max (70cc-đổi trụ)'),
    ('Evo Max Lite (50-đổi trụ)')
)
insert into public.price_rules (
  owner_id, name, vehicle_model, vehicle_type, min_billable_days, max_billable_days,
  daily_price, effective_from, effective_until, is_active, notes
)
select
  source.owner_id, source.name, models.vehicle_model, null, source.min_billable_days,
  source.max_billable_days, source.daily_price, source.effective_from,
  source.effective_until, source.is_active, source.notes
from public.price_rules source
cross join models
where source.vehicle_model is null
  and source.vehicle_type = 'Xe máy điện'
  and not exists (
    select 1
    from public.price_rules existing
    where existing.owner_id = source.owner_id
      and existing.vehicle_model = models.vehicle_model
      and existing.min_billable_days <= coalesce(source.max_billable_days, 2147483647)
      and source.min_billable_days <= coalesce(existing.max_billable_days, 2147483647)
      and coalesce(existing.effective_from, date '0001-01-01') <= coalesce(source.effective_until, date '9999-12-31')
      and coalesce(source.effective_from, date '0001-01-01') <= coalesce(existing.effective_until, date '9999-12-31')
  );
