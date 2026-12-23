"""整理した CSV を DB に入れ、検索を止めずに今の表と入れ替える。

すべてを 1 つのトランザクションで行う。途中で失敗したり、通信が切れたりしたときは
PostgreSQL が全部を取り消すので、今の表がそのまま残り、作りかけの表も残らない。
今の表をロックするのは、最後に名前を入れ替える一瞬だけ。
"""

from __future__ import annotations

import getpass
import os
import sys
import time
import warnings
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import unquote, urlsplit

import psycopg
from psycopg import sql

from clean import CSV_COLUMNS, check_count, file_sha256
from common import PlacesError, name_key

URL_ENV = "PLACES_DB_URL"
LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1"}
# 無料プランで使える DB の容量。
FREE_PLAN_MB = 500
# 1 件あたりの容量。表と索引を合わせた、手元での実測値。
BYTES_PER_ROW = 176
# 同時に 2 つ実行しないためのロックの番号。値に意味はない。
ADVISORY_LOCK = 7_203_151_126


# ---------------------------------------------------------------------------
# 接続
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class Target:
    host: str
    port: int
    user: str
    dbname: str

    @property
    def is_local(self) -> bool:
        return self.host in LOCAL_HOSTS


def parse_url(url: str) -> Target:
    """Supabase の Connect 画面にある接続文字列を読む。パスワードが入っていたら受け付けない。"""
    # 画面の文字列には [YOUR-PASSWORD] が入っている。角かっこは URL として読めないので先に外す。
    scheme, _, rest = url.strip().partition("://")
    credentials, at, address = rest.rpartition("@")
    user, _, password = credentials.partition(":")
    if password and not (password.startswith("[") and password.endswith("]")):
        raise PlacesError(
            "接続文字列にパスワードが入っています。履歴に残るので、パスワードを消して"
            "（[YOUR-PASSWORD] のままで）渡してください。パスワードは後で聞きます。"
        )
    try:
        parts = urlsplit(f"{scheme}://{user}{at}{address}")
        port = parts.port or 5432
    except ValueError:
        parts, port = None, 0
    if (
        parts is None
        or parts.scheme not in ("postgresql", "postgres")
        or not (parts.hostname and parts.username)
    ):
        raise PlacesError(
            "接続文字列を読めませんでした。postgresql://postgres.xxxx:[YOUR-PASSWORD]@…"
            ".pooler.supabase.com:5432/postgres の形で渡してください。"
        )
    target = Target(
        parts.hostname, port, unquote(parts.username), unquote(parts.path.lstrip("/")) or "postgres"
    )
    # 打ち間違えたホストにパスワードを送らないようにする。
    if not target.is_local and not target.host.endswith((".supabase.com", ".supabase.co")):
        raise PlacesError(f"Supabase のホストではありません: {target.host}")
    if port == 6543:
        raise PlacesError(
            "トランザクションプーラー（ポート 6543）では時間制限を外せません。"
            "Connect の画面で Session pooler（ポート 5432）の文字列を選んでください。"
        )
    return target


def ask_password() -> str:
    try:
        with warnings.catch_warnings():
            # 端末がないと getpass は画面に出る入力に切り替えるので、その前に止める。
            warnings.simplefilter("error", getpass.GetPassWarning)
            password = getpass.getpass("DB のパスワード（画面には出ません）: ")
    except (getpass.GetPassWarning, EOFError) as e:
        raise PlacesError("パスワードを安全に入力できる端末で実行してください。") from e
    if not password:
        raise PlacesError("パスワードが入力されませんでした。")
    return password


def connect(target: Target, password: str | None, ca_cert: Path) -> psycopg.Connection:
    # 環境変数で接続先などが変わると、画面に出した接続先と食い違うので外す。
    for name in [n for n in os.environ if n.startswith("PG")]:
        del os.environ[name]
    options: dict = {}
    if not target.is_local:
        options["sslmode"] = "require"
        if ca_cert.exists():
            options |= {"sslmode": "verify-full", "sslrootcert": str(ca_cert)}
    try:
        conn = psycopg.connect(
            host=target.host, port=target.port, user=target.user, dbname=target.dbname,
            password=password, connect_timeout=15, autocommit=True,
            application_name="places-import",
            # 索引を作る間は通信がないので、途中の機器に切られないようにする。
            keepalives=1, keepalives_idle=30, keepalives_interval=10, keepalives_count=6,
            **options,
        )
    except psycopg.OperationalError as e:
        raise PlacesError(f"接続できませんでした。\n  {str(e).strip()}") from e
    # Supabase の既定では 1 つの文が 2 分で打ち切られる。この接続の間だけ外す。
    conn.execute("set statement_timeout = 0")
    conn.execute("set idle_in_transaction_session_timeout = 0")
    conn.execute("set transaction_timeout = 0")
    conn.execute("set search_path = ''")
    return conn


