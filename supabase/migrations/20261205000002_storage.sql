-- Kho ảnh chỉ đường. Đường dẫn file: <hospital_id>/<tên file>
insert into storage.buckets (id, name, public)
values ('path-photos', 'path-photos', true)
on conflict (id) do nothing;

create policy "path photos public read" on storage.objects for select
  using (bucket_id = 'path-photos');

create policy "path photos admin insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'path-photos' and public.is_admin(((storage.foldername(name))[1])::uuid));

create policy "path photos admin update" on storage.objects for update to authenticated
  using (bucket_id = 'path-photos' and public.is_admin(((storage.foldername(name))[1])::uuid));

create policy "path photos admin delete" on storage.objects for delete to authenticated
  using (bucket_id = 'path-photos' and public.is_admin(((storage.foldername(name))[1])::uuid));
