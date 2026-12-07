-- Findoc v2: tối ưu thứ tự khám, tránh phòng đông, lớp tương thích HIS

-- ============================================================
-- Dịch vụ: ánh xạ HIS + thông tin để tối ưu
-- ============================================================
alter table public.services
  add column his_codes        text[]   not null default '{}',  -- mã dịch vụ trong HIS (mã nội bộ hoặc mã DMDC Bộ Y tế)
  add column aliases          text[]   not null default '{}',  -- tên gọi khác in trên phiếu chỉ định
  add column extra_place_ids  uuid[]   not null default '{}',  -- các phòng khác cùng làm dịch vụ này
  add column needs_fasting    boolean  not null default false, -- phải làm khi còn nhịn ăn
  add column avg_minutes      integer  not null default 10 check (avg_minutes between 1 and 600),
  add column result_minutes   integer  not null default 0  check (result_minutes between 0 and 10080);

create index services_his_codes_idx on public.services using gin (his_codes);

-- Quy tắc thứ tự do bệnh viện khai báo (bác sĩ duyệt), ví dụ: siêu âm bụng trước xét nghiệm nước tiểu
create table public.ordering_rules (
  id                 uuid primary key default gen_random_uuid(),
  hospital_id        uuid not null references public.hospitals(id) on delete cascade,
  before_service_id  uuid not null references public.services(id) on delete cascade,
  after_service_id   uuid not null references public.services(id) on delete cascade,
  reason             text,
  created_at         timestamptz not null default now(),
  check (before_service_id <> after_service_id),
  unique (before_service_id, after_service_id)
);
create index ordering_rules_hospital_idx on public.ordering_rules(hospital_id);
alter table public.ordering_rules enable row level security;
create policy rules_read on public.ordering_rules for select using (true);
create policy rules_write on public.ordering_rules for all
  using (public.is_admin(hospital_id)) with check (public.is_admin(hospital_id));

create or replace function public.check_rule_hospital()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select hospital_id from services where id = new.before_service_id) is distinct from new.hospital_id
     or (select hospital_id from services where id = new.after_service_id) is distinct from new.hospital_id then
    raise exception 'Dịch vụ không thuộc bệnh viện này';
  end if;
  return new;
end;
$$;
create trigger ordering_rules_same_hospital before insert or update on public.ordering_rules
  for each row execute function public.check_rule_hospital();

-- Bước khám nhớ phòng được chọn (khi dịch vụ có nhiều phòng)
alter table public.visit_steps add column place_id uuid references public.places(id) on delete set null;
create index visit_steps_current_place_idx on public.visit_steps(place_id) where status = 'current';

-- Cấu hình đọc phiếu theo từng bệnh viện + khoá API cho HIS
alter table public.hospitals
  add column his_config   jsonb not null default '{}'::jsonb,
  add column api_key_hash text;

-- Không ai đọc được api_key_hash qua API: chỉ cấp quyền đọc từng cột công khai
revoke select on public.hospitals from anon, authenticated;
grant select (id, slug, name, address, hotline, his_config, created_at) on public.hospitals to anon, authenticated;

-- ============================================================
-- Phòng hợp lệ của một dịch vụ
-- ============================================================
create or replace function public.service_allows_place(p_service uuid, p_place uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from services s
    where s.id = p_service and (s.place_id = p_place or p_place = any (s.extra_place_ids))
  );
$$;

-- Khi một bước thành "đang làm" mà chưa chọn phòng: dùng phòng chính của dịch vụ
create or replace function public.advance_visit(p_visit uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from visit_steps where visit_id = p_visit and status = 'current') then
    update visit_steps vs
    set status = 'current',
        updated_at = now(),
        place_id = coalesce(vs.place_id, (select s.place_id from services s where s.id = vs.service_id))
    where vs.id = (select id from visit_steps where visit_id = p_visit and status = 'pending' order by position limit 1);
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

