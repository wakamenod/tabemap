"""元データの住所を「都道府県 + 市区町村 + 町名と番地」にそろえる。"""

from __future__ import annotations

import csv
import io
import re
import unicodedata
import zipfile
from collections import defaultdict
from collections.abc import Iterable
from pathlib import Path
from typing import NamedTuple

from common import PlacesError, nfkc

PREFECTURES = (
    "北海道 青森県 岩手県 宮城県 秋田県 山形県 福島県 茨城県 栃木県 群馬県 埼玉県 千葉県 東京都 "
    "神奈川県 新潟県 富山県 石川県 福井県 山梨県 長野県 岐阜県 静岡県 愛知県 三重県 滋賀県 京都府 "
    "大阪府 兵庫県 奈良県 和歌山県 鳥取県 島根県 岡山県 広島県 山口県 徳島県 香川県 愛媛県 高知県 "
    "福岡県 佐賀県 長崎県 熊本県 大分県 宮崎県 鹿児島県 沖縄県"
).split()
# region は ISO 3166-2 の番号で入っている（JP-13 → 東京都）。
REGIONS = {f"JP-{i:02d}": name for i, name in enumerate(PREFECTURES, 1)}

_PREFECTURE = re.compile("^(" + "|".join(PREFECTURES) + ")")
_JAPANESE = re.compile("[ぁ-んァ-ヶ一-龠々]")


class Town(NamedTuple):
    prefecture: str
    city: str
    town: str
    town_kana: str


class Address(NamedTuple):
    prefecture: str
    city: str
    # 町名と番地
    rest: str
    # 日本語 / ローマ字→漢字 / ローマ字のまま / 番地なし
    kind: str


PostalCodes = dict[str, list[Town]]


def read_postal_codes(path: Path) -> PostalCodes:
    with zipfile.ZipFile(path) as archive:
        names = [n for n in archive.namelist() if n.lower().endswith(".csv")]
        if len(names) != 1:
            raise PlacesError(f"郵便番号データの中身が想定と違います: {archive.namelist()}")
        with archive.open(names[0]) as f:
            return parse_postal_codes(io.TextIOWrapper(f, encoding="utf-8", newline=""))


def parse_postal_codes(lines: Iterable[str]) -> PostalCodes:
    codes: PostalCodes = defaultdict(list)
    for row in csv.reader(lines):
        # 「以下に掲載がない場合」などは町名ではない。「（○○を除く）」のような注記も外す。
        not_a_town = any(s in row[8] for s in ("掲載がない", "次に番地", "一円"))
        town = Town(
            row[6],
            row[7],
            "" if not_a_town else re.sub("[（(].*", "", row[8]),
            re.sub("[（(].*", "", row[5]),
        )
        if town not in codes[row[2]]:
            codes[row[2]].append(town)
    return dict(codes)


# ---------------------------------------------------------------------------
# ローマ字
# ---------------------------------------------------------------------------


def _romaji_table() -> dict[str, str]:
    rows = (
        "アイウエオ カキクケコ サシスセソ タチツテト ナニヌネノ ハヒフヘホ マミムメモ "
        "ラリルレロ ガギグゲゴ ザジズゼゾ ダヂヅデド バビブベボ パピプペポ"
    ).split()
    consonants = ["", "k", "s", "t", "n", "h", "m", "r", "g", "z", "d", "b", "p"]
    table = {
        kana: consonant + vowel
        for consonant, row in zip(consonants, rows, strict=True)
        for kana, vowel in zip(row, "aiueo", strict=True)
    }
    irregular = "シshi チchi ツtsu フfu ジji ヂji ヅzu ヤya ユyu ヨyo ワwa ヲo ンn"
    return table | {item[0]: item[1:] for item in irregular.split()}


_ROMAJI = _romaji_table()


def to_romaji(kana: str) -> str:
    out = ""
    for c in kana:
        if c in "ャュョ":
            vowel = {"ャ": "a", "ュ": "u", "ョ": "o"}[c]
            # シャ → sha、キャ → kya
            out = out[:-1] + (vowel if out.endswith(("shi", "chi", "ji")) else "y" + vowel)
        elif c == "ッ":
            out += "*"
        else:
            out += _ROMAJI.get(c, "")
    return re.sub(r"\*(.)", r"\1\1", out)


def romaji_key(s: str) -> str:
    """長音や撥音の書き方の違いをならす（Oosaka / Ōsaka / Osaka、Shimbashi / Shinbashi）。"""
    s = re.sub("[^a-z]", "", unicodedata.normalize("NFKD", s.lower()))
    for before, after in (
        ("oo", "o"), ("ou", "o"), ("uu", "u"),
        ("mb", "nb"), ("mp", "np"), ("mm", "nm"), ("tch", "cch"),
    ):
        s = s.replace(before, after)
    return re.sub("(cho|machi)$", "", s)


