from __future__ import annotations

import csv
import hashlib
from pathlib import Path

import psycopg
import pytest

import local_postgres


@pytest.fixture(scope="session")
def server(tmp_path_factory):
    with local_postgres.running(tmp_path_factory.mktemp("postgres")) as conninfo:
        local_postgres.apply_schema(conninfo, "postgres")
        yield conninfo


@pytest.fixture
def db(server):
    """マイグレーションだけを適用した DB への、所有者（postgres）での接続。テストごとに作り直す。"""
    with psycopg.connect(server, user=local_postgres.SUPERUSER, autocommit=True) as admin:
        admin.execute("drop database if exists test with (force)")
        admin.execute("create database test template postgres owner postgres")
    with psycopg.connect(server, dbname="test", user="postgres", autocommit=True) as conn:
        yield conn


@pytest.fixture
def make_csv(tmp_path: Path):
    """(店名, 住所, 緯度, 経度, 信頼度) の並びから、取り込みに使う CSV と記録を作る。"""

    def make(rows, release="2026-01-01.0"):
        path = tmp_path / f"{release}.csv"
        with path.open("w", encoding="utf-8", newline="") as f:
            csv.writer(f, lineterminator="\n").writerows(
                (f"00000000-0000-0000-0000-{i:012d}", *row) for i, row in enumerate(rows, 1)
            )
        sha256 = hashlib.sha256(path.read_bytes()).hexdigest()
        return {"release": release, "rows": len(rows), "csv_sha256": sha256}, path

    return make