# ---------------------------------------------------------------------------
# 表の形と権限
# ---------------------------------------------------------------------------

# 表の性質を 1 行ずつの文字列にする。入れ替える前後で同じになることを確かめるために使う。
_SHAPE = """
with t as (select * from pg_class where oid = %(table)s::regclass)
select 'owner ' || relowner::regrole from t
union all select format('persistence %%s', relpersistence) from t
union all select format('rls %%s force %%s', relrowsecurity, relforcerowsecurity) from t
union all select 'options ' || coalesce(reloptions::text, '') from t
union all select format('grant %%s to %%s grantable %%s', a.privilege_type,
    case when a.grantee = 0 then 'public' else a.grantee::regrole::text end, a.is_grantable)
  from t, aclexplode(coalesce(relacl, acldefault('r', relowner))) a
union all select format('column %%s %%s %%s notnull %%s generated %%s default %%s collation %%s '
    'storage %%s compression %%s grants %%s', a.attnum, a.attname, format_type(a.atttypid, a.atttypmod),
    a.attnotnull, a.attgenerated, pg_get_expr(d.adbin, d.adrelid), a.attcollation::regcollation,
    a.attstorage, a.attcompression, a.attacl)
  from t join pg_attribute a on a.attrelid = t.oid and a.attnum > 0 and not a.attisdropped
  left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
union all select 'index ' || pg_get_indexdef(i.indexrelid) || ' valid ' || i.indisvalid
  from t join pg_index i on i.indrelid = t.oid
union all select format('constraint %%s %%s', c.conname, pg_get_constraintdef(c.oid))
  from t join pg_constraint c on c.conrelid = t.oid
union all select format('policy %%s %%s %%s %%s %%s', p.polname, p.polcmd, p.polroles::regrole[],
    pg_get_expr(p.polqual, p.polrelid), pg_get_expr(p.polwithcheck, p.polrelid))
  from t join pg_policy p on p.polrelid = t.oid
union all select 'trigger ' || pg_get_triggerdef(g.oid)
  from t join pg_trigger g on g.tgrelid = t.oid and not g.tgisinternal
"""


def table_shape(conn: psycopg.Connection, table: str) -> list[str]:
    rows = conn.execute(_SHAPE, {"table": f"catalog.{table}"}).fetchall()
    return sorted(row[0].replace("places_next", "places") for row in rows)


def check_ready(conn: psycopg.Connection) -> None:
    """マイグレーションが適用されていて、表と関数が守られていることを確かめる。"""
    exists = conn.execute(
        "select to_regclass('catalog.places') is not null and to_regprocedure("
        "'public.search_places(text,double precision,double precision,integer)') is not null"
    ).fetchone()[0]
    if not exists:
        raise PlacesError("検索のマイグレーションがまだ適用されていません。先に適用してください。")
    if conn.execute("show transaction_read_only").fetchone()[0] == "on":
        raise PlacesError("DB が読み取り専用になっています。ディスクの使用量を確かめてください。")
    problems = [
        message
        for ok, message in conn.execute(
            """
            select c.relrowsecurity, 'catalog.places の RLS が無効です'
              from pg_class c where c.oid = 'catalog.places'::regclass
            union all
            select not exists (
                select 1 from pg_class c, aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) a
                where c.oid = 'catalog.places'::regclass and a.grantee <> c.relowner
              ), 'catalog.places に、所有者以外の権限が付いています'
            union all
            select coalesce(array_agg(a.grantee::regrole::text) = '{authenticated}', false),
                'search_places を実行できるロールが authenticated だけではありません'
              from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
              where p.oid = 'public.search_places(text,double precision,double precision,integer)'
                ::regprocedure and a.grantee <> p.proowner
            """
        ).fetchall()
        if not ok
    ]
    if problems:
        raise PlacesError("表や関数の権限が想定と違います。\n  " + "\n  ".join(problems))


# ---------------------------------------------------------------------------
# 検索の確認
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class SearchCheck:
    q: str
    # 結果の (店名, 住所) の並びが期待どおりか
    ok: Callable[[list[tuple[str, str]]], bool]


SEARCH_CHECKS = [
    SearchCheck("天水 那須", lambda r: name_key(r[0][0]) == "天水" and "那須" in r[0][1]),
    SearchCheck("一蘭 渋谷", lambda r: "一蘭" in r[0][0] and "渋谷" in r[0][1]),
    SearchCheck("マクドナルド 札幌", lambda r: len(r) == 5 and all("札幌" in n + a for n, a in r)),
    SearchCheck(
        "すたーばっくす", lambda r: len(r) == 5 and all("すたーばっくす" in name_key(n) for n, _ in r)
    ),
    SearchCheck("カフェ 渋谷", lambda r: len(r) == 5 and all("渋谷" in n + a for n, a in r)),
    SearchCheck("匠", lambda r: len(r) == 5 and all(name_key(n) == "匠" for n, _ in r)),
]


