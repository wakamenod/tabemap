"""Overture と日本郵便からデータを取得する。"""

from __future__ import annotations

import json
import time
import urllib.request
from pathlib import Path

import duckdb

from common import DATA_DIR, PlacesError

CATALOG_URL = "https://stac.overturemaps.org/catalog.json"
PLACES_PATH = "s3://overturemaps-us-west-2/release/{release}/theme=places/type=place/*"
POSTAL_URL = (
    "https://www.post.japanpost.jp/service/search/zipcode/download/utf/zip/utf_ken_all.zip"
)

# 使う列と、その型に含まれているはずの文字列。版によって列が変わることがある。
EXPECTED_COLUMNS = {
    "id": ("VARCHAR",),
    "bbox": ("xmin", "xmax", "ymin", "ymax"),
    "names": ("primary",),
    "addresses": ("freeform", "locality", "region", "postcode", "country", "[]"),
    "taxonomy": ("hierarchy",),
    "sources": ("dataset", "license", "[]"),
    "confidence": ("DOUBLE",),
}


def _get(url: str):
    request = urllib.request.Request(url, headers={"User-Agent": "places-import"})
    return urllib.request.urlopen(request, timeout=60)


def latest_release() -> str:
    with _get(CATALOG_URL) as res:
        latest = json.load(res).get("latest")
    if not isinstance(latest, str):
        raise PlacesError("Overture の最新の版が分かりませんでした。--release で指定してください。")
    return latest


def check_columns(columns: dict[str, str]) -> None:
    problems = [
        f"{name}: {columns.get(name, '列がない')}"
        for name, parts in EXPECTED_COLUMNS.items()
        if not all(part in columns.get(name, "") for part in parts)
    ]
    if problems:
        raise PlacesError("Overture の列が想定と違います。\n  " + "\n  ".join(problems))


def fetch_overture(release: str, dest: Path) -> None:
    """日本の飲食店だけを取り出して Parquet に保存する。"""
    if dest.exists():
        print(f"取得済みの Overture のデータを使います: {dest.name}")
        return
    print(f"Overture {release} から日本の飲食店を取得しています（1〜数分）…")
    started = time.monotonic()
    partial = dest.with_suffix(".partial")
    source = PLACES_PATH.format(release=release)
    with duckdb.connect() as db:
        db.execute("SET extension_directory = ?", [str(DATA_DIR / "duckdb-extensions")])
        db.execute("INSTALL httpfs; LOAD httpfs; SET s3_region = 'us-west-2'")
        try:
            described = db.execute("DESCRIBE SELECT * FROM read_parquet(?)", [source]).fetchall()
        except duckdb.IOException as e:
            raise PlacesError(
                f"Overture {release} を読めませんでした。公開から 60 日ほどで消えるので、"
                f"版と通信を確かめてください。\n  {e}"
            ) from e
        check_columns({row[0]: row[1] for row in described})
        db.execute(
            f"""
            COPY (
              SELECT
                id, names.primary AS name, confidence, sources,
                addresses[1].freeform AS freeform, addresses[1].locality AS locality,
                addresses[1].region AS region, addresses[1].postcode AS postcode,
                (bbox.ymin + bbox.ymax) / 2 AS lat, (bbox.xmin + bbox.xmax) / 2 AS lng
              FROM read_parquet('{source}')
              WHERE bbox.xmin > 122 AND bbox.xmax < 154.5 AND bbox.ymin > 20 AND bbox.ymax < 46
                AND addresses[1].country = 'JP' AND taxonomy.hierarchy[1] = 'food_and_drink'
            ) TO '{str(partial).replace("'", "''")}' (FORMAT parquet, COMPRESSION zstd)
            """
        )
    # 途中で止まったファイルを、次の実行で完成品と間違えないようにする。
    partial.rename(dest)
    print(f"  {time.monotonic() - started:.0f} 秒、{dest.stat().st_size / 1e6:.0f} MB")


def fetch_postal(dest: Path) -> None:
    if dest.exists():
        print(f"取得済みの郵便番号データを使います: {dest.name}")
        return
    print("日本郵便の郵便番号データを取得しています…")
    partial = dest.with_suffix(".partial")
    with _get(POSTAL_URL) as res:
        partial.write_bytes(res.read())
    partial.rename(dest)
