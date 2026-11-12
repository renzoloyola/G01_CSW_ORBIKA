begin;
alter table public.perfiles add column direccion text;
alter table public.perfiles add column foto_url text;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('orbika-perfiles','orbika-perfiles',true,5242880,array['image/jpeg','image/png'])
on conflict(id) do nothing;
notify pgrst, 'reload schema';
commit;