def _is_romaji(s: str) -> bool:
    if not re.search("[A-Za-z]{3}", s):
        return False
    return (
        not _JAPANESE.search(s)
        # 日本語が混ざっていても（建物名など）、町名がローマ字のことがある。
        or re.search(r"chome|chōme|[a-z](cho|machi)\b", s, re.I) is not None
        or re.match(r"^(\d[\d\- ]*(Chome)?[\d\- ]*)?[A-Z][a-z]+[ ,]", s) is not None
    )


def _split_number(s: str) -> tuple[str, str]:
    """番地と、その後ろの部分（建物名など）を取り出す。"""
    s = re.sub("[‐‑‒–—―−]", "-", re.sub(r"(?<=\d)ー(?=\d)", "-", s))
    m = re.search(r"(\d+)[ -]*ch[oō]me[-, ]*(\d+(?:-\d+)*)?", s, re.I)
    if m:
        return f"{m[1]}丁目{m[2] or ''}", s[m.end() :]
    m = re.search(r"\d+(?:-\d+)*", s)
    return (m[0], s[m.end() :]) if m else ("", s)


def _from_romaji(s: str, towns: list[Town]) -> tuple[Town, str] | None:
    """郵便番号の町のうち、読みがローマ字の住所に含まれるものがあれば、漢字に直す。"""
    text = romaji_key(re.sub("ch[oō]me", "", s, flags=re.I))
    found = [
        t for t in towns
        if t.town and len(key := romaji_key(to_romaji(t.town_kana))) >= 2 and key in text
    ]
    if found:
        longest = max(len(t.town_kana) for t in found)
        if len({t.town for t in found}) > 1:
            found = [t for t in found if len(t.town_kana) == longest]
    # どの町か 1 つに決まらないときは、間違えるよりローマ字のまま残す。
    if len({t.town for t in found}) != 1:
        return None
    number, tail = _split_number(s)
    building = re.search(r"[^\s,]*[ァ-ヶ一-龠ぁ-ん].*", tail)
    rest = found[0].town + number + (f" {building[0].strip()}" if building else "")
    return found[0], rest


# ---------------------------------------------------------------------------
# 住所
# ---------------------------------------------------------------------------


def _strip_overlap(city: str, rest: str, shortest: int) -> str | None:
    """city の末尾と rest の先頭が重なっていれば、除いた rest を返す（横浜市西区 + 西区平沼）。"""
    for i in range(len(city) - shortest + 1):
        if rest.startswith(city[i:]):
            return rest[len(city) - i :].strip()
    return None


def format_address(
    freeform: str | None,
    locality: str | None,
    region: str | None,
    postcode: str | None,
    postal_codes: PostalCodes,
) -> Address:
    rest = re.sub(r"\s+", " ", nfkc(freeform or "")).strip()
    rest = re.sub(r"^〒?\s*\d{3}[- ]?\d{4}(?!\d)\s*", "", rest)
    rest = re.sub(r"^日本[、,]\s*|^日本\s+", "", rest)
    rest = re.sub(r"(?<=[\d丁目番地])[‐‑‒–—―−ー](?=\d)", "-", rest)
    city = nfkc(locality or "").strip()
    towns = postal_codes.get(re.sub(r"\D", "", nfkc(postcode or "")), [])

    # 都道府県: 住所の先頭、市区町村の先頭、region、郵便番号の順に探す。
    in_rest = _PREFECTURE.match(rest)
    if in_rest:
        rest = rest[in_rest.end() :].strip()
    in_city = _PREFECTURE.match(city)
    if in_city:
        city = city[in_city.end() :].strip()
    prefecture = (
        (in_rest and in_rest[1]) or (in_city and in_city[1]) or REGIONS.get(region or "", "")
    )
    if not prefecture and len({t.prefecture for t in towns}) == 1:
        prefecture = towns[0].prefecture

    postal_city = towns[0].city if len({t.city for t in towns}) == 1 else ""
    if not _JAPANESE.search(city):
        city = postal_city

    kind = "日本語" if rest else "番地なし"
    if _is_romaji(rest):
        kind = "ローマ字のまま"
        converted = _from_romaji(rest, towns)
        if converted:
            kind = "ローマ字→漢字"
            city, rest = converted[0].city, converted[1]

    if city and rest:
        stripped = _strip_overlap(city, rest, 2)
        if stripped is not None:
            rest = stripped
        elif postal_city and postal_city != city:
            # rest に別の市区町村が入っている（可児市 + 御嵩町…）。郵便番号と合うほうを使う。
            stripped = _strip_overlap(postal_city, rest, 2)
            if stripped is not None:
                city, rest = postal_city, stripped

    return Address(prefecture, city, rest, kind)