-- Chuyển một bước chờ thành "đang làm" ở phòng đã chọn (dùng chung cho nhân viên và bệnh nhân)
create or replace function public.start_step(p_visit uuid, p_step uuid, p_place uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_service uuid;
begin
  select service_id into v_service from visit_steps where id = p_step and visit_id = p_visit and status = 'pending';
  if v_service is null then raise exception 'Bước không hợp lệ'; end if;
  if p_place is not null and not public.service_allows_place(v_service, p_place) then
    raise exception 'Phòng không làm dịch vụ này';
  end if;
  update visit_steps set status = 'pending', updated_at = now() where visit_id = p_visit and status = 'current';
  update visit_steps
  set status = 'current', updated_at = now(),
      place_id = coalesce(p_place, (select place_id from services where id = v_service))
  where id = p_step;
end;
$$;
revoke execute on function public.start_step(uuid, uuid, uuid) from public, anon, authenticated;

-- ============================================================
-- Tải phòng: số người đang ở bước "đang làm" tại mỗi phòng (chỉ số đếm, không lộ thông tin cá nhân)
-- ============================================================
create or replace function public.get_place_load(p_hospital uuid)
returns table (place_id uuid, waiting integer)
language sql stable security definer set search_path = public as $$
  select vs.place_id, count(*)::integer
  from visit_steps vs join visits v on v.id = vs.visit_id
  where vs.hospital_id = p_hospital and vs.status = 'current' and vs.place_id is not null
    and v.status = 'active' and v.expires_at > now()
  group by vs.place_id;
$$;
grant execute on function public.get_place_load(uuid) to anon, authenticated;

-- ============================================================
-- Thay đổi chữ ký các RPC cũ (thêm tham số chọn phòng / bước kế tiếp)
-- ============================================================
drop function public.create_visit(uuid, uuid[], text, boolean, text, text, text, integer);
drop function public.set_step_status(uuid, text);
drop function public.patient_complete_step(text, uuid);

-- Tạo lượt khám. p_service_ids đã được sắp xếp tối ưu ở phía ứng dụng.
create or replace function public.create_visit(
  p_hospital uuid,
  p_service_ids uuid[],
  p_ticket_no text default null,
  p_consent boolean default false,
  p_patient_name text default null,
  p_patient_code text default null,
  p_patient_phone text default null,
  p_patient_birth_year integer default null,
  p_first_place uuid default null
)
returns table (id uuid, token text)
language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_token text; i integer; v_first uuid;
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

  if p_first_place is not null then
    select vs.id into v_first from visit_steps vs where vs.visit_id = v_id and vs.position = 1;
    perform public.start_step(v_id, v_first, p_first_place);
  end if;
  perform public.advance_visit(v_id);
  return query select v_id, v_token;
end;
$$;

-- Nhân viên đổi trạng thái một bước. Với 'current' có thể chọn phòng.
create or replace function public.set_step_status(p_step uuid, p_status text, p_place uuid default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_visit uuid; v_hospital uuid;
begin
  select visit_id, hospital_id into v_visit, v_hospital from visit_steps where id = p_step;
  if v_visit is null or not public.is_member(v_hospital) then raise exception 'Không có quyền'; end if;
  if p_status not in ('pending', 'current', 'done', 'skipped') then raise exception 'Trạng thái không hợp lệ'; end if;

  if p_status = 'current' then
    update visit_steps set status = 'pending', updated_at = now() where id = p_step;
    perform public.start_step(v_visit, p_step, p_place);
  else
    update visit_steps set status = p_status, updated_at = now(),
      place_id = case when p_status = 'pending' then null else place_id end
    where id = p_step;
  end if;
  perform public.advance_visit(v_visit);
end;
$$;

-- Bệnh nhân bấm "Tôi đã xong bước này"; ứng dụng gợi ý bước kế tiếp + phòng vắng nhất
create or replace function public.patient_complete_step(
  p_token text, p_step uuid, p_next_step uuid default null, p_next_place uuid default null
)
returns void language plpgsql security definer set search_path = public as $$
declare v_visit uuid;
begin
  select v.id into v_visit from visits v
  where v.token = p_token and v.status = 'active' and v.expires_at > now();
  if v_visit is null then raise exception 'Lượt khám không còn hiệu lực'; end if;

  update visit_steps set status = 'done', updated_at = now()
  where id = p_step and visit_id = v_visit and status = 'current';
  if not found then raise exception 'Chỉ được đánh dấu xong bước đang làm'; end if;

  if p_next_step is not null then
    perform public.start_step(v_visit, p_next_step, p_next_place);
  end if;
  perform public.advance_visit(v_visit);
end;
$$;

-- get_visit trả thêm phòng được chọn cho từng bước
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
        'service_id', s.service_id, 'place_id', s.place_id
      ) order by s.position)
      from visit_steps s where s.visit_id = v.id
    ), '[]'::json)
  )
  from visits v
  where v.token = p_token and v.status <> 'cancelled';
