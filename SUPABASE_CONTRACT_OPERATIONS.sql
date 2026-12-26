-- RubyRide V3: thanh toán, gia hạn, trả xe và báo cáo.
-- Chạy toàn bộ file này MỘT LẦN trong Supabase SQL Editor (Dashboard > SQL Editor > New query > Run).
-- Tất cả hàm là SECURITY INVOKER: RLS hiện có vẫn được áp dụng, không cần service_role ở frontend.
-- File chạy lại nhiều lần vẫn an toàn (create or replace).

create or replace function public.v3_add_contract_payment(
  p_contract_id uuid,
  p_amount numeric,
  p_payment_method text default 'cash',
  p_notes text default null,
  p_payment_type text default 'rental'
) returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_owner uuid := auth.uid();
  v_payment_id uuid;
begin
  if v_owner is null then raise exception 'Bạn cần đăng nhập.'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Số tiền thanh toán phải lớn hơn 0.'; end if;
  if p_payment_method not in ('cash','bank_transfer','card','other') then raise exception 'Phương thức thanh toán không hợp lệ.'; end if;
  if p_payment_type not in ('rental','deposit','other') then raise exception 'Loại khoản thu không hợp lệ.'; end if;
  if not exists (select 1 from public.contracts c where c.id=p_contract_id and c.owner_id=v_owner) then
    raise exception 'Không tìm thấy hợp đồng hoặc bạn không có quyền truy cập.';
  end if;

  insert into public.payments(owner_id, contract_id, payment_type, direction, amount, payment_method, paid_at, notes)
  values (v_owner, p_contract_id, p_payment_type, 'in', p_amount, p_payment_method, now(), nullif(trim(p_notes),''))
  returning id into v_payment_id;

  return jsonb_build_object('success',true,'payment_id',v_payment_id,'amount',p_amount);
end;
$$;

create or replace function public.v3_extend_contract_vehicle(
  p_contract_vehicle_id uuid,
  p_new_return_at timestamptz,
  p_additional_days integer,
  p_additional_amount numeric
) returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_owner uuid := auth.uid();
  v_item public.contract_vehicles%rowtype;
  v_extension_id uuid;
begin
  if v_owner is null then raise exception 'Bạn cần đăng nhập.'; end if;
  if p_new_return_at is null or p_additional_days is null or p_additional_days < 0 then raise exception 'Thời gian hoặc số ngày gia hạn không hợp lệ.'; end if;
  if p_additional_amount is null or p_additional_amount < 0 then raise exception 'Tiền gia hạn không hợp lệ.'; end if;

  select cv.* into v_item
  from public.contract_vehicles cv
  join public.contracts c on c.id=cv.contract_id and c.owner_id=v_owner
  where cv.id=p_contract_vehicle_id and c.status='active'
  for update of cv;

  if not found then raise exception 'Không tìm thấy lượt thuê hoặc bạn không có quyền truy cập.'; end if;
  if v_item.status <> 'active' then raise exception 'Xe này đã được trả, không thể gia hạn.'; end if;
  if p_new_return_at <= v_item.planned_return_at then raise exception 'Thời hạn mới phải sau hạn trả hiện tại.'; end if;

  insert into public.extensions(owner_id, contract_vehicle_id, old_return_at, new_return_at, additional_days, additional_amount)
  values (v_owner, p_contract_vehicle_id, v_item.planned_return_at, p_new_return_at, p_additional_days, p_additional_amount)
  returning id into v_extension_id;

  update public.contract_vehicles set planned_return_at=p_new_return_at where id=p_contract_vehicle_id;
  return jsonb_build_object('success',true,'extension_id',v_extension_id,'new_return_at',p_new_return_at,'additional_amount',p_additional_amount);
end;
$$;

drop function if exists public.v3_return_contract_vehicle(uuid,numeric,text);
drop function if exists public.v3_return_contract_vehicle(uuid,numeric,text,numeric,text);

