"""検索の関数、権限、RLS。"""

import psycopg
import pytest

from common import name_key

SHIBUYA = (35.66, 139.70)
NASU = (37.02, 140.07)

ROWS = [
    ("天水", "栃木県那須郡那須町高久乙1-2", *NASU, 50),
    ("天水", "東京都渋谷区渋谷1-2-3", *SHIBUYA, 50),
    ("天水分店", "東京都渋谷区渋谷1-2-4", *SHIBUYA, 50),
    ("麺処 天水", "東京都渋谷区渋谷1-2-5", *SHIBUYA, 50),
    ("一蘭 渋谷店", "東京都渋谷区神南1-1", *SHIBUYA, 77),
    ("一蘭", "福岡県福岡市博多区中洲5-3", 33.59, 130.40, 77),
    ("スターバックス コーヒー", "東京都渋谷区宇田川町2-1", *SHIBUYA, 90),
    ("スターバックス コーヒー", "栃木県那須塩原市1-1", 36.96, 140.0, 90),
    ("匠", "東京都渋谷区渋谷9-9", *SHIBUYA, 50),
    ("鮨 匠", "東京都渋谷区渋谷9-8", *SHIBUYA, 50),
    ("Ｂａｒ 100%_\\'", "東京都渋谷区渋谷8-8", *SHIBUYA, 10),
    ("Bar 100", "", *SHIBUYA, 90),
    ("ヴィーナス・ヶ丘", "東京都渋谷区渋谷7-7", *SHIBUYA, 50),
]
ROWS += [(f"食堂{i}", "東京都渋谷区渋谷6-6", *SHIBUYA, 50) for i in range(30)]


@pytest.fixture
def places(db):
    db.cursor().executemany(
        "insert into catalog.places (id, name, address, lat, lng, confidence)"
        " values (gen_random_uuid(), %s, %s, %s, %s, %s)",
        ROWS,
    )
    return db


def search(db, *args, columns="name, address"):
    params = list(args) + [None] * (3 - len(args)) if len(args) < 4 else list(args)
    marks = "%s, %s, %s" + (", %s" if len(params) == 4 else "")
    casts = marks.replace("%s", "%s::text", 1)
    return db.execute(f"select {columns} from public.search_places({casts})", params).fetchall()


def test_empty_table_returns_nothing(db):
    assert search(db, "天水 那須", *NASU) == []


def test_name_and_area(places):
    assert search(places, "天水 那須") == [ROWS[0][:2]]
    assert search(places, "那須　天水") == [ROWS[0][:2]]
    # 語が 1 つも店名になければ出さない
    assert search(places, "渋谷区 神南") == []


def test_order(places):
    names = [r[0] for r in search(places, "天水", *SHIBUYA)]
    # 近い所では完全一致、前方一致、部分一致の順。遠い完全一致は最後
    assert names == ["天水", "天水分店", "麺処 天水", "天水"]
    assert search(places, "天水", *NASU)[0][1].startswith("栃木県")
    assert search(places, "一蘭 渋谷")[0][0] == "一蘭 渋谷店"


@pytest.mark.parametrize("q", ["すたーばっくす", "ｽﾀｰﾊﾞｯｸｽ", "スターバックス", "ＳＴＡ すたーばっくす"[4:]])
def test_spelling_variants(places, q):
    assert [r[1][:3] for r in search(places, q, *NASU)] == ["栃木県", "東京都"]


def test_single_character_is_exact(places):
    assert [r[0] for r in search(places, "匠")] == ["匠"]
    assert [r[0] for r in search(places, "匠 渋谷")] == ["匠"]


def test_address_with_symbols(places):
    assert [r[0] for r in search(places, "食堂1 渋谷6-6", *SHIBUYA)][0] == "食堂1"


@pytest.mark.parametrize("q", [None, "", "  　", "%", "_", "%%%", "\\", "'", "';--", "\n", "🍣"])
def test_nothing_to_search(places, q):
    assert search(places, q) == []


def test_special_characters_are_ignored(places):
    assert {r[0] for r in search(places, "100%")} == {"Ｂａｒ 100%_\\'", "Bar 100"}
    assert search(places, "天%水' or 1=1 --") == []
    assert search(places, "{天水} 那須") == [ROWS[0][:2]]


