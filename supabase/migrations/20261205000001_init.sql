-- Findoc: chỉ dẫn khám bệnh trong bệnh viện
-- Schema đa bệnh viện (multi-tenant). Mỗi bệnh viện là một tenant, phân quyền bằng RLS.

create extension if not exists pgcrypto;

-- ============================================================
-- Bệnh viện & thành viên
-- ============================================================

create table public.hospitals (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,40}$'),
  name        text not null check (length(name) between 2 and 200),
  address     text,
  hotline     text,
  created_at  timestamptz not null default now()
);

create table public.hospital_members (
  hospital_id uuid not null references public.hospitals(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  role        text not null default 'staff' check (role in ('admin', 'staff')),
  created_at  timestamptz not null default now(),
  primary key (hospital_id, user_id)
);
create index hospital_members_user_idx on public.hospital_members(user_id);

-- Hàm kiểm tra quyền (security definer để tránh đệ quy RLS)
create or replace function public.is_member(p_hospital uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.hospital_members
    where hospital_id = p_hospital and user_id = auth.uid()
  );
$$;

create or replace function public.is_admin(p_hospital uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.hospital_members
    where hospital_id = p_hospital and user_id = auth.uid() and role = 'admin'
  );
$$;

-- ============================================================
-- Bản đồ: điểm (places) và đoạn đường (paths)
-- ============================================================

create table public.places (
  id           uuid primary key default gen_random_uuid(),
  hospital_id  uuid not null references public.hospitals(id) on delete cascade,
  kind         text not null default 'room'
               check (kind in ('entrance', 'room', 'counter', 'junction', 'elevator', 'stairs', 'wc', 'pharmacy', 'other')),
  name         text not null check (length(name) between 1 and 200),
  code         text,          -- số phòng, ví dụ "101"
  building     text,          -- khu/toà, ví dụ "Khu A"
  floor        text,          -- tầng, ví dụ "1"
  description  text,
  searchable   boolean not null default true,  -- hiện trong ô tìm kiếm cho bệnh nhân
  created_at   timestamptz not null default now()
);
create index places_hospital_idx on public.places(hospital_id);

-- Mỗi đoạn đường nối 2 điểm. Chỉ dẫn chiều đi và chiều về được viết riêng
-- (vì "rẽ trái" chiều đi là "rẽ phải" chiều về). reverse_instruction null = đường một chiều.
create table public.paths (
  id                   uuid primary key default gen_random_uuid(),
  hospital_id          uuid not null references public.hospitals(id) on delete cascade,
  from_place_id        uuid not null references public.places(id) on delete cascade,
  to_place_id          uuid not null references public.places(id) on delete cascade,
  instruction          text not null,
  icon                 text not null default 'straight'
                       check (icon in ('straight', 'left', 'right', 'back', 'up', 'down', 'elevator', 'stairs', 'enter')),
  photo_url            text,
  reverse_instruction  text,
  reverse_icon         text not null default 'straight'
                       check (reverse_icon in ('straight', 'left', 'right', 'back', 'up', 'down', 'elevator', 'stairs', 'enter')),
  reverse_photo_url    text,
  distance_m           integer not null default 10 check (distance_m > 0 and distance_m < 5000),
  accessible           boolean not null default true,  -- đi được bằng xe lăn
  created_at           timestamptz not null default now(),
  check (from_place_id <> to_place_id)
);
create index paths_hospital_idx on public.paths(hospital_id);

-- ============================================================
-- Dịch vụ & luồng khám mẫu
-- ============================================================

create table public.services (
  id           uuid primary key default gen_random_uuid(),
  hospital_id  uuid not null references public.hospitals(id) on delete cascade,
  name         text not null check (length(name) between 1 and 200),
  category     text not null default 'exam'
               check (category in ('reception', 'exam', 'lab', 'imaging', 'payment', 'pharmacy', 'other')),
  place_id     uuid references public.places(id) on delete set null,
  preparation  text,          -- lưu ý trước khi làm, ví dụ "Nhịn ăn 8 tiếng"
  sort_order   integer not null default 0,
  created_at   timestamptz not null default now()
);
create index services_hospital_idx on public.services(hospital_id);

create table public.journey_templates (
  id           uuid primary key default gen_random_uuid(),
  hospital_id  uuid not null references public.hospitals(id) on delete cascade,
  name         text not null,
  description  text,
  service_ids  uuid[] not null default '{}',  -- thứ tự các bước
  created_at   timestamptz not null default now()
);
create index journey_templates_hospital_idx on public.journey_templates(hospital_id);

-- ============================================================
-- Lượt khám của bệnh nhân
-- ============================================================

create table public.visits (
  id                  uuid primary key default gen_random_uuid(),
  hospital_id         uuid not null references public.hospitals(id) on delete cascade,
  token               text not null unique default encode(gen_random_bytes(12), 'hex'),
  ticket_no           text,         -- số thứ tự / số phiếu
  patient_name        text,
  patient_code        text,         -- mã bệnh nhân hoặc số thẻ BHYT
  patient_phone       text,
  patient_birth_year  integer check (patient_birth_year between 1900 and 2100),
  consent             boolean not null default false,  -- bệnh nhân đồng ý cho lưu thông tin
  status              text not null default 'active' check (status in ('active', 'completed', 'cancelled')),
  created_by          uuid references auth.users(id) on delete set null,
  created_at          timestamptz not null default now(),
  completed_at        timestamptz,
  expires_at          timestamptz not null default (now() + interval '1 day'),
  -- Không có đồng ý thì không được lưu thông tin nhận dạng
  check (consent or (patient_name is null and patient_code is null and patient_phone is null and patient_birth_year is null))
);
create index visits_hospital_created_idx on public.visits(hospital_id, created_at desc);

create table public.visit_steps (
  id           uuid primary key default gen_random_uuid(),
  visit_id     uuid not null references public.visits(id) on delete cascade,
  hospital_id  uuid not null references public.hospitals(id) on delete cascade,
  position     integer not null,
  service_id   uuid not null references public.services(id) on delete restrict,
  status       text not null default 'pending' check (status in ('pending', 'current', 'done', 'skipped')),
  note         text,
  updated_at   timestamptz not null default now(),
  unique (visit_id, position)
);
create index visit_steps_visit_idx on public.visit_steps(visit_id);

-- ============================================================
-- RLS
-- ============================================================

alter table public.hospitals         enable row level security;
alter table public.hospital_members  enable row level security;
alter table public.places            enable row level security;
alter table public.paths             enable row level security;
alter table public.services          enable row level security;
alter table public.journey_templates enable row level security;
alter table public.visits            enable row level security;
alter table public.visit_steps       enable row level security;

-- Thông tin bệnh viện, bản đồ, dịch vụ là công khai (bệnh nhân xem không cần đăng nhập)
create policy hospitals_read on public.hospitals for select using (true);
create policy hospitals_update on public.hospitals for update using (public.is_admin(id)) with check (public.is_admin(id));

create policy members_read on public.hospital_members for select
  using (user_id = auth.uid() or public.is_admin(hospital_id));
create policy members_update on public.hospital_members for update
  using (public.is_admin(hospital_id)) with check (public.is_admin(hospital_id));
create policy members_delete on public.hospital_members for delete
  using (public.is_admin(hospital_id) and user_id <> auth.uid());

create policy places_read on public.places for select using (true);
create policy places_write on public.places for all
  using (public.is_admin(hospital_id)) with check (public.is_admin(hospital_id));

create policy paths_read on public.paths for select using (true);
create policy paths_write on public.paths for all
  using (public.is_admin(hospital_id)) with check (public.is_admin(hospital_id));

create policy services_read on public.services for select using (true);
create policy services_write on public.services for all
  using (public.is_admin(hospital_id)) with check (public.is_admin(hospital_id));

create policy templates_read on public.journey_templates for select using (public.is_member(hospital_id));
create policy templates_write on public.journey_templates for all
  using (public.is_admin(hospital_id)) with check (public.is_admin(hospital_id));

-- Lượt khám: chỉ nhân viên của bệnh viện đó. Bệnh nhân truy cập qua hàm get_visit(token).
create policy visits_read on public.visits for select using (public.is_member(hospital_id));
create policy visits_update on public.visits for update
  using (public.is_member(hospital_id)) with check (public.is_member(hospital_id));
create policy visits_delete on public.visits for delete using (public.is_admin(hospital_id));

create policy steps_read on public.visit_steps for select using (public.is_member(hospital_id));
create policy steps_write on public.visit_steps for all
  using (public.is_member(hospital_id)) with check (public.is_member(hospital_id));

-- Đảm bảo đoạn đường / dịch vụ / bước khám không trỏ sang bệnh viện khác
create or replace function public.check_same_hospital()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'paths' then
    if (select hospital_id from places where id = new.from_place_id) is distinct from new.hospital_id
       or (select hospital_id from places where id = new.to_place_id) is distinct from new.hospital_id then
      raise exception 'Điểm không thuộc bệnh viện này';
    end if;
  elsif tg_table_name = 'services' then
    if new.place_id is not null and (select hospital_id from places where id = new.place_id) is distinct from new.hospital_id then
      raise exception 'Phòng không thuộc bệnh viện này';
    end if;
  elsif tg_table_name = 'visit_steps' then
    if (select hospital_id from visits where id = new.visit_id) is distinct from new.hospital_id
       or (select hospital_id from services where id = new.service_id) is distinct from new.hospital_id then
      raise exception 'Bước khám không thuộc bệnh viện này';
    end if;
  end if;
  return new;
end;
$$;

create trigger paths_same_hospital before insert or update on public.paths
  for each row execute function public.check_same_hospital();
create trigger services_same_hospital before insert or update on public.services
  for each row execute function public.check_same_hospital();
create trigger visit_steps_same_hospital before insert or update on public.visit_steps
  for each row execute function public.check_same_hospital();

-- ============================================================
-- Hàm nghiệp vụ (RPC)
-- ============================================================

-- Tạo bệnh viện mới, người tạo thành admin
create or replace function public.create_hospital(p_slug text, p_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'Cần đăng nhập'; end if;
  insert into hospitals(slug, name) values (lower(p_slug), p_name) returning id into v_id;
  insert into hospital_members(hospital_id, user_id, role) values (v_id, auth.uid(), 'admin');
  return v_id;
end;
$$;

-- Thêm thành viên theo email (người đó phải đăng ký tài khoản trước)
create or replace function public.add_member_by_email(p_hospital uuid, p_email text, p_role text default 'staff')
returns void language plpgsql security definer set search_path = public, auth as $$
declare v_user uuid;
begin
  if not public.is_admin(p_hospital) then raise exception 'Chỉ quản trị viên được thêm thành viên'; end if;
  if p_role not in ('admin', 'staff') then raise exception 'Vai trò không hợp lệ'; end if;
  select id into v_user from auth.users where lower(email) = lower(trim(p_email));
  if v_user is null then raise exception 'Chưa có tài khoản với email này. Hãy nhờ người đó đăng ký trước.'; end if;
  insert into public.hospital_members(hospital_id, user_id, role) values (p_hospital, v_user, p_role)
  on conflict (hospital_id, user_id) do update set role = excluded.role;
end;
$$;

create or replace function public.list_members(p_hospital uuid)
returns table (user_id uuid, email text, role text, created_at timestamptz)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not public.is_admin(p_hospital) then raise exception 'Không có quyền'; end if;
  return query
    select m.user_id, u.email::text, m.role, m.created_at
    from public.hospital_members m join auth.users u on u.id = m.user_id
    where m.hospital_id = p_hospital
    order by m.created_at;
end;
$$;

-- Chuyển bước tiếp theo thành "đang làm"; hoàn tất lượt khám khi hết bước
create or replace function public.advance_visit(p_visit uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from visit_steps where visit_id = p_visit and status = 'current') then
    update visit_steps set status = 'current', updated_at = now()
    where id = (select id from visit_steps where visit_id = p_visit and status = 'pending' order by position limit 1);
  end if;

  if not exists (select 1 from visit_steps where visit_id = p_visit and status in ('pending', 'current')) then
    update visits set status = 'completed', completed_at = coalesce(completed_at, now())
    where id = p_visit and status = 'active';
  else
    update visits set status = 'active', completed_at = null
    where id = p_visit and status = 'completed';
  end if;
end;
$$;
revoke execute on function public.advance_visit(uuid) from public, anon, authenticated;

-- Nhân viên tạo lượt khám kèm các bước, trả về token cho mã QR
create or replace function public.create_visit(
  p_hospital uuid,
  p_service_ids uuid[],
  p_ticket_no text default null,
  p_consent boolean default false,
  p_patient_name text default null,
  p_patient_code text default null,
  p_patient_phone text default null,
  p_patient_birth_year integer default null
)
returns table (id uuid, token text)
language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_token text; i integer;
begin
  if not public.is_member(p_hospital) then raise exception 'Không có quyền'; end if;
  if coalesce(array_length(p_service_ids, 1), 0) = 0 then raise exception 'Cần ít nhất một bước'; end if;

  insert into visits(hospital_id, ticket_no, consent, patient_name, patient_code, patient_phone, patient_birth_year, created_by)
  values (
    p_hospital, nullif(trim(p_ticket_no), ''), p_consent,
    case when p_consent then nullif(trim(p_patient_name), '') end,
    case when p_consent then nullif(trim(p_patient_code), '') end,
    case when p_consent then nullif(trim(p_patient_phone), '') end,
    case when p_consent then p_patient_birth_year end,
    auth.uid()
  )
  returning visits.id, visits.token into v_id, v_token;

  for i in 1 .. array_length(p_service_ids, 1) loop
    insert into visit_steps(visit_id, hospital_id, position, service_id)
    values (v_id, p_hospital, i, p_service_ids[i]);
  end loop;

  perform public.advance_visit(v_id);
  return query select v_id, v_token;
end;
$$;

-- Nhân viên đổi trạng thái một bước
create or replace function public.set_step_status(p_step uuid, p_status text)
returns void language plpgsql security definer set search_path = public as $$
declare v_visit uuid; v_hospital uuid;
begin
  select visit_id, hospital_id into v_visit, v_hospital from visit_steps where id = p_step;
  if v_visit is null or not public.is_member(v_hospital) then raise exception 'Không có quyền'; end if;
  if p_status not in ('pending', 'current', 'done', 'skipped') then raise exception 'Trạng thái không hợp lệ'; end if;

  if p_status = 'current' then
    update visit_steps set status = 'pending', updated_at = now() where visit_id = v_visit and status = 'current' and id <> p_step;
  end if;
  update visit_steps set status = p_status, updated_at = now() where id = p_step;
  perform public.advance_visit(v_visit);
end;
$$;

-- Nhân viên thêm bước vào cuối lượt khám (ví dụ bác sĩ chỉ định thêm xét nghiệm)
create or replace function public.add_visit_step(p_visit uuid, p_service uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_hospital uuid;
begin
  select hospital_id into v_hospital from visits where id = p_visit;
  if v_hospital is null or not public.is_member(v_hospital) then raise exception 'Không có quyền'; end if;
  insert into visit_steps(visit_id, hospital_id, position, service_id)
  values (p_visit, v_hospital, (select coalesce(max(position), 0) + 1 from visit_steps where visit_id = p_visit), p_service);
  perform public.advance_visit(p_visit);
end;
$$;

-- Bệnh nhân xem lộ trình qua token (không cần đăng nhập).
-- Chỉ trả về tên gọi (từ cuối của họ tên), không trả mã BN / SĐT / năm sinh.
create or replace function public.get_visit(p_token text)
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'id', v.id,
    'hospital_id', v.hospital_id,
    'ticket_no', v.ticket_no,
    'display_name', case when v.patient_name is not null
                         then regexp_replace(trim(v.patient_name), '^.*\s', '') end,
    'status', v.status,
    'expired', v.expires_at < now(),
    'created_at', v.created_at,
    'steps', coalesce((
      select json_agg(json_build_object(
        'id', s.id, 'position', s.position, 'status', s.status, 'note', s.note,
        'service_id', s.service_id
      ) order by s.position)
      from visit_steps s where s.visit_id = v.id
    ), '[]'::json)
  )
  from visits v
  where v.token = p_token and v.status <> 'cancelled';
$$;

-- Bệnh nhân tự bấm "Tôi đã xong bước này"
create or replace function public.patient_complete_step(p_token text, p_step uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_visit uuid;
begin
  select v.id into v_visit from visits v
  where v.token = p_token and v.status = 'active' and v.expires_at > now();
  if v_visit is null then raise exception 'Lượt khám không còn hiệu lực'; end if;

  update visit_steps set status = 'done', updated_at = now()
  where id = p_step and visit_id = v_visit and status = 'current';
  if not found then raise exception 'Chỉ được đánh dấu xong bước đang làm'; end if;
  perform public.advance_visit(v_visit);
end;
$$;

grant execute on function public.get_visit(text) to anon, authenticated;
grant execute on function public.patient_complete_step(text, uuid) to anon, authenticated;

-- Các hàm dành cho nhân viên: bỏ quyền mặc định của PUBLIC/anon, chỉ cấp cho người đã đăng nhập
do $$
declare f text;
begin
  foreach f in array array[
    'public.create_hospital(text, text)',
    'public.create_visit(uuid, uuid[], text, boolean, text, text, text, integer)',
    'public.set_step_status(uuid, text)',
    'public.add_visit_step(uuid, uuid)',
    'public.add_member_by_email(uuid, text, text)',
    'public.list_members(uuid)'
  ] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
