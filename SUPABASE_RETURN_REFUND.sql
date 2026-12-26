-- RubyRide: add customer refund support to vehicle return.
-- Run after SUPABASE_CONTRACT_OPERATIONS.sql.
-- Safe to run more than once.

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
  v_billable_days integer := 0;
  v_actual_line_total numeric(14,2) := 0;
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

  perform 1 from public.contracts c where c.id=v_item.contract_id and c.owner_id=v_owner for update;

  select coalesce(sum(
    case when p.direction='in' then p.amount else -p.amount end
  ),0)
    into v_deposit_balance
  from public.payments p
  where p.contract_id=v_item.contract_id and p.payment_type='deposit';
  if p_refund_deposit > v_deposit_balance then raise exception 'Số tiền hoàn cọc vượt quá tiền cọc đang giữ.'; end if;

  v_billable_days := public.v3_calculate_billable_days(v_item.rental_start_at,v_returned_at);
  v_actual_line_total := round(coalesce(v_item.daily_rate,0) * greatest(v_billable_days,1),2);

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

  return jsonb_build_object(
    'success',true,
    'returned_at',v_returned_at,
    'refund_deposit',p_refund_deposit,
    'refund_customer',p_refund_customer,
    'remaining_active_vehicles',v_active_count,
    'contract_status',v_contract_status
  );
end;
$$;

revoke all on function public.v3_return_contract_vehicle(uuid,numeric,text,numeric,text) from public, anon;
grant execute on function public.v3_return_contract_vehicle(uuid,numeric,text,numeric,text) to authenticated;

notify pgrst, 'reload schema';
