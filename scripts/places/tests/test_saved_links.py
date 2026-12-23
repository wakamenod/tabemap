"""保存したリンク（saved_links）の権限、RLS、重複、検証。候補のデータとは関係ないが、
マイグレーションを適用した一時的な PostgreSQL がここにあるので、一緒に確かめる。"""

from uuid import uuid4

import psycopg
import pytest

from common import REPO

MIGRATION = REPO / "supabase/migrations/20261223120000_add_saved_links.sql"
URL = "https://www.instagram.com/p/EXAMPLE/"


class User:
    """ログイン中の利用者として SQL を実行する。"""

    def __init__(self, db):
        self.db = db
        self.id = uuid4()
        db.execute("insert into auth.users values (%s)", [self.id])

    def run(self, sql, *params, role="authenticated"):
        with self.db.transaction():
            self.db.execute(f"set local role {role}")
            self.db.execute("select set_config('request.jwt.claim.sub', %s, true)", [str(self.id)])
            cursor = self.db.execute(sql, params)
            return cursor.fetchall() if cursor.description else cursor.rowcount

    def add_restaurant(self):
        return self.run("insert into restaurants (name) values ('店') returning id")[0][0]

    def add_link(self, restaurant=None, url=URL):
        return self.run(
            "insert into saved_links (restaurant_id, url) values (%s, %s) returning id",
            restaurant, url,
        )[0][0]

    def links(self):
        return self.run("select restaurant_id, url from saved_links order by created_at, id")


@pytest.fixture
def alice(db):
    return User(db)


@pytest.fixture
def bob(db):
    return User(db)


def test_only_owner_can_use(alice, bob):
    link = alice.add_link()
    assert bob.links() == []
    assert bob.run("update saved_links set url = 'https://example.com/' where id = %s", link) == 0
    assert bob.run("delete from saved_links where id = %s", link) == 0
    assert alice.links() == [(None, URL)]
    # 他人のものとして追加することも、他人に付け替えることもできない
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        bob.run("insert into saved_links (user_id, url) values (%s, %s)", alice.id, URL)
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        alice.run("update saved_links set user_id = %s", bob.id)
    # 他人のリンクの id で upsert しても、上書きできない
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        bob.run(
            "insert into saved_links (id, url) values (%s, 'https://example.com/')"
            " on conflict (id) do update set url = excluded.url", link,
        )


def test_privileges(alice, db):
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        alice.run("select * from saved_links", role="anon")
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        alice.run("truncate saved_links")
    assert db.execute(
        "select relrowsecurity from pg_class where oid = 'public.saved_links'::regclass"
    ).fetchone() == (True,)


def test_cannot_attach_to_others_restaurant(alice, bob):
    theirs = alice.add_restaurant()
    with pytest.raises(psycopg.errors.ForeignKeyViolation):
        bob.add_link(theirs)
    link = bob.add_link()
    with pytest.raises(psycopg.errors.ForeignKeyViolation):
        bob.run("update saved_links set restaurant_id = %s where id = %s", theirs, link)


def test_duplicates(alice, bob):
    first, second = alice.add_restaurant(), alice.add_restaurant()
    for restaurant in (None, first):
        alice.add_link(restaurant)
        with pytest.raises(psycopg.errors.UniqueViolation):
            alice.add_link(restaurant)
    alice.add_link(second)
    bob.add_link()
    assert len(alice.links()) == 3


def test_attach_pending_link_twice(alice):
    """「あとで登録」からの登録。応答が届かず送り直しても 1 件のまま。"""
    link, restaurant = alice.add_link(), alice.add_restaurant()
    for _ in range(2):
        alice.run(
            "insert into saved_links (id, restaurant_id, url) values (%s, %s, %s)"
            " on conflict (id) do update"
            " set restaurant_id = excluded.restaurant_id, url = excluded.url",
            link, restaurant, URL,
        )
    assert alice.links() == [(restaurant, URL)]


@pytest.mark.parametrize("url", [
    "javascript:alert(1)", "ftp://example.com/", "tabemap://x", "https://", "",
    "https://example.com/a b", "https://example.com/\nhttps://example.com/",
    "https://example.com/" + "a" * 2029, "https://example.com/" + "あ" * 700,
])
def test_rejects_bad_url(alice, url):
    with pytest.raises(psycopg.errors.CheckViolation):
        alice.add_link(url=url)


def test_accepts_longest_url(alice):
    # 索引に入る大きさの上限も超えないこと。圧縮が効かない、ばらばらの文字で確かめる
    url = ("https://example.com/" + "".join(uuid4().hex for _ in range(64)))[:2048]
    alice.add_link(alice.add_restaurant(), url)
    assert len(alice.links()[0][1]) == 2048


def test_deleting_restaurant_removes_only_its_links(alice):
    first, second = alice.add_restaurant(), alice.add_restaurant()
    for restaurant in (None, first, second):
        alice.add_link(restaurant)
    alice.run("delete from restaurants where id = %s", first)
    assert {r for r, _ in alice.links()} == {None, second}


def test_deleting_user_removes_links(alice, db):
    alice.add_link(alice.add_restaurant())
    alice.add_link()
    db.execute("delete from auth.users where id = %s", [alice.id])
    assert db.execute("select count(*) from saved_links").fetchone() == (0,)


def test_migration_on_existing_data(alice, bob, db):
    """既にお店や写真がある DB に、後から適用できる。"""
    db.execute("drop table saved_links")
    db.execute("alter table restaurants drop constraint restaurants_id_user_id_key")
    ids = [user.add_restaurant() for user in (alice, alice, bob)]
    alice.run("insert into restaurant_photos (restaurant_id) values (%s)", ids[0])
    before = db.execute("select * from restaurants order by id").fetchall()

    with db.transaction():
        db.execute(MIGRATION.read_text(encoding="utf-8"))

    assert db.execute("select * from restaurants order by id").fetchall() == before
    alice.add_link(ids[0])
    with pytest.raises(psycopg.errors.ForeignKeyViolation):
        alice.add_link(ids[2])