$$;

-- ============================================================
-- API cho HIS: tạo lượt khám bằng khoá API của bệnh viện
-- ============================================================
create or replace function public.rotate_api_key(p_hospital uuid)
returns text language plpgsql security definer set search_path = public, extensions as $$
declare v_key text;
begin
  if not public.is_admin(p_hospital) then raise exception 'Chỉ quản trị viên được tạo khoá API'; end if;
  v_key := 'fdk_' || encode(gen_random_bytes(24), 'hex');
  update hospitals set api_key_hash = encode(digest(v_key, 'sha256'), 'hex') where id = p_hospital;
  return v_key;  -- chỉ hiện một lần
end;
$$;

create or replace function public.has_api_key(p_hospital uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin(p_hospital) and (select api_key_hash is not null from hospitals where id = p_hospital);
$$;

-- Chuẩn hoá mã để so khớp: bỏ khoảng trắng, viết hoa
create or replace function public.norm_code(p text)
returns text language sql immutable as $$ select upper(regexp_replace(coalesce(p, ''), '\s', '', 'g')) $$;


-- Sắp thứ tự các bước: giữ nguyên bước khám / đóng tiền / thuốc; trong mỗi đoạn cận lâm sàng
-- (xét nghiệm, chẩn đoán hình ảnh) liền nhau: tuân theo quy tắc trước-sau, rồi ưu tiên
-- nhịn ăn, rồi chờ kết quả lâu, rồi thứ tự gốc.
create or replace function public.order_services(p_ids uuid[])
returns uuid[] language plpgsql stable security definer set search_path = public as $$
declare
  v_out uuid[] := '{}';
  v_group uuid[] := '{}';
  v_pick uuid;
  v_id uuid;
  v_flex boolean;
  i integer;
begin
  for i in 1 .. coalesce(array_length(p_ids, 1), 0) + 1 loop
    if i <= coalesce(array_length(p_ids, 1), 0) then
      v_id := p_ids[i];
      select category in ('lab', 'imaging') into v_flex from services where id = v_id;
    else
      v_id := null; v_flex := false;  -- kết thúc: xả nhóm cuối
    end if;

    if v_flex then
      v_group := v_group || v_id;
      continue;
    end if;

    -- xả nhóm cận lâm sàng đang gom
    while coalesce(array_length(v_group, 1), 0) > 0 loop
      select g.sid into v_pick
      from unnest(v_group) with ordinality g(sid, ord) join services s on s.id = g.sid
      where not exists (
        select 1 from ordering_rules r
        where r.after_service_id = g.sid and r.before_service_id = any (v_group) and r.before_service_id <> g.sid
      )
      order by s.needs_fasting desc, s.result_minutes desc, g.ord
      limit 1;
      if v_pick is null then  -- quy tắc vòng tròn: giữ thứ tự gốc
        v_pick := v_group[1];
      end if;
      v_out := v_out || v_pick;
      v_group := array_remove(v_group, v_pick);
    end loop;

    if v_id is not null then v_out := v_out || v_id; end if;
  end loop;
  return v_out;
end;
$$;

/*
  HIS gọi: POST {SUPABASE_URL}/rest/v1/rpc/his_create_visit
  Header: apikey: <anon key>, Content-Type: application/json
  Body: {
    "p_api_key": "fdk_...",
    "p_payload": {
      "so_phieu": "A015", "dong_y": true,
      "benh_nhan": { "ho_ten": "...", "ma_bn": "...", "sdt": "...", "nam_sinh": 1960 },
      "dich_vu": [ { "ma": "MA_DICH_VU", "ten": "TEN_DICH_VU" }, ... ]
    }
  }
  Trả về: { token, url_path, unmatched: [...] }
*/
create or replace function public.his_create_visit(p_api_key text, p_payload jsonb)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare
  v_hospital uuid;
  v_item jsonb;
  v_service uuid;
  v_ids uuid[] := '{}';
  v_unmatched jsonb := '[]'::jsonb;
  v_patient jsonb := coalesce(p_payload->'benh_nhan', '{}'::jsonb);
  v_consent boolean := coalesce((p_payload->>'dong_y')::boolean, false);
  v_id uuid; v_token text; i integer;
begin
  select id into v_hospital from hospitals
  where api_key_hash is not null and api_key_hash = encode(digest(coalesce(p_api_key, ''), 'sha256'), 'hex');
  if v_hospital is null then raise exception 'Khoá API không hợp lệ'; end if;

  for v_item in select * from jsonb_array_elements(coalesce(p_payload->'dich_vu', '[]'::jsonb)) loop
    select s.id into v_service from services s
    where s.hospital_id = v_hospital
      and (
        (v_item->>'ma' is not null and public.norm_code(v_item->>'ma') = any (select public.norm_code(c) from unnest(s.his_codes) c))
        or lower(trim(v_item->>'ten')) = lower(trim(s.name))
        or lower(trim(v_item->>'ten')) = any (select lower(trim(a)) from unnest(s.aliases) a)
      )
    order by s.sort_order
    limit 1;
    if v_service is null then
      v_unmatched := v_unmatched || v_item;
    elsif not v_service = any (v_ids) then
      v_ids := v_ids || v_service;
    end if;
  end loop;

  if coalesce(array_length(v_ids, 1), 0) = 0 then
    raise exception 'Không nhận ra dịch vụ nào. Kiểm tra bảng ánh xạ mã HIS trong Findoc.';
  end if;

  -- Sắp thứ tự mặc định (ứng dụng của bệnh nhân sẽ tối ưu tiếp theo độ đông)
  v_ids := public.order_services(v_ids);

  insert into visits(hospital_id, ticket_no, consent, patient_name, patient_code, patient_phone, patient_birth_year)
  values (
    v_hospital, nullif(trim(p_payload->>'so_phieu'), ''), v_consent,
    case when v_consent then nullif(trim(v_patient->>'ho_ten'), '') end,
    case when v_consent then nullif(trim(v_patient->>'ma_bn'), '') end,
    case when v_consent then nullif(trim(v_patient->>'sdt'), '') end,
    case when v_consent then nullif(v_patient->>'nam_sinh', '')::integer end
  )
  returning visits.id, visits.token into v_id, v_token;

  for i in 1 .. array_length(v_ids, 1) loop
    insert into visit_steps(visit_id, hospital_id, position, service_id) values (v_id, v_hospital, i, v_ids[i]);
  end loop;
  perform public.advance_visit(v_id);

  return json_build_object('token', v_token, 'url_path', '/v/' || v_token, 'unmatched', v_unmatched);
end;
$$;

grant execute on function public.patient_complete_step(text, uuid, uuid, uuid) to anon, authenticated;
grant execute on function public.get_visit(text) to anon, authenticated;
grant execute on function public.his_create_visit(text, jsonb) to anon, authenticated;

do $$
declare f text;
begin
  foreach f in array array[
    'public.create_visit(uuid, uuid[], text, boolean, text, text, text, integer, uuid)',
    'public.set_step_status(uuid, text, uuid)',
    'public.rotate_api_key(uuid)',
    'public.has_api_key(uuid)'
  ] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
