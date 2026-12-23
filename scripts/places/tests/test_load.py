"""取り込みと入れ替え。"""

import threading

import psycopg
import pytest

import load
from common import PlacesError
from load import SearchCheck, parse_url, table_shape

OLD = [("古い店", "東京都", 35.0, 139.0, 50)]
NEW = [("新しい店", "東京都渋谷区", 35.0, 139.0, 50), ('改行"と,店', "", 35.0, 139.0, 0)]
CHECKS = [SearchCheck("新しい店", lambda r: r[0][0] == "新しい店")]


def names(db):
    return {r[0] for r in db.execute("select name from catalog.places")}


@pytest.fixture
def loaded(db, make_csv):
    load.check_ready(db)
    load.load(db, *make_csv(OLD), checks=[])
    assert names(db) == {"古い店"}
    return db


def test_load_twice_keeps_shape(db, make_csv):
    before = table_shape(db, "places")
    assert any("rls t" in s for s in before) and any("index" in s for s in before)
    for rows in (OLD, NEW, NEW):
        load.load(db, *make_csv(rows), checks=[])
        assert names(db) == {r[0] for r in rows}
        assert table_shape(db, "places") == before
        load.check_ready(db)
    assert db.execute("select name from public.search_places('新しい')").fetchall() == [("新しい店",)]
    # 空の住所は NULL にならない
    assert db.execute("select count(*) from catalog.places where address = ''").fetchone()[0] == 1
    assert db.execute("select to_regclass('catalog.places_next')").fetchone()[0] is None


def fail_search(manifest, path):
    return manifest, path, [SearchCheck("古い店", lambda r: True)]


def wrong_count(manifest, path):
    return manifest | {"rows": 5}, path, CHECKS


def broken_row(manifest, path):
    path.write_text(path.read_text() + "not-a-uuid,店,住所,35,139,50\n")
    return manifest, path, CHECKS


@pytest.mark.parametrize("breaking", [fail_search, wrong_count, broken_row])
def test_failure_keeps_old_data(loaded, make_csv, breaking):
    before = table_shape(loaded, "places")
    with pytest.raises((PlacesError, psycopg.Error)):
        load.load(loaded, *breaking(*make_csv(NEW)))
    assert names(loaded) == {"古い店"}
    assert table_shape(loaded, "places") == before
    assert loaded.execute("select to_regclass('catalog.places_next')").fetchone()[0] is None
    # 直してからもう一度実行できる
    load.load(loaded, *make_csv(NEW), checks=CHECKS)


def test_changed_permission_stops_swap(loaded, make_csv):
    loaded.execute("alter table catalog.places set (fillfactor = 50)")
    with pytest.raises(PlacesError, match="fillfactor"):
        load.load(loaded, *make_csv(NEW), checks=CHECKS)
    assert names(loaded) == {"古い店"}


@pytest.mark.parametrize(
    "change",
    [
        "grant select on catalog.places to authenticated",
        "alter table catalog.places disable row level security",
        "grant execute on function public.search_places to anon",
        "revoke execute on function public.search_places from authenticated",
    ],
)
def test_not_ready_when_permission_is_wrong(db, change):
    load.check_ready(db)
    db.execute(change)
    with pytest.raises(PlacesError, match="権限"):
        load.check_ready(db)


def test_not_ready_without_migration(db):
    db.execute("drop schema catalog cascade")
    with pytest.raises(PlacesError, match="マイグレーション"):
        load.check_ready(db)


def test_swap_waits_for_running_search(loaded, server, make_csv, monkeypatch):
    waits = []
    with psycopg.connect(server, dbname="test", user="postgres") as reader:
        reader.execute("select 1 from catalog.places")

        def release(seconds):
            waits.append(seconds)
            reader.rollback()

        monkeypatch.setattr(load.time, "sleep", release)
        load.load(loaded, *make_csv(NEW), checks=CHECKS)
    assert len(waits) == 1
    assert names(loaded) == {r[0] for r in NEW}


def test_only_one_load_at_a_time(loaded, server, make_csv):
    with psycopg.connect(server, dbname="test", user="postgres") as other:
        other.execute("select pg_advisory_xact_lock(%s)", [load.ADVISORY_LOCK])
        with pytest.raises(PlacesError, match="ほかの取り込み"):
            load.load(loaded, *make_csv(NEW), checks=CHECKS)


def test_search_during_swap(loaded, server, make_csv):
    stop = threading.Event()
    failures, count = [], 0

    def keep_searching():
        nonlocal count
        with psycopg.connect(server, dbname="test", user="postgres", autocommit=True) as conn:
            while not stop.is_set():
                try:
                    rows = conn.execute("select name from public.search_places('店')").fetchall()
                    rows = rows or conn.execute(
                        "select name from public.search_places('しい店')"
                    ).fetchall()
                except psycopg.Error as e:
                    failures.append(str(e))
                count += 1

    thread = threading.Thread(target=keep_searching)
    thread.start()
    try:
        for _ in range(20):
            load.load(loaded, *make_csv(NEW), checks=CHECKS)
    finally:
        stop.set()
        thread.join()
    assert failures == [] and count > 0


# ---------------------------------------------------------------------------
# 接続
# ---------------------------------------------------------------------------

POOLER = "aws-0-ap-northeast-1.pooler.supabase.com"


def test_parse_url():
    target = parse_url(f" postgresql://postgres.abc:[YOUR-PASSWORD]@{POOLER}:5432/postgres\n")
    assert (target.host, target.port, target.user) == (POOLER, 5432, "postgres.abc")
    assert parse_url(f"postgresql://postgres.abc@{POOLER}/postgres").port == 5432
    direct = parse_url("postgresql://postgres:[YOUR-PASSWORD]@db.abc.supabase.co:5432/postgres")
    assert (direct.host, direct.user) == ("db.abc.supabase.co", "postgres")
    assert parse_url("postgresql://postgres@localhost:5555/postgres").is_local


@pytest.mark.parametrize(
    ("url", "message"),
    [
        (f"postgresql://postgres.abc:hunter2@{POOLER}:5432/postgres", "パスワードが入っています"),
        ("postgresql://postgres:hunter2@db.abc.supabase.co/postgres", "パスワードが入っています"),
        (f"postgresql://postgres.abc:hun@ter2@{POOLER}:5432/postgres", "パスワードが入っています"),
        (f"postgresql://postgres.abc:[YOUR-PASSWORD]@{POOLER}:6543/postgres", "6543"),
        ("postgresql://postgres@pooler.supabase.com.example.com/postgres", "ホストではありません"),
        ("https://abc.supabase.co", "読めませんでした"),
        ("", "読めませんでした"),
        ("postgresql://postgres:[YOUR-PASSWORD]@localhost:abc/postgres", "読めませんでした"),
    ],
)
def test_reject_url(url, message):
    with pytest.raises(PlacesError, match=message) as e:
        parse_url(url)
    assert "hunter2" not in str(e.value) and "ter2" not in str(e.value)
