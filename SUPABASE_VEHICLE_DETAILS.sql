-- Adds vehicle identifiers shown in the fleet list.
alter table public.vehicles
  add column if not exists trunk_code text,
  add column if not exists chassis_number text;

alter table public.vehicles
  alter column license_plate drop not null;
