-- お店の候補検索。
--
-- 店名を入力すると候補を出し、選ぶと住所と位置が入るようにするための、日本の飲食店の
-- データ（約 103 万件）と検索の関数。データは scripts/places のコマンドで取り込む。
-- 取り込む前は表が空で、検索は 0 件を返す。
--
-- 守り方:
--   - 表は Data API に公開しないスキーマ catalog に置き、アプリのロールには権限を付けない。
--   - アプリが使えるのは public.search_places だけ。ログイン済みの人だけが実行できる。

create schema catalog;

-- Data API から見えないことに頼らず、権限でも閉じておく。
revoke all on schema catalog from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 文字の揺れをそろえる関数
-- ---------------------------------------------------------------------------
-- 取り込む側と検索する側で同じ関数を使う。変えると、表の name_key と索引が古い規則の
-- ままになるので、データを取り込み直すこと。
--
-- 文字の大小や種類の判定は DB の照合順序によって変わりうるので、PostgreSQL 17 に
-- 組み込みの pg_c_utf8 を指定し、どの環境でも同じ結果になるようにする。

-- 小文字にし、カタカナをひらがなに、ハイフン類を長音にそろえる。NFKC の後に使う。
--
-- 検索では住所の 1 行ごとに呼ぶ。PostgreSQL が呼び出し元の SQL に展開できるように、
-- この関数だけは SQL で書き、search_path を固定しない（固定すると展開されず遅くなる）。
-- 使っているのは、search_path によらず最初に探される pg_catalog の関数だけ。
create function catalog.fold(t text)
returns text
language sql
immutable strict parallel safe
as $$
  select translate(
    lower(t collate pg_catalog.pg_c_utf8),
    'ァアィイゥウェエォオカガキギクグケゲコゴサザシジスズセゼソゾタダチヂッツヅテデトド'
      'ナニヌネノハバパヒビピフブプヘベペホボポマミムメモャヤュユョヨラリルレロヮワヰヱヲンヴヵヶゖ'
      '‐‑‒–—―−',
    'ぁあぃいぅうぇえぉおかがきぎくぐけげこごさざしじすずせぜそぞただちぢっつづてでとど'
      'なにぬねのはばぱひびぴふぶぷへべぺほぼぽまみむめもゃやゅゆょよらりるれろゎわゐゑをんゔかけけ'
      'ーーーーーーー'
  )
$$;

-- 店名の比較に使う形。NFKC でそろえて fold し、文字と数字と長音以外を除く。
create function catalog.name_key(t text)
returns text
language plpgsql
immutable strict parallel safe
set search_path = ''
as $$
begin
  return regexp_replace(
    catalog.fold(normalize(t, NFKC)) collate pg_catalog.pg_c_utf8, '[^[:alnum:]ー]+', '', 'g'
  );
end;
$$;

-- 2 文字ずつに区切る（いちらん → いち, ちら, らん）。1 文字ならその 1 文字だけ。
-- 店名は 2 文字のものが多く、3 文字単位の pg_trgm では部分一致に索引が効かない。
--
-- plpgsql で書くこと。SQL 関数で書いた試作では、メモリ 512MB の環境で索引を作る途中に
-- PostgreSQL が落ちた。
create function catalog.bigrams(t text)
returns text[]
language plpgsql
immutable strict parallel safe
set search_path = ''
as $$
declare
  result text[] := '{}';
begin
  for i in 1..greatest(length(t) - 1, 1) loop
    result := result || substr(t, i, 2);
  end loop;
  return result;
end;
$$;

-- ---------------------------------------------------------------------------
-- 表
-- ---------------------------------------------------------------------------

-- 取り込みのコマンドは、この表と同じ形の places_next を作って名前を入れ替える。
-- 列や索引を変えたら scripts/places も確かめること。
create table catalog.places (
  -- Overture の id。重複がないことは取り込みで確かめる。id では検索しないので、
  -- 約 40MB になる主キーの索引は作らない。
  id uuid not null,
  name text not null,
  -- 都道府県から番地までをつないだもの。NFKC でそろえた値を入れる。分からなければ空文字。
  address text not null,
  -- 誤差は 1m ほど。容量を抑えるため double precision にはしない。
  lat real not null,
  lng real not null,
  -- 元データの信頼度を 0〜100 にしたもの。並び順だけに使う。
  confidence smallint not null,
  name_key text not null generated always as (catalog.name_key(name)) stored
);

-- 文字コード順で比べる "C" にすると、索引を作るのが 10 倍ほど速く（手元で 26 秒 → 3 秒）、
-- OS の更新で並び順が変わって索引が壊れることもない。検索の側にも同じ指定が要る。
create index places_name_key_bigrams_idx on catalog.places
  using gin (catalog.bigrams(name_key) collate "C");

-- ポリシーは作らない。万一ロールに権限が付いても、1 行も見えない。
alter table catalog.places enable row level security;
revoke all on catalog.places from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 検索
-- ---------------------------------------------------------------------------

