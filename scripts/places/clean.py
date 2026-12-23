"""取得したデータを整理し、DB に入れる CSV と、その記録（manifest.json）を作る。"""

from __future__ import annotations

import csv
import hashlib
import json
import math
import re
import time
import zipfile
from collections import Counter, defaultdict
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path

import duckdb

from address import PREFECTURES, PostalCodes, format_address, read_postal_codes
from common import PlacesError, name_key

# 2026-12-16.0 版の件数。前回の記録がないときは、これと比べる。
BASELINE_ROWS = 1_031_420
# 前回との差がこれを超えたら、元データか整理の規則がおかしいと見なして止める。
MAX_COUNT_CHANGE = 0.10

CSV_COLUMNS = ("id", "name", "address", "lat", "lng", "confidence")

# 店の情報ではなく、Overture が付けた値の出典。件数を数える「主な出典」からは外す。
OVERTURE_DATASETS = {"Overture", "Overture-signals"}
# 設計のときに確かめた出典とライセンス。これ以外が出たら知らせる。
KNOWN_SOURCES = {
    ("meta", "CDLA-Permissive-2.0"),
    ("Microsoft", "CDLA-Permissive-2.0"),
    ("Uberall", "CDLA-Permissive-2.0"),
    ("PinMeTo", "CDLA-Permissive-2.0"),
    ("Foursquare", "Apache-2.0"),
    ("AllThePlaces", "CC0-1.0"),
}


@dataclass
class Place:
    id: str
    name: str
    key: str
    prefecture: str
    city: str
    rest: str
    kind: str
    lat: float
    lng: float
    confidence: int
    source: str
    license: str

    @property
    def address(self) -> str:
        return self.prefecture + self.city + self.rest


def clean_text(s: str) -> str:
    """制御文字（改行や NUL を含む）と連続する空白を、1 つの空白にする。"""
    return re.sub(r"[\s\x00-\x1f\x7f]+", " ", s).strip()


# ---------------------------------------------------------------------------
# 住所
# ---------------------------------------------------------------------------


def fill_prefectures(places: list[Place]) -> int:
    """都道府県が分からない行を、近く（約 5km 四方）で最も多い都道府県で補う。"""

    def cell(p: Place) -> tuple[int, int]:
        return round(p.lat * 20), round(p.lng * 20)

    nearby: dict[tuple[int, int], Counter[str]] = defaultdict(Counter)
    for p in places:
        if p.prefecture:
            nearby[cell(p)][p.prefecture] += 1
    filled = 0
    for p in places:
        if not p.prefecture and cell(p) in nearby:
            # 同じ件数のときに実行ごとに変わらないよう、名前でも比べる。
            p.prefecture = max(nearby[cell(p)].items(), key=lambda x: (x[1], x[0]))[0]
            filled += 1
    return filled


# ---------------------------------------------------------------------------
# 重複
# ---------------------------------------------------------------------------


def lot_number(rest: str) -> str:
    """番地を比べるための形。2丁目12番4号 → 2-12-4"""
    s = re.sub("丁目|番地の?|番|号|−|－|ー", "-", rest)
    s = re.sub(r"-+", "-", re.sub("[^0-9-]", "", s)).strip("-")
    m = re.match(r"\d+(-\d+){0,2}", s)
    return m[0] if m else ""


def distance_m(a: Place, b: Place) -> float:
    x = (a.lng - b.lng) * math.cos(math.radians(a.lat))
    return 111_320 * math.hypot(a.lat - b.lat, x)


def is_duplicate(a: Place, b: Place) -> bool:
    """同じ店名（key）の 2 行が、同じ店と見なせるか。

    片方の店名がもう片方に含まれるだけの組は、別の店のことがあるので比べない。
    """
    d = distance_m(a, b)
    if d <= 30:
        return True
    lot_a, lot_b = lot_number(a.rest), lot_number(b.rest)
    if d <= 100:
        # 番地が食い違わない（片方にない、または片方が途中まで）。
        return lot_a.startswith(lot_b) or lot_b.startswith(lot_a)
    # 市区町村と番地が同じで、位置だけがずれている。
    return d <= 2000 and lot_a == lot_b and "-" in lot_a and a.city == b.city != ""


