-- Batalkan Tahap 30 (hapus nota uji). Nota uji yang sudah terhapus tidak kembali; kunci nota kembali menolak semua hapus.
begin;
drop function if exists public.pos_uji_hapus(int, date, date);
drop function if exists public.pos_uji_hitung(date, date);
create or replace function public.pos__nota_lock() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'DELETE' then raise exception 'Nota terkunci: tidak bisa dihapus'; end if;
  if (to_jsonb(new) - '{status,voided_at,held}'::text[]) is distinct from (to_jsonb(old) - '{status,voided_at,held}'::text[]) then
    raise exception 'Nota terkunci: hanya status yang boleh berubah';
  end if;
  -- status hanya lunas -> batal (sekali); voided_at hanya diisi sekali
  if new.status is distinct from old.status and not (old.status = 'lunas' and new.status = 'batal') then
    raise exception 'Nota terkunci: status hanya bisa lunas -> batal';
  end if;
  if new.voided_at is distinct from old.voided_at and old.voided_at is not null then
    raise exception 'Nota terkunci: waktu batal tidak bisa diubah';
  end if;
  return new;
end $$;
revoke execute on function public.pos__nota_lock() from public, anon, authenticated;
create or replace function public.pos__nota_lines_lock() returns trigger
language plpgsql set search_path = public as $$
begin
  raise exception 'Nota terkunci: baris item tidak bisa diubah';
end $$;
revoke execute on function public.pos__nota_lines_lock() from public, anon, authenticated;
commit;