-- 検索の本体。取り込みのコマンドが、入れ替える前の表でも同じ検索を試せるように、
-- 表の名前を引数にしてある。アプリからは下の search_places を通して使う。
create function catalog.search_in(
  target text,
  q text,
  near_lat double precision,
  near_lng double precision,
  lim int
)
returns table (id uuid, name text, address text, lat real, lng real)
language plpgsql
stable
set search_path = ''
as $$
declare
  word text;
  word_key text;
  word_in_name text;
  word_found text;
  keys text[] := '{}';
  -- どれかの語が店名にある（索引が効く条件）
  any_in_name text[] := '{}';
  -- すべての語が、店名か住所にある
  all_found text[] := '{}';
begin
  -- 長すぎる入力は先頭だけを使う。空白で区切った語は、重複を除いて 4 つまで。
  foreach word in array regexp_split_to_array(normalize(left(coalesce(q, ''), 100), NFKC), '\s+') loop
    word_key := catalog.name_key(word);
    continue when word_key = '' or word_key = any (keys);
    keys := keys || word_key;

    -- LIKE を使わないので、% や _ が特別な意味を持つことはない。
    word_in_name := format('strpos(p.name_key, %L) > 0', word_key);
    any_in_name := any_in_name || format(
      '(catalog.bigrams(p.name_key) collate "C" @> %L::text[] and %s)',
      catalog.bigrams(word_key),
      -- 1 文字の部分一致は多すぎて役に立たないので、完全一致だけにする。
      case when length(word_key) = 1 then format('p.name_key = %L', word_key) else word_in_name end
    );
    word_found := format('%s or strpos(catalog.fold(p.address), %L) > 0', word_in_name, word_key);
    -- 住所は記号を除いていないので、「1-2」のような語は元の形でも探す。
    if catalog.fold(word) <> word_key then
      word_found := format(
        '%s or strpos(catalog.fold(p.address), %L) > 0', word_found, catalog.fold(word)
      );
    end if;
    all_found := all_found || format('(%s)', word_found);
    exit when cardinality(keys) = 4;
  end loop;

  if cardinality(keys) = 0 then
    return;
  end if;

  -- 位置が片方だけ、または範囲外なら、位置なしとして扱う（NaN も範囲外になる）。
  if (near_lat between -90 and 90 and near_lng between -180 and 180) is not true then
    near_lat := null;
    near_lng := null;
  end if;

  -- 並べ替える前の候補を 5,000 件までにして、「カフェ」のような語でも時間を抑える。
  -- 最も多いチェーンでも 3,500 件ほどなので、店名の検索では欠けない。
  return query execute format(
    $query$
      select c.id, c.name, c.address, c.lat, c.lng
      from (
        select p.* from catalog.%I p where (%s) and (%s) limit 5000
      ) c
      cross join lateral (
        select
          case
            when c.name_key = $1 or c.name_key = any ($2) then 0
            when exists (select 1 from unnest($2) k where starts_with(c.name_key, k)) then 1
            else 2
          end as match_rank,
          -- 近い所の並び順にだけ使うので、緯度経度の差から求めた概算でよい。
          111.32 * sqrt(
            power(c.lat - $3, 2) + power((c.lng - $4) * cos(radians($3)), 2)
          ) as km
      ) s
      order by
        s.match_rank * 1.2 + coalesce(ln(1 + s.km), 0) - c.confidence / 100.0,
        length(c.name_key),
        c.id
      limit $5
    $query$,
    target, array_to_string(any_in_name, ' or '), array_to_string(all_found, ' and ')
  )
  using
    array_to_string(keys, ''), keys, near_lat, near_lng,
    least(greatest(coalesce(lim, 10), 1), 20);
end;
$$;

-- アプリが rpc で呼ぶ検索。
--
--   q                  : 店名。空白で区切って地名を足せる（天水 那須）
--   near_lat, near_lng : 近い順に並べるための位置。約 1km に丸めて送ること。省略できる
--   lim                : 返す件数。1〜20
--
-- 距離は返さない。丸めた位置から求めると 1km ほどずれるので、必要なら、アプリが端末の
-- 正確な位置と lat / lng から計算する。
--
-- SECURITY DEFINER にして、表の権限を持たない利用者の代わりに、関数の所有者の権限で読む。
create function public.search_places(
  q text,
  near_lat double precision default null,
  near_lng double precision default null,
  lim int default 10
)
returns table (id uuid, name text, address text, lat real, lng real)
language plpgsql
stable
security definer
set search_path = ''
rows 10
as $$
begin
  return query select * from catalog.search_in('places', q, near_lat, near_lng, lim);
end;
$$;

-- 関数は、作った時点で誰でも実行できる。いったん全部外し、必要なものだけ付ける。
revoke execute on all functions in schema catalog
  from public, anon, authenticated, service_role;
revoke execute on function
  public.search_places(text, double precision, double precision, int)
  from public, anon, authenticated, service_role;
grant execute on function
  public.search_places(text, double precision, double precision, int)
  to authenticated;

-- ---------------------------------------------------------------------------
-- 選んだ候補の記録
-- ---------------------------------------------------------------------------

-- 手入力のお店は NULL。catalog.places は版ごとに入れ替わり、id が消えることもあるので、
-- 外部キーにはしない。店名や住所は選んだ時点の値を写し、後から自動では書き換えない。
alter table public.restaurants add column overture_id uuid;