def duplicate_pairs(places: list[Place]) -> Iterable[tuple[int, int]]:
    by_key: dict[str, list[int]] = defaultdict(list)
    for i, p in enumerate(places):
        # 店名が記号だけの行は比べられない。
        if p.key:
            by_key[p.key].append(i)
    for same_name in by_key.values():
        same_name.sort(key=lambda i: places[i].lat)
        for n, i in enumerate(same_name):
            for j in same_name[n + 1 :]:
                # 緯度の順に並んでいるので、2km より離れたら、その先は見なくてよい。
                if places[j].lat - places[i].lat > 0.018:
                    break
                if is_duplicate(places[i], places[j]):
                    yield i, j


def merge_duplicates(places: list[Place]) -> list[Place]:
    """同じ店と見なせる行を 1 つにまとめる。"""
    parent = list(range(len(places)))

    def root(i: int) -> int:
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    for i, j in duplicate_pairs(places):
        parent[root(i)] = root(j)

    def quality(p: Place) -> tuple:
        # 番地のある読める住所、信頼度の順。最後の id は、何度実行しても同じ行を残すため。
        return (p.kind in ("日本語", "ローマ字→漢字"), p.rest != "", p.confidence, p.id)

    best: dict[int, Place] = {}
    for i, p in enumerate(places):
        r = root(i)
        if r not in best or quality(p) > quality(best[r]):
            best[r] = p
    return list(best.values())


# ---------------------------------------------------------------------------
# 全体
# ---------------------------------------------------------------------------


def main_source(sources: Iterable[dict]) -> tuple[str, str]:
    for s in sources or []:
        if s["dataset"] not in OVERTURE_DATASETS:
            return s["dataset"], s.get("license") or "不明"
    return "不明", "不明"


def clean_rows(rows: Iterable[tuple], postal_codes: PostalCodes) -> tuple[list[Place], dict]:
    """rows は id, name, confidence, sources, freeform, locality, region, postcode, lat, lng。"""
    places: list[Place] = []
    for id_, name, confidence, sources, freeform, locality, region, postcode, lat, lng in rows:
        name = clean_text(name or "")
        a = format_address(
            clean_text(freeform or ""), clean_text(locality or ""), region, postcode, postal_codes
        )
        source, license_ = main_source(sources)
        places.append(
            Place(
                str(id_), name, name_key(name), a.prefecture, a.city, a.rest, a.kind,
                lat, lng, round((confidence or 0) * 100), source, license_,
            )
        )
    fetched = len(places)
    filled = fill_prefectures(places)
    merged = merge_duplicates(places)

    def is_closed(p: Place) -> bool:
        return re.search("閉店|閉業", p.name) is not None

    kept = [p for p in merged if p.key and not is_closed(p)]
    # 店名の順に並べておくと、よく一緒に読まれる行が近くに集まり、検索が速くなる。
    kept.sort(key=lambda p: (p.key, p.id))
    return kept, {
        "取得した件数": fetched,
        "重複としてまとめた件数": fetched - len(merged),
        "店名に閉店・閉業があり除いた件数": sum(is_closed(p) for p in merged),
        "店名が記号だけで除いた件数": sum(not p.key and not is_closed(p) for p in merged),
        "整理後の件数": len(kept),
        "都道府県を近くの行から補った件数（整理前）": filled,
        "都道府県が分からない件数": sum(not p.prefecture for p in kept),
        "番地がない件数": sum(not p.rest for p in kept),
        "ローマ字の住所を漢字に直した件数": sum(p.kind == "ローマ字→漢字" for p in kept),
        "ローマ字の住所のまま残した件数": sum(p.kind == "ローマ字のまま" for p in kept),
    }


def check_count(rows: int, previous: int, what: str, allow: bool) -> None:
    change = (rows - previous) / previous
    print(f"{what}との差: {rows - previous:+,} 件（{change:+.1%}）")
    if abs(change) > MAX_COUNT_CHANGE and not allow:
        raise PlacesError(
            f"件数が{what}から {MAX_COUNT_CHANGE:.0%} を超えて変わりました。"
            "内容を確かめ、問題がなければ --allow-count-change を付けて実行してください。"
        )