create or replace function public.v3_return_contract_vehicle(
  p_contract_vehicle_id uuid,
  p_refund_deposit numeric default 0,
  p_refund_method text default 'cash',
  p_refund_customer numeric default 0,
  p_refund_customer_method text default 'cash'
) returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_owner uuid := auth.uid();
  v_item public.contract_vehicles%rowtype;
  v_returned_at timestamptz := now();
  v_deposit_balance numeric := 0;
  v_net_paid numeric := 0;
  v_billable_days integer := 0;
  v_actual_line_total numeric(14,2) := 0;
  v_contract_total numeric(14,2) := 0;
  v_discount_amount numeric(14,2) := 0;
  v_existing_customer_refund numeric(14,2) := 0;
  v_deposit_out numeric(14,2) := 0;
  v_active_count integer := 0;
  v_contract_status text;
begin
  if v_owner is null then raise exception 'Bạn cần đăng nhập.'; end if;
  if p_refund_deposit is null or p_refund_deposit < 0 then raise exception 'Số tiền hoàn cọc không hợp lệ.'; end if;
  if p_refund_customer is null or p_refund_customer < 0 then raise exception 'Số tiền hoàn tiền cho khách không hợp lệ.'; end if;
  if p_refund_method not in ('cash','bank_transfer','card','other') then raise exception 'Phương thức hoàn cọc không hợp lệ.'; end if;
  if p_refund_customer_method not in ('cash','bank_transfer','card','other') then raise exception 'Phương thức hoàn tiền cho khách không hợp lệ.'; end if;

  select cv.* into v_item
  from public.contract_vehicles cv
  join public.contracts c on c.id=cv.contract_id and c.owner_id=v_owner
  where cv.id=p_contract_vehicle_id and c.status='active'
  for update of cv;

  if not found then raise exception 'Không tìm thấy lượt thuê hoặc bạn không có quyền truy cập.'; end if;
  if v_item.status <> 'active' then raise exception 'Xe này đã được xác nhận trả trước đó.'; end if;

  -- Khóa hợp đồng để hai lần trả xe đồng thời không làm sai trạng thái hợp đồng.
  perform 1 from public.contracts c where c.id=v_item.contract_id and c.owner_id=v_owner for update;

  select coalesce(sum(case when p.direction='in' then p.amount else -p.amount end),0)
    into v_deposit_balance
  from public.payments p
  where p.contract_id=v_item.contract_id and p.payment_type='deposit';
  if p_refund_deposit > v_deposit_balance then raise exception 'Số tiền hoàn cọc vượt quá tiền cọc đang giữ.'; end if;

  select coalesce(sum(
    case
      when p.direction='in' and p.payment_type <> 'deposit' then p.amount
      when p.direction='out' and p.payment_type='refund' then -p.amount
      else 0
    end),0)
    into v_net_paid
  from public.payments p
  where p.contract_id=v_item.contract_id;
  if p_refund_customer > greatest(v_net_paid,0) then raise exception 'Số tiền hoàn cho khách vượt quá số tiền đã thu thực tế.'; end if;

  v_billable_days := public.v3_calculate_billable_days(v_item.rental_start_at,v_returned_at);
  v_actual_line_total := round(coalesce(v_item.daily_rate,0) * greatest(v_billable_days,1),2);

  select coalesce(c.discount_amount,0) into v_discount_amount
  from public.contracts c
  where c.id=v_item.contract_id and c.owner_id=v_owner;
  select coalesce(sum(p.amount),0) into v_existing_customer_refund
  from public.payments p
  where p.contract_id=v_item.contract_id and p.payment_type='refund' and p.direction='out';
  select coalesce(sum(p.amount),0) into v_deposit_out
  from public.payments p
  where p.contract_id=v_item.contract_id and p.payment_type='deposit' and p.direction='out';

  select coalesce(sum(
    case
      when cv.id=v_item.id then v_actual_line_total
      when cv.status='returned' then coalesce(cv.line_total,0)
      else coalesce(cv.line_total,0)+coalesce((
        select sum(e.additional_amount) from public.extensions e
        where e.contract_vehicle_id=cv.id
      ),0)
    end
  ),0) into v_contract_total
  from public.contract_vehicles cv
  where cv.contract_id=v_item.contract_id and cv.status<> 'cancelled';
  v_contract_total := greatest(v_contract_total-v_discount_amount-v_existing_customer_refund-p_refund_customer,0);

  select coalesce(sum(
    case
      when p.direction='in' and p.payment_type <> 'deposit' then p.amount
      when p.direction='out' and p.payment_type='refund' then -p.amount
      else 0
    end),0)
    into v_net_paid
  from public.payments p
  where p.contract_id=v_item.contract_id;
  if v_contract_total>v_net_paid then
    raise exception 'Khách cần thanh toán trước khi trả xe. Còn thiếu %.', trim(to_char(v_contract_total-v_net_paid,'FM999999999999999990.00'));
  end if;

  update public.contract_vehicles
  set actual_return_at=v_returned_at,
      billable_days=v_billable_days,
      line_total=v_actual_line_total,
      status='returned'
  where id=p_contract_vehicle_id;

  update public.vehicles
  set status='available'
  where id=v_item.vehicle_id and owner_id=v_owner;

  if p_refund_deposit > 0 then
    insert into public.payments(owner_id,contract_id,contract_vehicle_id,payment_type,direction,amount,payment_method,paid_at,notes)
    values (v_owner,v_item.contract_id,p_contract_vehicle_id,'deposit','out',p_refund_deposit,p_refund_method,v_returned_at,'Hoàn cọc khi trả xe');
  end if;

  if p_refund_customer > 0 then
    insert into public.payments(owner_id,contract_id,contract_vehicle_id,payment_type,direction,amount,payment_method,paid_at,notes)
    values (v_owner,v_item.contract_id,p_contract_vehicle_id,'refund','out',p_refund_customer,p_refund_customer_method,v_returned_at,'Hoàn tiền cho khách khi trả xe');
  end if;

  select count(*) into v_active_count from public.contract_vehicles
  where contract_id=v_item.contract_id and status='active';
  if v_active_count=0 then
    update public.contracts set status='completed' where id=v_item.contract_id and owner_id=v_owner;
    v_contract_status := 'completed';
  else
    v_contract_status := 'active';
  end if;

  return jsonb_build_object('success',true,'returned_at',v_returned_at,'refund_deposit',p_refund_deposit,'refund_customer',p_refund_customer,'remaining_active_vehicles',v_active_count,'contract_status',v_contract_status);
