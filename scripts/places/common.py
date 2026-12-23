"""ほかのモジュールで共通に使うもの。"""

from __future__ import annotations

import json
import re
import unicodedata
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
# 取得した元データと、作った CSV を版ごとに置く。Git の対象外。
DATA_DIR = REPO / ".places-data"


class PlacesError(Exception):
    """利用者に理由を伝えて止めるための例外。"""


def release_dir(release: str) -> Path:
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}\.\d+", release):
        raise PlacesError(f"版の形式が違います: {release}（例: 2026-12-16.0）")
    return DATA_DIR / release


def built_releases() -> list[str]:
    """整理まで終わっている版。古い順。"""
    return sorted(p.parent.name for p in DATA_DIR.glob("*/manifest.json"))


def read_manifest(release: str) -> dict:
    path = release_dir(release) / "manifest.json"
    if not path.exists():
        raise PlacesError(f"{release} はまだ作られていません。先に npm run places:build を実行してください。")
    return json.loads(path.read_text(encoding="utf-8"))


def nfkc(s: str) -> str:
    return unicodedata.normalize("NFKC", s)


_KATAKANA = {code: code - 0x60 for code in range(ord("ァ"), ord("ヴ") + 1)}
_FOLD = _KATAKANA | str.maketrans("ヵヶゖ‐‑‒–—―−", "かけけーーーーーーー")


def name_key(name: str) -> str:
    """店名の比較に使う形。DB の catalog.name_key と同じ規則にする（テストで突き合わせる）。

    タイ文字などの結合文字は扱いが違い、全件のうち 118 件で結果が変わる。ここでの値は
    重複のまとめと並べ替えにしか使わず、検索には DB の値を使うので、問題にならない。
    """
    folded = nfkc(name).lower().translate(_FOLD)
    return "".join(c for c in folded if c == "ー" or c.isalnum())
