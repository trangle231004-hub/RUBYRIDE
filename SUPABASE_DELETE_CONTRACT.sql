-- Xóa vĩnh viễn một hợp đồng cùng dữ liệu giao dịch liên quan.
-- Chạy file này một lần trong Supabase SQL Editor trước khi dùng nút "Xóa hợp đồng".
-- Hàm SECURITY INVOKER và chỉ cho phép tài khoản sở hữu hợp đồng thực hiện.

create or replace function public.v3_delete_contract(p_contract_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_owner uuid := auth.uid();
  v_contract_vehicle_ids uuid[];
  v_active_vehicle_ids uuid[];
  v_released_vehicles integer := 0;
  v_deleted_payments integer := 0;
  v_deleted_extensions integer := 0;
begin
  if v_owner is null then
    raise exception 'Bạn cần đăng nhập để xóa hợp đồng.';
  end if;

  -- Khóa lượt thuê trước hợp đồng để cùng thứ tự khóa với thao tác trả xe.
  perform 1
  from public.contract_vehicles cv
  where cv.contract_id = p_contract_id and cv.owner_id = v_owner
  order by cv.id
  for update;

  perform 1
  from public.contracts c
  where c.id = p_contract_id and c.owner_id = v_owner
  for update;

  if not found then
    raise exception 'Không tìm thấy hợp đồng hoặc bạn không có quyền truy cập.';
  end if;

  select
    coalesce(array_agg(cv.id), array[]::uuid[]),
    coalesce(array_agg(distinct cv.vehicle_id) filter (where cv.status = 'active'), array[]::uuid[])
  into v_contract_vehicle_ids, v_active_vehicle_ids
  from public.contract_vehicles cv
  where cv.contract_id = p_contract_id and cv.owner_id = v_owner;

  delete from public.extensions
  where owner_id = v_owner and contract_vehicle_id = any(v_contract_vehicle_ids);
  get diagnostics v_deleted_extensions = row_count;

  delete from public.payments
  where owner_id = v_owner and contract_id = p_contract_id;
  get diagnostics v_deleted_payments = row_count;

  -- Bỏ liên kết tài liệu của hợp đồng; hồ sơ và tệp giấy tờ khách hàng được giữ nguyên.
  delete from public.contract_documents
  where contract_id = p_contract_id;

  delete from public.contract_vehicles
  where owner_id = v_owner and contract_id = p_contract_id;

  -- Xóa lượt thuê trước khi cập nhật trạng thái để vượt qua vehicle status guard.
  -- Không giải phóng xe nếu nó vẫn có lượt thuê hoạt động ở hợp đồng khác.
  update public.vehicles v
  set status = 'available'
  where v.owner_id = v_owner
    and v.id = any(v_active_vehicle_ids)
    and v.status = 'rented'
    and not exists (
      select 1
      from public.contract_vehicles other_cv
      where other_cv.owner_id = v_owner
        and other_cv.vehicle_id = v.id
        and other_cv.status = 'active'
    );
  get diagnostics v_released_vehicles = row_count;

  delete from public.contracts
  where id = p_contract_id and owner_id = v_owner;

  return jsonb_build_object(
    'success', true,
    'released_vehicles', v_released_vehicles,
    'deleted_payments', v_deleted_payments,
    'deleted_extensions', v_deleted_extensions
  );
end;
$$;

revoke all on function public.v3_delete_contract(uuid) from public, anon;
grant execute on function public.v3_delete_contract(uuid) to authenticated;
notify pgrst, 'reload schema';