end;
$$;

-- Báo cáo: giá trị hợp đồng (phát sinh) tách riêng khỏi tiền thực thu.
-- Giá trị 1 xe = line_total (+ tiền gia hạn nếu xe chưa trả; xe đã trả thì số ngày thực tế đã gồm phần gia hạn).
create or replace function public.v3_report_summary(p_from date, p_to date)
returns jsonb
language plpgsql
stable
security invoker
set search_path = public, pg_temp
as $$
declare
  v_owner uuid := auth.uid();
  v_tz constant text := 'Asia/Ho_Chi_Minh';
  v_from timestamptz;
  v_to timestamptz;
  v_result jsonb;
begin
  if v_owner is null then raise exception 'Bạn cần đăng nhập.'; end if;
  if p_from is null or p_to is null or p_to < p_from then raise exception 'Khoảng thời gian không hợp lệ.'; end if;
  v_from := p_from::timestamp at time zone v_tz;
  v_to := (p_to + 1)::timestamp at time zone v_tz;

  with cv_val as (
    select cv.id, cv.contract_id, cv.vehicle_id, cv.rental_start_at, cv.billable_days,
           cv.line_total + case when cv.status = 'returned' then 0
                                else coalesce((select sum(e.additional_amount) from public.extensions e where e.contract_vehicle_id = cv.id), 0) end as value
    from public.contract_vehicles cv
    join public.contracts c on c.id = cv.contract_id
    where c.owner_id = v_owner and c.status <> 'cancelled' and cv.status <> 'cancelled'
  ),
  contract_val as (
    select c.id, c.status, c.signed_at,
           greatest(coalesce((select sum(v.value) from cv_val v where v.contract_id = c.id), 0)
             - coalesce((select sum(p.amount) from public.payments p where p.contract_id=c.id and p.payment_type='refund' and p.direction='out'),0),0) as value,
           coalesce((select sum(case
             when p.direction='in' and p.payment_type<> 'deposit' then p.amount
             when p.direction='out' and p.payment_type='refund' then -p.amount
             else 0 end) from public.payments p where p.contract_id=c.id),0) as net_paid,
           coalesce((select sum(case when p.direction = 'in' then p.amount else -p.amount end) from public.payments p where p.contract_id = c.id and p.payment_type = 'deposit'), 0) as deposit_net
    from public.contracts c
    where c.owner_id = v_owner and c.status <> 'cancelled'
  ),
  pay as (
    select * from public.payments p where p.owner_id = v_owner and p.paid_at >= v_from and p.paid_at < v_to
  ),
  exp as (
    select * from public.expenses e where e.owner_id = v_owner and e.expense_date between p_from and p_to
  )
  select jsonb_build_object(
    'range', jsonb_build_object('from', p_from, 'to', p_to),
    'rental_in',     coalesce((select sum(amount) from pay where direction = 'in'  and payment_type in ('rental','other')), 0),
    'deposit_in',    coalesce((select sum(amount) from pay where direction = 'in'  and payment_type = 'deposit'), 0),
    'deposit_out',   coalesce((select sum(amount) from pay where direction = 'out' and payment_type = 'deposit'), 0),
    'other_out',     coalesce((select sum(amount) from pay where direction = 'out' and payment_type <> 'deposit'), 0),
    'expense_total', coalesce((select sum(amount) from exp), 0),
    'contracts_signed', (select count(*) from contract_val where signed_at >= v_from and signed_at < v_to),
    'contract_value_signed', coalesce((select sum(value) from contract_val where signed_at >= v_from and signed_at < v_to), 0),
    'receivable_total', coalesce((select sum(greatest(value - net_paid, 0)) from contract_val), 0),
    'deposit_held', coalesce((select sum(deposit_net) from contract_val where status = 'active'), 0),
    'by_vehicle', coalesce((
      select jsonb_agg(t order by t.value desc) from (
        select v.vehicle_code, v.model, v.license_plate, count(*) as rentals, sum(cv.billable_days) as days, sum(cv.value) as value
        from cv_val cv join public.vehicles v on v.id = cv.vehicle_id
        where cv.rental_start_at >= v_from and cv.rental_start_at < v_to
        group by v.id, v.vehicle_code, v.model, v.license_plate
        order by sum(cv.value) desc limit 10
      ) t), '[]'::jsonb),
    'expenses_by_category', coalesce((
      select jsonb_agg(t order by t.total desc) from (
        select coalesce(nullif(trim(category), ''), 'Khác') as category, sum(amount) as total from exp group by 1
      ) t), '[]'::jsonb),
    'monthly', coalesce((
      select jsonb_agg(jsonb_build_object('month', to_char(m, 'YYYY-MM'), 'income', coalesce(i.v, 0), 'expense', coalesce(x.v, 0)) order by m)
      from generate_series(date_trunc('month', p_to::timestamp) - interval '5 months', date_trunc('month', p_to::timestamp), interval '1 month') m
      left join lateral (select sum(p.amount) v from public.payments p where p.owner_id = v_owner and p.direction = 'in' and p.payment_type in ('rental','other') and date_trunc('month', p.paid_at at time zone v_tz) = m) i on true
      left join lateral (select sum(e.amount) v from public.expenses e where e.owner_id = v_owner and date_trunc('month', e.expense_date::timestamp) = m) x on true
    ), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;

revoke all on function public.v3_add_contract_payment(uuid,numeric,text,text,text) from public, anon;
revoke all on function public.v3_extend_contract_vehicle(uuid,timestamptz,integer,numeric) from public, anon;
revoke all on function public.v3_return_contract_vehicle(uuid,numeric,text,numeric,text) from public, anon;
revoke all on function public.v3_report_summary(date,date) from public, anon;
grant execute on function public.v3_add_contract_payment(uuid,numeric,text,text,text) to authenticated;
grant execute on function public.v3_extend_contract_vehicle(uuid,timestamptz,integer,numeric) to authenticated;
grant execute on function public.v3_return_contract_vehicle(uuid,numeric,text,numeric,text) to authenticated;
grant execute on function public.v3_report_summary(date,date) to authenticated;


-- =====================================================================
-- PHẦN 2 (V3.5): tạo hợp đồng có thể chọn NGÀY BẮT ĐẦU THUÊ (nhập khách đang thuê từ trước)
-- =====================================================================
alter table public.price_rules
  add column if not exists vehicle_model text;

-- Xóa bản cũ (6 tham số) để không bị trùng tên hàm khi gọi từ ứng dụng.
drop function if exists public.v3_create_contract(uuid, jsonb, numeric, numeric, text, text);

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

  -- Mã hợp đồng theo NGÀY BẮT ĐẦU (giờ Việt Nam)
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
      -- Ưu tiên bảng giá riêng theo dòng xe, sau đó loại xe, cuối cùng là bảng giá chung.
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

-- =====================================================================
-- PHẦN 3: sửa số tiền bị lẻ "…001" do lỗi ô nhập cũ (150001 -> 150000).
-- Chỉ đụng tới dòng có số tiền chia 1000 dư đúng 1.
-- =====================================================================
update public.price_rules set daily_price = daily_price - 1 where daily_price::numeric % 1000 = 1;
update public.contract_vehicles set daily_rate = daily_rate - 1 where daily_rate::numeric % 1000 = 1;

-- =====================================================================
-- PHẦN 4 (V3.6): ĐỔI XE trong hợp đồng + SỬA thông tin thuê (ngày, hạn trả, giá/ngày)
-- =====================================================================
create or replace function public.v3_swap_contract_vehicle(
  p_contract_vehicle_id uuid,
  p_new_vehicle_id uuid,
  p_old_vehicle_status text default 'available',
  p_reason text default null
) returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_owner uuid := auth.uid();
  v_item public.contract_vehicles%rowtype;
  v_old_code text;
  v_new_code text;
  v_new_status text;
begin
  if v_owner is null then raise exception 'Bạn cần đăng nhập.'; end if;
  if p_old_vehicle_status not in ('available','maintenance') then raise exception 'Trạng thái xe cũ không hợp lệ.'; end if;

  select cv.* into v_item
  from public.contract_vehicles cv
  join public.contracts c on c.id = cv.contract_id and c.owner_id = v_owner
  where cv.id = p_contract_vehicle_id and c.status = 'active'
  for update of cv;
  if not found then raise exception 'Không tìm thấy lượt thuê hoặc bạn không có quyền truy cập.'; end if;
  if v_item.status <> 'active' then raise exception 'Xe này đã được trả, không thể đổi xe.'; end if;
  if v_item.vehicle_id = p_new_vehicle_id then raise exception 'Xe mới phải khác xe đang thuê.'; end if;

  -- Khóa hai xe theo thứ tự id để tránh khóa chéo khi hai thao tác chạy cùng lúc
  perform 1 from public.vehicles where owner_id = v_owner and id in (v_item.vehicle_id, p_new_vehicle_id) order by id for update;

  select vehicle_code, status into v_new_code, v_new_status from public.vehicles where id = p_new_vehicle_id and owner_id = v_owner;
  if not found then raise exception 'Xe mới không tồn tại hoặc không thuộc tài khoản của bạn.'; end if;
  if v_new_status <> 'available' then raise exception 'Xe mới hiện không sẵn sàng cho thuê.'; end if;
  select vehicle_code into v_old_code from public.vehicles where id = v_item.vehicle_id and owner_id = v_owner;

  update public.contract_vehicles
  set vehicle_id = p_new_vehicle_id,
      notes = concat_ws(E'\n', notes, format('Đổi xe %s → %s lúc %s%s', v_old_code, v_new_code,
                to_char(now() at time zone 'Asia/Ho_Chi_Minh', 'DD/MM/YYYY HH24:MI'),
                case when nullif(trim(p_reason), '') is null then '' else '. Lý do: ' || trim(p_reason) end))
  where id = p_contract_vehicle_id;

  update public.vehicles set status = p_old_vehicle_status where id = v_item.vehicle_id and owner_id = v_owner;
  update public.vehicles set status = 'rented' where id = p_new_vehicle_id and owner_id = v_owner;

  return jsonb_build_object('success', true, 'old_vehicle', v_old_code, 'new_vehicle', v_new_code);
end;
$$;

create or replace function public.v3_update_contract_vehicle_terms(
  p_contract_vehicle_id uuid,
  p_rental_start_at timestamptz,
  p_planned_return_at timestamptz,
  p_daily_rate numeric
) returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_owner uuid := auth.uid();
  v_item public.contract_vehicles%rowtype;
  v_planned timestamptz;
  v_end timestamptz;
  v_days integer;
begin
  if v_owner is null then raise exception 'Bạn cần đăng nhập.'; end if;
  select cv.* into v_item
  from public.contract_vehicles cv
  join public.contracts c on c.id = cv.contract_id and c.owner_id = v_owner
  where cv.id = p_contract_vehicle_id
  for update of cv;
  if not found then raise exception 'Không tìm thấy lượt thuê hoặc bạn không có quyền truy cập.'; end if;
  if v_item.status = 'cancelled' then raise exception 'Lượt thuê đã hủy, không thể sửa.'; end if;
  if p_rental_start_at is null then raise exception 'Thiếu ngày bắt đầu thuê.'; end if;
  if p_rental_start_at > now() + interval '5 minutes' then raise exception 'Ngày bắt đầu thuê không được ở tương lai.'; end if;
  if p_daily_rate is null or p_daily_rate <= 0 then raise exception 'Giá thuê mỗi ngày phải lớn hơn 0.'; end if;

  if v_item.status = 'returned' then
    v_end := v_item.actual_return_at;
    if v_end < p_rental_start_at then raise exception 'Ngày bắt đầu thuê không được sau ngày trả thực tế.'; end if;
    v_planned := greatest(v_item.planned_return_at, v_item.actual_return_at);
  else
    v_planned := p_planned_return_at;
    v_end := p_planned_return_at;
  end if;
  if v_planned is null or v_planned <= p_rental_start_at then raise exception 'Hạn trả phải sau ngày bắt đầu thuê.'; end if;

  v_days := public.v3_calculate_billable_days(p_rental_start_at, v_end);
  if v_days < 1 then raise exception 'Số ngày thuê không hợp lệ.'; end if;

  update public.contract_vehicles
  set rental_start_at = p_rental_start_at, planned_return_at = v_planned, daily_rate = p_daily_rate, billable_days = v_days
  where id = p_contract_vehicle_id;

  update public.contracts
  set signed_at = (select min(rental_start_at) from public.contract_vehicles where contract_id = v_item.contract_id and status <> 'cancelled')
  where id = v_item.contract_id and owner_id = v_owner;

  return jsonb_build_object('success', true, 'billable_days', v_days);
end;
$$;

revoke all on function public.v3_swap_contract_vehicle(uuid,uuid,text,text) from public, anon;
revoke all on function public.v3_update_contract_vehicle_terms(uuid,timestamptz,timestamptz,numeric) from public, anon;
grant execute on function public.v3_swap_contract_vehicle(uuid,uuid,text,text) to authenticated;
grant execute on function public.v3_update_contract_vehicle_terms(uuid,timestamptz,timestamptz,numeric) to authenticated;


-- =====================================================================
-- PHẦN 5 (V3.7): CHỐT CHẶN TRẠNG THÁI XE + sửa dữ liệu bị lệch
-- =====================================================================
-- 1) Sửa dữ liệu lệch: xe có hợp đồng chưa trả phải là "Đang thuê"; xe "Đang thuê" mà không có hợp đồng thì về "Đang rảnh".
update public.vehicles v set status = 'rented'
where v.status <> 'rented'
  and exists (select 1 from public.contract_vehicles cv where cv.vehicle_id = v.id and cv.owner_id = v.owner_id and cv.status = 'active');
update public.vehicles v set status = 'available'
where v.status = 'rented'
  and not exists (select 1 from public.contract_vehicles cv where cv.vehicle_id = v.id and cv.owner_id = v.owner_id and cv.status = 'active');

-- 2) Không cho đổi trạng thái xe lệch với hợp đồng (nguyên nhân lỗi "idx_v3_one_active_rental_per_vehicle")
create or replace function public.v3_vehicle_status_guard() returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare v_active boolean;
begin
  if tg_op = 'UPDATE' and new.status is not distinct from old.status then return new; end if;
  select exists (select 1 from public.contract_vehicles cv where cv.vehicle_id = new.id and cv.owner_id = new.owner_id and cv.status = 'active') into v_active;
  if new.status = 'rented' and not v_active then
    raise exception 'Không thể đặt xe sang “Đang thuê” khi chưa có hợp đồng. Hãy tạo hợp đồng cho xe này.';
  end if;
  if tg_op = 'UPDATE' and old.status = 'rented' and new.status <> 'rented' and v_active then
    raise exception 'Xe đang có hợp đồng thuê chưa trả nên chưa đổi trạng thái được. Hãy trả xe hoặc đổi xe trong chi tiết hợp đồng trước.';
  end if;
  return new;
end;
$$;
drop trigger if exists trg_v3_vehicle_status_guard on public.vehicles;
create trigger trg_v3_vehicle_status_guard before insert or update of status on public.vehicles
for each row execute function public.v3_vehicle_status_guard();
