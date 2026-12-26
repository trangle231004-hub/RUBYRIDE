-- RubyRide migration: contract discounts and rental prepayments.
-- Run after SUPABASE_CONTRACT_OPERATIONS.sql and SUPABASE_MODEL_PRICE_RULES.sql.
-- Safe to run more than once; existing deposits and payments are preserved.

alter table public.contracts
  add column if not exists discount_amount numeric(14,2) not null default 0;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'contracts_discount_amount_nonnegative'
      and conrelid = 'public.contracts'::regclass
  ) then
    alter table public.contracts
      add constraint contracts_discount_amount_nonnegative check (discount_amount >= 0);
  end if;
end;
$$;

create or replace function public.v3_create_contract_with_discount(
  p_customer_id uuid,
  p_vehicles jsonb,
  p_discount_amount numeric,
  p_advance_received numeric,
  p_payment_method text,
  p_notes text,
  p_rental_start_at timestamptz
) returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_owner_id uuid := auth.uid();
  v_result jsonb;
  v_contract_id uuid;
  v_rental_subtotal numeric(14,2);
  v_payable numeric(14,2);
  v_payment_id uuid;
begin
  if v_owner_id is null then raise exception 'Bạn cần đăng nhập để tạo hợp đồng.'; end if;
  if p_discount_amount is null or p_discount_amount < 0 then raise exception 'Giảm giá không hợp lệ.'; end if;
  if p_advance_received is null or p_advance_received < 0 then raise exception 'Tiền khách thanh toán trước không hợp lệ.'; end if;
  if p_payment_method is null or p_payment_method not in ('cash','bank_transfer','card','other') then
    raise exception 'Phương thức thanh toán không hợp lệ.';
  end if;

  v_result := public.v3_create_contract(
    p_customer_id,
    p_vehicles,
    0,
    0,
    p_payment_method,
    p_notes,
    p_rental_start_at
  );
  v_contract_id := nullif(v_result->>'contract_id', '')::uuid;
  if v_contract_id is null then raise exception 'Không lấy được mã hợp đồng vừa tạo.'; end if;

  select coalesce(sum(cv.daily_rate * cv.billable_days), 0)
    into v_rental_subtotal
  from public.contract_vehicles cv
  where cv.contract_id = v_contract_id
    and cv.owner_id = v_owner_id;

  if p_discount_amount > v_rental_subtotal then
    raise exception 'Giảm giá không được lớn hơn tiền thuê tạm tính.';
  end if;
  v_payable := v_rental_subtotal - p_discount_amount;
  if p_advance_received > v_payable then
    raise exception 'Tiền khách thanh toán trước không được lớn hơn tiền thuê sau giảm giá.';
  end if;

  update public.contracts
  set discount_amount = p_discount_amount
  where id = v_contract_id
    and owner_id = v_owner_id;
  if not found then raise exception 'Không cập nhật được giảm giá cho hợp đồng.'; end if;

  if p_advance_received > 0 then
    insert into public.payments(owner_id, contract_id, payment_type, direction, amount, payment_method, paid_at, notes)
    values (v_owner_id, v_contract_id, 'rental', 'in', p_advance_received, p_payment_method, coalesce(p_rental_start_at, now()), 'Khách thanh toán trước khi giao xe')
    returning id into v_payment_id;
  end if;

  return v_result || jsonb_build_object(
    'discount_amount', p_discount_amount,
    'advance_received', p_advance_received,
    'payment_id', v_payment_id
  );
end;
$$;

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
           coalesce(cv.line_total, 0) as rental_value,
           case when cv.status = 'returned' then 0
                else coalesce((select sum(e.additional_amount) from public.extensions e where e.contract_vehicle_id = cv.id), 0) end as extension_value
    from public.contract_vehicles cv
    join public.contracts c on c.id = cv.contract_id
    where c.owner_id = v_owner and c.status <> 'cancelled' and cv.status <> 'cancelled'
  ),
  contract_val as (
    select c.id, c.status, c.signed_at, c.discount_amount,
           coalesce(sum(v.rental_value), 0) as rental_subtotal,
           coalesce((select sum(p.amount) from public.payments p where p.contract_id=c.id and p.payment_type='refund' and p.direction='out'),0) as refund_out,
           greatest(coalesce(sum(v.rental_value), 0) - coalesce(c.discount_amount, 0), 0)
             + coalesce(sum(v.extension_value), 0)
             - coalesce((select sum(p.amount) from public.payments p where p.contract_id=c.id and p.payment_type='refund' and p.direction='out'),0) as value,
           coalesce((select sum(case
             when p.direction='in' and p.payment_type<> 'deposit' then p.amount
             when p.direction='out' and p.payment_type='refund' then -p.amount
             else 0 end) from public.payments p where p.contract_id=c.id),0) as net_paid,
           coalesce((select sum(case when p.direction = 'in' then p.amount else -p.amount end) from public.payments p where p.contract_id = c.id and p.payment_type = 'deposit'), 0) as deposit_net
    from public.contracts c
    left join cv_val v on v.contract_id = c.id
    where c.owner_id = v_owner and c.status <> 'cancelled'
    group by c.id, c.status, c.signed_at, c.discount_amount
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
        select v.vehicle_code, v.model, v.license_plate, count(*) as rentals, sum(cv.billable_days) as days,
               sum(case when contract_info.rental_subtotal > 0
                        then greatest(cv.rental_value - contract_info.discount_amount * cv.rental_value / contract_info.rental_subtotal, 0)
                        else cv.rental_value end + cv.extension_value) as value
        from cv_val cv
        join contract_val contract_info on contract_info.id = cv.contract_id
        join public.vehicles v on v.id = cv.vehicle_id
        where cv.rental_start_at >= v_from and cv.rental_start_at < v_to
        group by v.id, v.vehicle_code, v.model, v.license_plate
        order by sum(case when contract_info.rental_subtotal > 0
                          then greatest(cv.rental_value - contract_info.discount_amount * cv.rental_value / contract_info.rental_subtotal, 0)
                          else cv.rental_value end + cv.extension_value) desc
        limit 10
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

revoke all on function public.v3_create_contract_with_discount(uuid,jsonb,numeric,numeric,text,text,timestamptz) from public, anon;
grant execute on function public.v3_create_contract_with_discount(uuid,jsonb,numeric,numeric,text,text,timestamptz) to authenticated;

notify pgrst, 'reload schema';
