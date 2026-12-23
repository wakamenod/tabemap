import pytest

from address import format_address
from clean import (
    check_count, check_places, clean_rows, is_duplicate, lot_number, summarize_sources,
)
from common import PlacesError
from fetch import EXPECTED_COLUMNS, check_columns

# 緯度 0.001 度は約 111m
LAT, LNG = 35.0, 139.0


def row(n, name="見本食堂", freeform="見本町1-2-3", north_m=0.0, confidence=0.5, source="Foursquare",
        locality="見本市", region="JP-13"):
    sources = [{"dataset": "Overture", "license": None}, {"dataset": source, "license": "X"}]
    lat = LAT + north_m / 111_320
    return (f"id{n}", name, confidence, sources, freeform, locality, region, None, lat, LNG)


def clean(*rows):
    places, report = clean_rows(rows, {})
    assert report["整理後の件数"] == len(places)
    return places


@pytest.mark.parametrize(
    ("other", "merged"),
    [
        (row(2, north_m=20, freeform="別の町9-9"), True),  # 30m 以内なら番地が違っても同じ店
        (row(2, north_m=80), True),
        (row(2, north_m=80, freeform=""), True),  # 片方に番地がない
        (row(2, north_m=80, freeform="見本町1-2"), True),  # 片方が途中まで
        (row(2, north_m=80, freeform="見本町1-9"), False),  # 近くの別の店
        (row(2, north_m=1500, freeform="見本町1丁目2番3号"), True),  # 位置だけがずれている
        (row(2, north_m=1500, freeform="見本町1-2"), False),
        (row(2, north_m=1500, locality="別の市"), False),
        (row(2, north_m=2500), False),
        (row(2, name="ミホン食堂"), False),
        (row(2, name="焼肉 見本食堂"), False),  # 店名が含まれるだけの組はまとめない
        (row(2, name="見本 食堂！"), True),  # 記号や空白の違い
    ],
)
def test_duplicates(other, merged):
    assert len(clean(row(1), other)) == (1 if merged else 2)
    assert len(clean(other, row(1))) == (1 if merged else 2)


def test_duplicate_keeps_better_row():
    kept = clean(
        row(1, freeform="", confidence=0.9),
        row(2, freeform="1-2-3 Mihon Town", confidence=0.9),
        row(3, confidence=0.4),
        row(4, confidence=0.6),
    )
    assert [p.id for p in kept] == ["id4"]


def test_duplicates_are_chained():
    kept = clean(row(1), row(2, north_m=25), row(3, north_m=50))
    assert len(kept) == 1


def test_lot_number():
    assert lot_number("清水2丁目12番4号 見本ビル") == "2-12-4"
    assert lot_number("高久乙") == ""


def test_removed_rows():
    kept = clean(
        row(1, "【閉店】見本屋"), row(2, "見本屋 閉業"), row(3, "※"), row(4, ""),
        row(5, "見本屋（移転）"), row(6, "六本木"),
    )
    assert sorted(p.id for p in kept) == ["id5", "id6"]


def test_prefecture_from_nearby_rows():
    kept = clean(row(1, "一", region="JP-13"), row(2, "二", region=None))
    assert {p.address for p in kept} == {"東京都見本市見本町1-2-3"}


def test_name_control_characters():
    assert clean(row(1, "見本\n\x00 食堂"))[0].name == "見本 食堂"


def test_sources():
    places = clean(row(1, "一", source="meta"), row(2, "二"), row(3, "三"))
    assert summarize_sources(places) == [
        {"dataset": "Foursquare", "license": "X", "places": 2},
        {"dataset": "meta", "license": "X", "places": 1},
    ]


def test_count_change_stops():
    check_count(95, 100, "前回", allow=False)
    check_count(50, 100, "前回", allow=True)
    for rows in (89, 111):
        with pytest.raises(PlacesError):
            check_count(rows, 100, "前回", allow=False)


def test_broken_data_stops():
    with pytest.raises(PlacesError, match="都道府県"):
        check_places(clean(row(1)))


def test_changed_columns_stop():
    columns = {name: " ".join(parts) for name, parts in EXPECTED_COLUMNS.items()}
    check_columns(columns)
    with pytest.raises(PlacesError, match="taxonomy"):
        check_columns({k: v for k, v in columns.items() if k != "taxonomy"})


def test_far_apart_is_not_duplicate():
    a, b = clean(row(1), row(2, north_m=5000))
    assert not is_duplicate(a, b)
    assert format_address(None, None, None, None, {}).kind == "番地なし"
