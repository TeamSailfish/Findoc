\set ON_ERROR_STOP 1
-- Chạy sau test.sql (dùng lại bệnh viện A, staff A)
reset role;
select id as hid_a from hospitals where slug = 'bv-a' \gset

set role authenticated;
select set_config('request.jwt.uid', '11111111-1111-1111-1111-111111111111', false);
insert into places(hospital_id, name, code) values (:'hid_a', 'Lấy máu 1', '201') returning id as m1 \gset
insert into places(hospital_id, name, code) values (:'hid_a', 'Lấy máu 2', '203') returning id as m2 \gset
insert into places(hospital_id, name, code) values (:'hid_a', 'Siêu âm', '301') returning id as sa \gset
insert into services(hospital_id, name, category, place_id, extra_place_ids, his_codes, aliases, needs_fasting, result_minutes)
  values (:'hid_a', 'Xét nghiệm máu', 'lab', :'m1', array[:'m2']::uuid[], array['XN-001', '23.0001.1494'], array['Định lượng glucose'], true, 60)
  returning id as s_mau \gset
insert into services(hospital_id, name, category, place_id, his_codes) values (:'hid_a', 'Siêu âm bụng', 'imaging', :'sa', array['CDHA-01'])
  returning id as s_sa \gset
insert into services(hospital_id, name, category, his_codes) values (:'hid_a', 'Thu ngân', 'payment', array['TN'])
  returning id as s_tn \gset
insert into ordering_rules(hospital_id, before_service_id, after_service_id, reason) values (:'hid_a', :'s_sa', :'s_mau', 'test');

-- Khoá API
select public.rotate_api_key(:'hid_a') as apikey \gset
select public.has_api_key(:'hid_a') as has_key;
\set ON_ERROR_STOP 0
select api_key_hash from hospitals limit 1;
\set ON_ERROR_STOP 1
select count(*) as can_read_public_cols from (select id, slug, name, his_config from hospitals) t;

-- Nhân viên tạo lượt khám, chọn phòng 2 cho bước đầu
select set_config('request.jwt.uid', '22222222-2222-2222-2222-222222222222', false);
select token as t2 from public.create_visit(:'hid_a', array[:'s_mau', :'s_sa']::uuid[], 'B01', false, null, null, null, null, :'m2') \gset
\set ON_ERROR_STOP 0
-- Phòng siêu âm không làm xét nghiệm máu
select public.create_visit(:'hid_a', array[:'s_mau']::uuid[], 'B02', false, null, null, null, null, :'sa');
\set ON_ERROR_STOP 1

-- anon: xem tải phòng, bệnh nhân xong bước và chọn bước kế
reset role; set role anon;
select set_config('request.jwt.uid', '', false);
select * from public.get_place_load(:'hid_a') order by waiting;
select public.get_visit(:'t2') as v \gset
select (:'v'::json->'steps'->0->>'place_id') = :'m2' as first_in_room2 \gset
\if :first_in_room2 \else \echo FAIL place \quit \endif
select (:'v'::json->'steps'->0->>'id') as st1 \gset
select (:'v'::json->'steps'->1->>'id') as st2 \gset
select public.patient_complete_step(:'t2', :'st1', :'st2', :'sa');
select public.get_visit(:'t2')->'steps'->1->>'status' as step2;

-- HIS gọi API: mã DMDC + tên gọi khác + 1 mã lạ
select public.his_create_visit(:'apikey', '{
  "so_phieu": "C09", "dong_y": true,
  "benh_nhan": {"ho_ten": "Lê Văn Cường", "ma_bn": "BN9", "nam_sinh": 1955},
  "dich_vu": [
    {"ma": "TN"},
    {"ma": "CDHA-01", "ten": "Siêu âm ổ bụng"},
    {"ma": "23.0001.1494 ", "ten": "Glucose"},
    {"ma": "XYZ", "ten": "Định lượng glucose"},
    {"ma": "ZZZ", "ten": "Dịch vụ lạ"}
  ]}'::jsonb) as r \gset
\echo :r
select json_array_length((:'r'::json)->'unmatched') = 1 as one_unmatched \gset
\if :one_unmatched \else \echo FAIL unmatched \quit \endif
-- Thứ tự: thu ngân giữ đầu; quy tắc (siêu âm trước máu) thắng ưu tiên nhịn ăn
reset role;
select string_agg(s.name, ' > ' order by vs.position) as his_order
from visits v join visit_steps vs on vs.visit_id = v.id join services s on s.id = vs.service_id
where v.token = (:'r'::json->>'token') \gset
\echo :his_order
select :'his_order' = 'Thu ngân > Siêu âm bụng > Xét nghiệm máu' as order_ok \gset
\if :order_ok \else \echo FAIL order \quit \endif
select patient_name = 'Lê Văn Cường' as name_ok from visits where token = (:'r'::json->>'token') \gset
\if :name_ok \else \echo FAIL name \quit \endif
set role anon;
\set ON_ERROR_STOP 0
select public.his_create_visit('sai', '{"dich_vu": [{"ma": "TN"}]}'::jsonb);
\set ON_ERROR_STOP 1
-- Không có quy tắc: nhịn ăn lên trước
reset role;
delete from ordering_rules;
select array_to_string(public.order_services(array[:'s_tn', :'s_sa', :'s_mau']::uuid[]), ',') = array_to_string(array[:'s_tn', :'s_mau', :'s_sa']::uuid[], ',') as fasting_first \gset
\if :fasting_first \else \echo FAIL fasting \quit \endif
\echo V2 DONE
