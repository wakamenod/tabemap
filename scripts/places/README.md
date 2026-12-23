# お店の候補データの取り込み

店名の検索（`public.search_places`）で使う、日本の飲食店データを作って Supabase の DB に入れる。
Overture Maps の places と日本郵便の郵便番号データを使う。2〜3 か月ごとに、手元で実行する。

## 必要なもの

- [uv](https://docs.astral.sh/uv/)。Python とライブラリは、初回に uv が用意する。psql や Docker は使わない。
- `supabase/migrations/` の適用が済んだ Supabase プロジェクト（`load` だけ）
- 空きディスク 1GB ほど

## 手順

### 1. 取得と整理

```bash
npm run places:build
```

最新の版を取得し、`.places-data/<版>/places.csv`（約 130MB）を作る。DB には触れない。
手元では 1 分半かかった。件数が前回から 10% を超えて変わったときや、Overture の列が変わったときは止まる。

### 2. DB への反映

```bash
npm run places:load
```

次の順に聞かれる。

1. **接続文字列**: ダッシュボードの Connect → Session pooler の文字列を、`[YOUR-PASSWORD]` のまま貼る。
   無料プランの直接接続は IPv6 だけなので、IPv4 で使える Session pooler（ポート 5432）を使う。
   Transaction pooler（ポート 6543）は、時間制限を外せないので使えない。
2. **DB のパスワード**: 画面には出ない。どこにも保存しない。
3. **確認**: 接続先、件数、容量の見込みを見て、よければ `yes` と入力する。

毎回貼るのが面倒なら、接続文字列を環境変数 `PLACES_DB_URL` に入れておく。パスワード入りの文字列は受け付けない。

すべてを 1 つのトランザクションで行うので、途中で失敗したり止めたりしても、今のデータが残る。
終わるまで検索は今のデータで動き続ける。

**サーバー証明書**: ダッシュボードの Database Settings → SSL Configuration から証明書をダウンロードし、
`.places-data/supabase-ca.crt` に置くと、接続先が本物かも確かめる。置かない場合も通信は暗号化される。

### 3. 出典の確認

```bash
npm run places:sources
```

取り込んだ版の出典、ライセンス、件数を JSON で出す。アプリの「データの出典」画面
（`src/features/data-sources/data-sources.ts`）と、リポジトリの README の版と出典がこれと違っていたら直す。

## 確かめ方

ダッシュボードの SQL Editor で実行する。

```sql
-- 件数と版
select count(*), obj_description('catalog.places'::regclass) from catalog.places;
-- 検索
select name, address from public.search_places('天水 那須');
-- DB 全体の容量
select pg_size_pretty(pg_database_size(current_database()));
```

## 戻し方

`.places-data/` に前の版が残っていれば、それを入れ直す。

```bash
npm run places:load -- --release 2026-12-16.0
```

候補を出さないようにするだけなら、SQL Editor で `truncate catalog.places;` を実行する。検索は 0 件を返す。

`.places-data/` の古い版は、直前の 1 つを残して消してよい。Overture の古い版は 60 日ほどで消え、取得し直せない。

## テスト

```bash
npm run places:test
```

一時ディレクトリに PostgreSQL 17 を取ってきて動かし、終わると止める。Supabase には接続しない。
実行ファイルが手元にあるときは、`PLACES_TEST_PG_BIN` で `initdb` と `postgres` のあるフォルダを渡せる。

## 加工の内容

- 閉店と明記された店と、店名が記号だけの行を除く。
- 近くにある同じ店名の行をまとめる（規則は `clean.py`）。
- 住所の重なりを除き、都道府県を補い、ローマ字の町名を郵便番号データで漢字に直す（規則は `address.py`）。
- 信頼度の低い行も残し、検索の並び順だけに使う。