def check_places(places: list[Place]) -> None:
    """DB に入れる前に、明らかにおかしいデータを見つける。"""
    problems = []
    if len({p.id for p in places}) != len(places):
        problems.append("id が重複しています")
    if not all(20 < p.lat < 46 and 122 < p.lng < 154.5 for p in places):
        problems.append("日本の範囲にない位置があります")
    if not all(0 <= p.confidence <= 100 for p in places):
        problems.append("信頼度が 0〜100 にありません")
    if missing := set(PREFECTURES) - {p.prefecture for p in places}:
        problems.append("1 件もない都道府県があります: " + "、".join(sorted(missing)))
    if sum(not p.prefecture for p in places) > len(places) * 0.01:
        problems.append("都道府県の分からない行が 1% を超えています")
    if sum(p.kind == "ローマ字のまま" for p in places) > len(places) * 0.03:
        problems.append("ローマ字のままの住所が 3% を超えています")
    if problems:
        raise PlacesError("整理した結果がおかしいため止めました。\n  " + "\n  ".join(problems))


def write_csv(places: list[Place], path: Path) -> str:
    """CSV を書き、SHA-256 を返す。"""
    with path.open("w", encoding="utf-8", newline="") as f:
        writer = csv.writer(f, lineterminator="\n")
        writer.writerows(
            (p.id, p.name, p.address, f"{p.lat:.6f}", f"{p.lng:.6f}", p.confidence) for p in places
        )
    return file_sha256(path)


def file_sha256(path: Path) -> str:
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def summarize_sources(places: list[Place]) -> list[dict]:
    counts = Counter((p.source, p.license) for p in places)
    return [
        {"dataset": dataset, "license": license_, "places": n}
        for (dataset, license_), n in counts.most_common()
    ]


def build(directory: Path, release: str, previous: dict | None, allow_count_change: bool) -> dict:
    """directory にある元データから places.csv と manifest.json を作る。"""
    print("整理しています（1 分ほど）…")
    started = time.monotonic()
    postal_path = directory / "postal.zip"
    with duckdb.connect() as db:
        # 並びをそろえ、同じ元データからはいつも同じ CSV ができるようにする。
        rows = db.execute(
            "SELECT id, name, confidence, sources, freeform, locality, region, postcode, lat, lng"
            " FROM read_parquet(?) ORDER BY id",
            [str(directory / "overture.parquet")],
        ).fetchall()
    places, report = clean_rows(rows, read_postal_codes(postal_path))

    for label, n in report.items():
        print(f"  {label}: {n:,}")
    sources = summarize_sources(places)
    unknown = [s for s in sources if (s["dataset"], s["license"]) not in KNOWN_SOURCES]
    if unknown:
        print("注意: 確かめていない出典があります。使ってよい条件と、出典の画面を確かめてください。")
        for s in unknown:
            print(f"  {s['dataset']} / {s['license']}: {s['places']:,} 件")

    check_places(places)
    if previous:
        what = f"前回（{previous['release']}）"
        check_count(len(places), previous["rows"], what, allow_count_change)
    else:
        check_count(len(places), BASELINE_ROWS, "設計時の件数", allow_count_change)

    # 記録は最後に書く。途中で止まった版を、完成したものと間違えないようにするため。
    manifest_path = directory / "manifest.json"
    manifest_path.unlink(missing_ok=True)
    csv_path = directory / "places.csv"
    sha256 = write_csv(places, csv_path)
    with zipfile.ZipFile(postal_path) as archive:
        postal_date = "{:04d}-{:02d}-{:02d}".format(*archive.infolist()[0].date_time[:3])
    manifest = {
        "release": release,
        "built_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "rows": len(places),
        "csv_sha256": sha256,
        "postal_code_date": postal_date,
        "report": report,
        "sources": sources,
    }
    partial = directory / "manifest.partial"
    partial.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    partial.rename(manifest_path)
    size = csv_path.stat().st_size / 1e6
    print(f"できました: {csv_path}（{size:.0f} MB、{time.monotonic() - started:.0f} 秒）")
    return manifest