def check_search(conn: psycopg.Connection, table: str, checks: list[SearchCheck]) -> None:
    failed = []
    for check in checks:
        started = time.monotonic()
        rows = conn.execute(
            "select name, address from catalog.search_in(%s, %s, null, null, 5)", [table, check.q]
        ).fetchall()
        ms = (time.monotonic() - started) * 1000
        ok = bool(rows) and check.ok(rows)
        first = " ".join(rows[0]) if rows else "0 件"
        print(f"  {'○' if ok else '×'} {check.q}（{ms:.0f} ms）: {first}")
        if not ok:
            failed.append(check.q)
    if failed:
        raise PlacesError("検索の結果が期待と違います: " + "、".join(failed))


# ---------------------------------------------------------------------------
# 取り込み
# ---------------------------------------------------------------------------


def _copy_csv(conn: psycopg.Connection, csv_path: Path) -> None:
    total = csv_path.stat().st_size
    sent = 0
    show = sys.stdout.isatty()
    copy = sql.SQL(
        # 住所が空の行を NULL にしない。表は同じトランザクションで作ったので freeze が使え、
        # 後から自動の VACUUM が全行を書き直すのを避けられる。
        "copy catalog.places_next ({}) from stdin (format csv, freeze, force_not_null (address))"
    ).format(sql.SQL(", ").join(map(sql.Identifier, CSV_COLUMNS)))
    with conn.cursor().copy(copy) as stream, csv_path.open("rb") as f:
        while block := f.read(1 << 20):
            stream.write(block)
            sent += len(block)
            if show:
                print(f"\r  {sent / total:4.0%}", end="", flush=True)
    if show:
        print("\r", end="")


def _build_next(conn: psycopg.Connection, manifest: dict, csv_path: Path) -> list[tuple[str, str]]:
    """今の表と同じ形の places_next を作ってデータを入れ、（仮の索引名, 本来の名前）を返す。"""
    print("データを送っています…")
    # LIKE では権限と RLS が写らないので付け直す。写し漏れは後の比較で見つける。
    conn.execute("create table catalog.places_next (like catalog.places including all excluding indexes)")
    conn.execute("alter table catalog.places_next enable row level security")
    conn.execute(
        "revoke all on catalog.places_next from public, anon, authenticated, service_role"
    )
    _copy_csv(conn, csv_path)
    rows = conn.execute("select count(*) from catalog.places_next").fetchone()[0]
    if rows != manifest["rows"]:
        raise PlacesError(f"入った件数（{rows:,}）が CSV の件数（{manifest['rows']:,}）と違います。")

    # 索引は、今の表にあるものをそのまま写す。先に作ると取り込みが遅くなるので、後から作る。
    print("索引を作っています…")
    indexes = conn.execute(
        "select c.relname, pg_get_indexdef(c.oid) from pg_index i join pg_class c on c.oid = i.indexrelid"
        " where i.indrelid = 'catalog.places'::regclass order by 1"
    ).fetchall()
    renames = []
    for i, (name, definition) in enumerate(indexes):
        before = f"INDEX {name} ON catalog.places USING"
        if definition.count(before) != 1:
            raise PlacesError(f"索引の定義を写せません: {definition}")
        conn.execute(
            definition.replace(before, f"INDEX places_next_{i} ON catalog.places_next USING")
        )
        renames.append((f"places_next_{i}", name))
    conn.execute("analyze catalog.places_next")
    conn.execute(
        sql.SQL("comment on table catalog.places_next is {}").format(
            sql.Literal(f"Overture Maps places {manifest['release']} を整理したもの")
        )
    )
    return renames


def _swap(conn: psycopg.Connection, renames: list[tuple[str, str]], attempts: int = 10) -> None:
    """古い表を消し、新しい表の名前を変える。"""
    for attempt in range(1, attempts + 1):
        try:
            # 長い検索が終わるのを待つ間、後から来た検索も待たせてしまうので、待つ時間を限る。
            with conn.transaction():
                conn.execute("set local lock_timeout = '2s'")
                conn.execute("drop table catalog.places")
                conn.execute("alter table catalog.places_next rename to places")
                for temporary, name in renames:
                    conn.execute(
                        sql.SQL("alter index catalog.{} rename to {}").format(
                            sql.Identifier(temporary), sql.Identifier(name)
                        )
                    )
            return
        except psycopg.errors.LockNotAvailable:
            print(f"  今の表が使われているため待っています（{attempt}/{attempts}）")
            time.sleep(1)
    raise PlacesError("今の表が使われ続けていて、入れ替えられませんでした。時間をおいて試してください。")


