-- Nota Defteri — bulut eşitleme tablosu (Supabase SQL Editor'de bir kez çalıştırın).
-- Her kullanıcı yalnız kendi kayıtlarını görür (RLS).

create table if not exists public.nota_kayitlar (
  user_id    uuid        not null default auth.uid() references auth.users on delete cascade,
  kind       text        not null check (kind in ('project', 'folder')),
  id         text        not null,
  data       jsonb,                      -- null: kalıcı silinmiş (diğer cihazlara iz)
  updated_at bigint      not null,       -- istemci saati (ms), son yazan kazanır
  server_at  timestamptz not null default clock_timestamp(),
  primary key (user_id, kind, id)
);

create index if not exists nota_kayitlar_server_at on public.nota_kayitlar (user_id, server_at);

alter table public.nota_kayitlar enable row level security;

drop policy if exists "kendi kayitlarim" on public.nota_kayitlar;
create policy "kendi kayitlarim" on public.nota_kayitlar
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Toplu yazma: yalnız daha yeni sürüm kaydedilir. Boyut sınırı: tek seferde 50 kayıt, kayıt başına 2 MB.
create or replace function public.nota_yaz(kayitlar jsonb)
returns void
language plpgsql
security invoker
as $$
declare
  k jsonb;
begin
  if auth.uid() is null then
    raise exception 'giris gerekli';
  end if;
  if jsonb_array_length(kayitlar) > 50 then
    raise exception 'tek seferde en fazla 50 kayit';
  end if;
  for k in select * from jsonb_array_elements(kayitlar) loop
    if pg_column_size(k -> 'data') > 2 * 1024 * 1024 then
      raise exception 'kayit cok buyuk: %', k ->> 'id';
    end if;
    insert into public.nota_kayitlar as t (user_id, kind, id, data, updated_at, server_at)
    values (auth.uid(), k ->> 'kind', k ->> 'id', k -> 'data', (k ->> 'updated_at')::bigint, clock_timestamp())
    on conflict (user_id, kind, id) do update
      set data = excluded.data, updated_at = excluded.updated_at, server_at = clock_timestamp()
      where t.updated_at < excluded.updated_at;
  end loop;
end;
$$;

grant execute on function public.nota_yaz(jsonb) to authenticated;

-- E-posta şablonu: Authentication → Email Templates → "Magic Link" içine {{ .Token }} ekleyin;
-- uygulama bağlantı yerine 6 haneli kodla giriş yapar (ana ekran uygulamasından çıkmadan).
