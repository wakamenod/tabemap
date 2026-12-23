-- 保存したリンク（Instagram の投稿、食べログのお店など）。
--
-- 共有メニューから届いたリンクを入れる。お店 1 件に複数のリンクを付けられる。
-- どのお店か分からないうちは restaurant_id を NULL にしておき（「あとで登録」）、
-- お店を登録したときに結び付ける。
--
-- 入れるのはリンクだけ。共有文に付いてくる店名や電話番号などは保存しない。

-- 下の複合の外部キーで参照するため。id だけで一意なので、今あるデータは必ず通る。
alter table public.restaurants
  add constraint restaurants_id_user_id_key unique (id, user_id);

create table public.saved_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- NULL は、まだお店になっていないリンク
  restaurant_id uuid,
  -- アプリでも同じ検証をしている（src/features/saved-links/shared-link.ts）。
  -- 開くときに javascript: などが動かないよう、http と https だけを許す。
  url text not null
    constraint saved_links_url_check
    check (octet_length(url) <= 2048 and url ~ '^https?://[^[:space:]]+$'),
  created_at timestamptz not null default now(),
  -- 外部キーの確認には RLS が効かない。user_id も一緒に参照することで、
  -- 他人のお店の id を知っていても結び付けられないようにする。
  constraint saved_links_restaurant_fkey foreign key (restaurant_id, user_id)
    references public.restaurants (id, user_id) on delete cascade,
  -- 同じお店の同じリンクは 1 件。nulls not distinct により、「あとで登録」の
  -- 同じリンクも 1 件になる。別のお店どうしなら、同じリンクを持てる。
  constraint saved_links_user_restaurant_url_key
    unique nulls not distinct (user_id, restaurant_id, url)
);

-- お店を消したときの cascade で使う
create index saved_links_restaurant_id_idx on public.saved_links (restaurant_id);

-- 権限と RLS の考え方は、最初のマイグレーションと同じ
revoke all on public.saved_links from public, anon, authenticated;
grant select, insert, update, delete on public.saved_links to authenticated;

alter table public.saved_links enable row level security;

create policy "自分のリンクを読み書きできる" on public.saved_links
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
