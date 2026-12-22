-- 食べマップの初期スキーマ。
--
-- アプリは Data API 経由で直接 DB を読み書きする。アプリに埋め込む公開キーは
-- 誰でも取り出せるので、データを守るのはこのファイルの GRANT と RLS になる。
--   GRANT: そのロールがテーブルに対して、どの操作をできるか
--   RLS  : そのうち、どの行を対象にできるか
-- 両方を通った操作だけが成功する。

-- ---------------------------------------------------------------------------
-- テーブル
-- ---------------------------------------------------------------------------

-- auth.users は Supabase が管理するテーブルなので列を足さず、
-- アプリ独自のユーザー情報は 1 対 1 の別テーブルに持つ。
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now()
);

create table public.restaurants (
  id uuid primary key default gen_random_uuid(),
  -- 既定値があるので、アプリは user_id を送らなくてよい。
  -- 他人の id を送ってきた場合は RLS の with check が弾く。
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  address text,
  lat double precision,
  lng double precision,
  google_place_id text,
  -- 未訪問は NULL。check は結果が NULL なら通るので、NULL を許す条件は書かなくてよい。
  rating smallint check (rating between 1 and 5),
  comment text,
  visited_at date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 画像本体は Cloudflare R2 に置き、DB にはその場所（キー）だけを持つ。
create table public.restaurant_photos (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  r2_key text,
  r2_thumb_key text,
  width int,
  height int,
  sort_order smallint not null default 0
);

-- 外部キーの列には自動ではインデックスが付かない。
-- RLS の判定、店ごとの写真の取得、親を消したときの cascade で使う。
create index restaurants_user_id_idx on public.restaurants (user_id);
create index restaurant_photos_restaurant_id_idx on public.restaurant_photos (restaurant_id);

-- ---------------------------------------------------------------------------
-- GRANT
-- ---------------------------------------------------------------------------

-- プロジェクトの設定によっては、新しいテーブルに広い権限が自動で付く。
-- どの設定でも同じ結果になるよう、いったん全部外してから必要な分だけ付ける。
-- （特に TRUNCATE は RLS の対象外なので、残しておくと全員分を消せてしまう）
revoke all on public.profiles, public.restaurants, public.restaurant_photos
  from public, anon, authenticated;

-- profiles の作成はサインアップ時のトリガ、削除は auth.users からの cascade に
-- 任せるので、アプリには参照と表示名の変更だけを許す。
grant select, update (display_name) on public.profiles to authenticated;
grant select, insert, update, delete on public.restaurants to authenticated;
grant select, insert, update, delete on public.restaurant_photos to authenticated;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.restaurants enable row level security;
alter table public.restaurant_photos enable row level security;

-- using      : 既存の行のうち、見える・変更できる行の条件
-- with check : 追加・変更した「後」の行が満たすべき条件
-- with check があるので、自分の行の user_id を他人に付け替えることもできない。
--
-- auth.uid() を (select ...) で包むと、行ごとではなくクエリごとに 1 回だけ評価される。

create policy "自分のプロフィールを参照できる" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()));

create policy "自分のプロフィールを変更できる" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy "自分のお店を読み書きできる" on public.restaurants
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- 写真は所有者の列を持たず、親のお店の所有者で判定する。
-- with check は変更後の restaurant_id で判定するので、他人のお店へは移せない。
create policy "自分のお店の写真を読み書きできる" on public.restaurant_photos
  for all to authenticated
  using (
    exists (
      select 1 from public.restaurants r
      where r.id = restaurant_photos.restaurant_id
        and r.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.restaurants r
      where r.id = restaurant_photos.restaurant_id
        and r.user_id = (select auth.uid())
    )
  );

-- ---------------------------------------------------------------------------
-- トリガ
-- ---------------------------------------------------------------------------
-- どの関数も search_path を空に固定し、名前はスキーマ付きで書く。
-- 呼び出し側が search_path を変えて、同名の別テーブルを参照させるのを防ぐため。

-- updated_at の自動更新
create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger restaurants_set_updated_at
  before update on public.restaurants
  for each row execute function public.set_updated_at();

-- 写真は 1 店 2 枚まで。
-- 呼び出したユーザーの権限のまま動く（SECURITY DEFINER ではない）ので、
-- 関数の中でも RLS が効き、他人のお店は「存在しない」のと同じに見える。
create function public.enforce_photo_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- 数える前に親のお店の行をロックする。ロックしないと、同時に来た 2 つの INSERT が
  -- どちらも「まだ 1 枚」と数えて 3 枚になりうる。後から来た側はここで待ち、
  -- 先の処理が確定した後の枚数を数える（既定の READ COMMITTED が前提）。
  perform 1 from public.restaurants
  where id = new.restaurant_id
  for no key update;

  if not found then
    raise exception 'お店が見つかりません' using errcode = 'foreign_key_violation';
  end if;

  -- 自分自身は数えない。2 枚あるお店の写真を upsert や同じお店への
  -- UPDATE で更新しても、3 枚目とは見なさないようにするため。
  if (
    select count(*) from public.restaurant_photos
    where restaurant_id = new.restaurant_id and id <> new.id
  ) >= 2 then
    raise exception '写真は1店につき2枚までです' using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

-- INSERT だけだと、別のお店に追加してから restaurant_id を変える方法で上限を超えられる。
create trigger restaurant_photos_enforce_limit
  before insert or update of restaurant_id on public.restaurant_photos
  for each row execute function public.enforce_photo_limit();

-- サインアップ時に profiles の行を作る。
-- auth.users に追加するのは Supabase Auth 用のロールで、profiles への権限がない。
-- そこで SECURITY DEFINER にして、関数の所有者の権限で実行する。
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 関数は、作った時点で誰でも実行できる（PUBLIC に EXECUTE が付く）。
-- トリガの発火に呼び出し側の EXECUTE 権限は要らないので、すべて外してよい。
revoke execute on function
  public.set_updated_at(), public.enforce_photo_limit(), public.handle_new_user()
  from public, anon, authenticated;

-- このマイグレーションより前に作られたユーザーにも profiles の行を用意する。
insert into public.profiles (id) select id from auth.users;
