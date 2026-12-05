\set ON_ERROR_STOP 1
insert into auth.users values
  ('11111111-1111-1111-1111-111111111111', 'admin@a.vn'),
  ('22222222-2222-2222-2222-222222222222', 'staff@a.vn'),
  ('33333333-3333-3333-3333-333333333333', 'admin@b.vn');

-- admin A tạo bệnh viện A
set role authenticated;
select set_config('request.jwt.uid', '11111111-1111-1111-1111-111111111111', false);
select public.create_hospital('bv-a', 'Bệnh viện A') as hid_a \gset
select public.add_member_by_email(:'hid_a', 'STAFF@a.vn', 'staff');
select count(*) = 2 as two_members from public.list_members(:'hid_a') \gset
\if :two_members \else \echo FAIL members \quit \endif

insert into places(hospital_id, kind, name) values (:'hid_a', 'entrance', 'Sảnh') returning id as p1 \gset
insert into places(hospital_id, kind, name, code) values (:'hid_a', 'room', 'Khám Nội', '101') returning id as p2 \gset
insert into paths(hospital_id, from_place_id, to_place_id, instruction, reverse_instruction) values (:'hid_a', :'p1', :'p2', 'Rẽ trái', 'Rẽ phải');
insert into services(hospital_id, name, place_id) values (:'hid_a', 'Khám nội', :'p2') returning id as s1 \gset
insert into services(hospital_id, name, place_id) values (:'hid_a', 'Lấy máu', :'p2') returning id as s2 \gset

-- admin B tạo bệnh viện B, không được ghi vào A
select set_config('request.jwt.uid', '33333333-3333-3333-3333-333333333333', false);
select public.create_hospital('bv-b', 'Bệnh viện B') as hid_b \gset
\set ON_ERROR_STOP 0
insert into places(hospital_id, name) values (:'hid_a', 'Hack');
select public.create_visit(:'hid_a', array[:'s1']::uuid[]);
\set ON_ERROR_STOP 1
select count(*) as b_sees_a_templates from journey_templates where hospital_id = :'hid_a';
insert into places(hospital_id, name) values (:'hid_b', 'Sảnh B') returning id as pb \gset
\set ON_ERROR_STOP 0
-- B không được nối đường sang điểm của A
insert into paths(hospital_id, from_place_id, to_place_id, instruction) values (:'hid_b', :'pb', :'p1', 'x');
\set ON_ERROR_STOP 1

-- staff A tạo lượt khám. Không đồng ý -> không lưu tên
select set_config('request.jwt.uid', '22222222-2222-2222-2222-222222222222', false);
select token as t_noconsent from public.create_visit(:'hid_a', array[:'s1']::uuid[], 'A01', false, 'Nguyễn Văn An') \gset
select patient_name is null as name_dropped from visits where token = :'t_noconsent' \gset
\if :name_dropped \else \echo FAIL consent \quit \endif
select token as t1 from public.create_visit(:'hid_a', array[:'s1', :'s2']::uuid[], 'A02', true, 'Nguyễn Văn An', 'BN123', '0909', 1960) \gset

-- anon xem qua token
reset role;
set role anon;
select set_config('request.jwt.uid', '', false);
select public.get_visit(:'t1') as v \gset
\echo :v
select (:'v'::json->>'display_name') = 'An' as masked \gset
\if :masked \else \echo FAIL mask \quit \endif
select count(*) as anon_visits from visits;
\set ON_ERROR_STOP 0
select public.create_visit(:'hid_a', array[:'s1']::uuid[]);
\set ON_ERROR_STOP 1

-- anon bấm xong bước hiện tại
select (:'v'::json->'steps'->0->>'id') as st1 \gset
select (:'v'::json->'steps'->1->>'id') as st2 \gset
select public.patient_complete_step(:'t1', :'st1');
\set ON_ERROR_STOP 0
select public.patient_complete_step(:'t1', :'st1');
\set ON_ERROR_STOP 1
select public.get_visit(:'t1')->'steps'->1->>'status' as step2_status;
select public.patient_complete_step(:'t1', :'st2');
select public.get_visit(:'t1')->>'status' as visit_status;

-- staff thêm bước -> lượt khám mở lại
reset role; set role authenticated;
select set_config('request.jwt.uid', '22222222-2222-2222-2222-222222222222', false);
select id as vid from visits where token = :'t1' \gset
select public.add_visit_step(:'vid', :'s1');
select status, (select count(*) from visit_steps where visit_id = :'vid' and status='current') as cur from visits where id = :'vid';
-- staff không được sửa bản đồ
update places set name = 'x' where id = :'p1';
select name from places where id = :'p1';
\echo ALL DONE
