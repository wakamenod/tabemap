"""テスト用の PostgreSQL を、一時ディレクトリで動かす。"""

from __future__ import annotations

import os
import platform
import socket
import subprocess
import time
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

import psycopg

from common import REPO

# PostgreSQL 17 の実行ファイルだけが入った npm のパッケージ。
PACKAGE = "@embedded-postgres/{platform}@17.12.0-beta.19"
SUPERUSER = "supabase_admin"


def postgres_bin(directory: Path) -> Path:
    """initdb と postgres のある場所。PLACES_TEST_PG_BIN がなければ directory に取ってくる。"""
    if given := os.environ.get("PLACES_TEST_PG_BIN"):
        return Path(given)
    machine = {"x86_64": "x64", "aarch64": "arm64"}.get(platform.machine(), platform.machine())
    name = f"{platform.system().lower()}-{machine}"
    subprocess.run(
        ["npm", "install", "--prefix", str(directory), "--no-audit", "--no-fund",
         "--ignore-scripts", PACKAGE.format(platform=name)],
        check=True, stdout=subprocess.DEVNULL,
    )
    return directory / "node_modules/@embedded-postgres" / name / "native/bin"


def apply_schema(conninfo: str, dbname: str) -> None:
    """空の DB に、Supabase の代わりのロールなどとマイグレーションを入れる。"""
    with psycopg.connect(conninfo, dbname=dbname, user=SUPERUSER, autocommit=True) as conn:
        conn.execute((Path(__file__).parent / "supabase_stub.sql").read_text(encoding="utf-8"))
    with psycopg.connect(conninfo, dbname=dbname, user="postgres") as conn:
        for path in sorted((REPO / "supabase/migrations").glob("*.sql")):
            conn.execute(path.read_text(encoding="utf-8"))


@contextmanager
def running(directory: Path) -> Iterator[str]:
    """サーバーを起動し、接続情報を渡す。抜けると止める。"""
    pg_bin = postgres_bin(directory / "npm")
    data = directory / "data"
    subprocess.run(
        [pg_bin / "initdb", "-D", data, "-U", SUPERUSER, "-A", "trust", "-E", "UTF8",
         "--locale=en_US.UTF-8"],
        check=True, stdout=subprocess.DEVNULL,
    )
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    with (directory / "postgres.log").open("w") as log:
        server = subprocess.Popen(
            [pg_bin / "postgres", "-D", data, "-p", str(port),
             "-c", "listen_addresses=127.0.0.1", "-c", "unix_socket_directories="],
            stdout=log, stderr=log,
        )
    try:
        conninfo = f"host=127.0.0.1 port={port} dbname=postgres"
        for _ in range(100):
            try:
                psycopg.connect(conninfo, user=SUPERUSER).close()
                break
            except psycopg.OperationalError:
                if server.poll() is not None:
                    raise RuntimeError((directory / "postgres.log").read_text()) from None
                time.sleep(0.1)
        yield conninfo
    finally:
        server.terminate()
        server.wait(timeout=30)