@pytest.mark.parametrize(
    "q", ["あ" * 1_000_000, "あ " * 100_000, "天水 " + "い " * 1000, "\ufdfa" * 500, "\u3099" * 500]
)
def test_long_input(places, q):
    search(places, q, *SHIBUYA)


def test_only_four_words_are_used(places):
    # 同じ語は 1 つに数える。5 つ目からは見ない。
    assert len(search(places, "天水 天水 天水 天水 那須")) == 1
    assert len(search(places, "天水 渋谷 東京都 1-2-3 存在しない地名")) == 1


@pytest.mark.parametrize(
    "point",
    [(None, None), (35.0, None), (None, 139.0), (91.0, 139.0), (35.0, 181.0), (-1e308, 1e308),
     (float("nan"), 139.0), (35.0, float("inf")), (90.0, 180.0)],
)
def test_strange_location(places, point):
    assert len(search(places, "天水", *point)) == 4


@pytest.mark.parametrize(
    ("lim", "n"), [(None, 10), (5, 5), (0, 1), (-5, 1), (20, 20), (21, 20), (2**31 - 1, 20)]
)
def test_limit(places, lim, n):
    assert len(search(places, "食堂", None, None, lim)) == n


def test_python_and_database_use_the_same_key(db):
    names = [r[0] for r in ROWS] + [
        "ァヴヵヶゖヰヱヲ", "カ\u3099キ", "Café ÉCOLE", "ＡＢＣ①㈱", "A-B‐C‑D–E—F―G−H－I～J〜K",
        "珈琲屋ー・々〆〇", "한국 식당", "İstanbul", "ß", "🍣寿司", "½カフェ", "²",
    ]
    for name in names:
        assert db.execute("select catalog.name_key(%s)", [name]).fetchone()[0] == name_key(name)


def test_uses_index(places):
    places.execute("set enable_seqscan = off")
    plan = places.execute(
        "explain select * from catalog.places"
        " where catalog.bigrams(name_key) collate \"C\" @> '{天水}'"
    ).fetchall()
    assert "places_name_key_bigrams_idx" in str(plan)


# ---------------------------------------------------------------------------
# 権限
# ---------------------------------------------------------------------------


def as_role(db, role, query):
    with db.transaction(force_rollback=True):
        db.execute(f"set local role {role}")
        return db.execute(query).fetchall()


def test_only_authenticated_can_search(places):
    query = "select * from public.search_places('天水')"
    assert len(as_role(places, "authenticated", query)) == 4
    for role in ("anon", "service_role"):
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            as_role(places, role, query)


@pytest.mark.parametrize("role", ["anon", "authenticated", "service_role"])
@pytest.mark.parametrize(
    "query",
    [
        "select * from catalog.places",
        "insert into catalog.places (id) values (gen_random_uuid()) returning 1",
        "delete from catalog.places returning 1",
        "select * from catalog.search_in('places', '天水', null, null, 5)",
        "select catalog.name_key('a')",
    ],
)
def test_catalog_is_closed(places, role, query):
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        as_role(places, role, query)


def test_rls_hides_rows_even_if_granted(places):
    places.execute("grant usage on schema catalog to authenticated")
    places.execute("grant select on catalog.places to authenticated")
    assert as_role(places, "authenticated", "select * from catalog.places") == []


def test_restaurants_are_still_protected(db):
    a, b = "00000000-0000-0000-0000-00000000000a", "00000000-0000-0000-0000-00000000000b"
    db.execute("insert into auth.users values (%s), (%s)", [a, b])
    db.execute("select set_config('request.jwt.claim.sub', %s, false)", [a])
    db.execute("set role authenticated")
    db.execute("insert into public.restaurants (name, overture_id) values ('一', gen_random_uuid())")
    db.execute("insert into public.restaurants (name) values ('二')")
    rows = db.execute("select overture_id is null from public.restaurants order by name").fetchall()
    assert rows == [(False,), (True,)]
    db.execute("select set_config('request.jwt.claim.sub', %s, false)", [b])
    assert db.execute("select * from public.restaurants").fetchall() == []
    assert db.execute("update public.restaurants set overture_id = null returning 1").fetchall() == []
    db.execute("reset role")
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        as_role(db, "anon", "select * from public.restaurants")