def load(
    conn: psycopg.Connection,
    manifest: dict,
    csv_path: Path,
    checks: list[SearchCheck] = SEARCH_CHECKS,
) -> None:
    with conn.transaction():
        # トランザクションが終わると自動で外れる。
        if not conn.execute("select pg_try_advisory_xact_lock(%s)", [ADVISORY_LOCK]).fetchone()[0]:
            raise PlacesError(
                "ほかの取り込みが動いています。直前に中断したときは、数分待ってから試してください。"
            )
        before = table_shape(conn, "places")
        renames = _build_next(conn, manifest, csv_path)
        print("新しい表で検索を確かめています…")
        check_search(conn, "places_next", checks)
        print("入れ替えています…")
        _swap(conn, renames)
        after = table_shape(conn, "places")
        if before != after:
            diff = sorted(set(before) ^ set(after))
            raise PlacesError("入れ替えると表の形や権限が変わります。\n  " + "\n  ".join(diff))


def _database_mb(conn: psycopg.Connection) -> tuple[float, float]:
    db, table = conn.execute(
        "select pg_database_size(current_database()), pg_total_relation_size('catalog.places')"
    ).fetchone()
    return db / 1e6, table / 1e6


def confirm(conn: psycopg.Connection, target: Target, manifest: dict, allow: bool) -> None:
    current = conn.execute("select count(*) from catalog.places").fetchone()[0]
    comment = conn.execute("select obj_description('catalog.places'::regclass)").fetchone()[0]
    db_mb, table_mb = _database_mb(conn)
    new_mb = manifest["rows"] * BYTES_PER_ROW / 1e6
    print(
        f"\n接続先: {target.host}:{target.port}\n"
        f"  ユーザー {target.user} / DB {target.dbname}\n"
        f"今の表: {current:,} 件（{comment or '版の記録なし'}）\n"
        f"入れる表: {manifest['rows']:,} 件（Overture Maps places {manifest['release']}）\n"
        f"DB の容量: 今 {db_mb:.0f} MB → 入れ替え中 約 {db_mb + new_mb:.0f} MB"
        f" → 終わった後 約 {db_mb - table_mb + new_mb:.0f} MB（無料プランの上限 {FREE_PLAN_MB} MB）"
    )
    if current:
        check_count(manifest["rows"], current, "今の表", allow)
    if db_mb - table_mb + new_mb > FREE_PLAN_MB:
        raise PlacesError("終わった後の容量が無料プランの上限を超える見込みです。")
    if db_mb + new_mb > FREE_PLAN_MB:
        print(
            "注意: 入れ替えの間だけ上限を超える見込みです。上限は 1 日の平均で判定されますが、"
            "続ける前にダッシュボードで使用量を確かめてください。"
        )


def run(
    manifest: dict, csv_path: Path, *, ca_cert: Path, local: bool, allow_count_change: bool
) -> None:
    if not csv_path.exists() or file_sha256(csv_path) != manifest["csv_sha256"]:
        raise PlacesError("CSV が記録と違います。npm run places:build をやり直してください。")

    url = os.environ.get(URL_ENV) or input(
        "接続文字列（Supabase の Connect → Session pooler。[YOUR-PASSWORD] はそのまま）: "
    )
    target = parse_url(url)
    if local and not target.is_local:
        raise PlacesError("--local は手元の DB だけで使えます。")
    print(f"接続先: {target.host}:{target.port}（ユーザー {target.user}）")
    if not target.is_local:
        print(
            "サーバー証明書: 確かめる" if ca_cert.exists()
            else f"サーバー証明書: 確かめない（{ca_cert} がないため。README を参照）"
        )

    with connect(target, None if local else ask_password(), ca_cert) as conn:
        check_ready(conn)
        confirm(conn, target, manifest, allow_count_change)
        if not local and input("\nこの DB の表を入れ替えますか？ 続けるなら yes: ").strip() != "yes":
            raise PlacesError("入れ替えませんでした。DB は変わっていません。")
        started = time.monotonic()
        try:
            load(conn, manifest, csv_path)
        except psycopg.Error as e:
            raise PlacesError(
                "DB のエラーで止まりました。途中までの変更は取り消され、今の表が残ります。\n  "
                + str(e).strip()
            ) from e
        db_mb, table_mb = _database_mb(conn)
        print(
            f"終わりました（{time.monotonic() - started:.0f} 秒）。{manifest['rows']:,} 件、"
            f"表と索引 {table_mb:.0f} MB、DB 全体 {db_mb:.0f} MB"
        )
