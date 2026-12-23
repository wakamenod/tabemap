import pytest

from address import format_address, parse_postal_codes, romaji_key, to_romaji


def _ken(code, kana, prefecture, city, town):
    return f'01101,"060  ","{code}","","","{kana}","{prefecture}","{city}","{town}",0,0,0,0,0,0'


POSTAL = parse_postal_codes(
    [
        _ken("5350001", "シミズ", "大阪府", "大阪市旭区", "清水"),
        _ken("1500002", "シブヤ", "東京都", "渋谷区", "渋谷"),
        _ken("1500000", "イカニケイサイガナイバアイ", "東京都", "渋谷区", "以下に掲載がない場合"),
        _ken("5050116", "ミタケ", "岐阜県", "可児郡御嵩町", "御嵩"),
        # 読みが同じ町が 2 つあり、1 つに決まらない
        _ken("9990001", "ホンチョウ", "山形県", "見本市", "本町"),
        _ken("9990001", "ホンチョウ", "山形県", "見本市", "元町"),
        _ken("6020001", "ニシ（１チョウメ）", "京都府", "京都市北区", "西（１丁目）"),
    ]
)


@pytest.mark.parametrize(
    ("freeform", "locality", "region", "postcode", "expected"),
    [
        # 市区町村と番地の重なりを除く
        ("西区平沼1-1", "横浜市西区", "JP-14", None, "神奈川県横浜市西区平沼1-1"),
        ("那須町高久乙1-2", "那須郡那須町", "JP-09", None, "栃木県那須郡那須町高久乙1-2"),
        # 全部が 1 つの欄に入っている
        ("〒150-0002 東京都渋谷区渋谷1−2−3", "渋谷区", None, None, "東京都渋谷区渋谷1-2-3"),
        ("日本、東京都渋谷区渋谷1-2", "渋谷区", None, None, "東京都渋谷区渋谷1-2"),
        # 「日本」で始まる町名を削らない
        ("日本橋室町1-1", "中央区", "JP-13", None, "東京都中央区日本橋室町1-1"),
        # 全角をそろえる
        ("渋谷１－２", "渋谷区", "JP-13", None, "東京都渋谷区渋谷1-2"),
        # 都道府県は region がなければ郵便番号で補う
        ("渋谷1-2", "渋谷区", None, "150-0002", "東京都渋谷区渋谷1-2"),
        ("渋谷1-2", "東京都渋谷区", None, None, "東京都渋谷区渋谷1-2"),
        ("渋谷1-2", "渋谷区", None, None, "渋谷区渋谷1-2"),
        # 別の市区町村が入っているときは、郵便番号と合うほうを使う
        ("御嵩町御嵩1-2", "可児市", "JP-21", "505-0116", "岐阜県可児郡御嵩町御嵩1-2"),
        # ローマ字
        ("2 Chome-12-4 Shimizu", "Osaka", "JP-27", "535-0001", "大阪府大阪市旭区清水2丁目12-4"),
        ("1-2-3 Shibuya, 見本ビル2F", "Shibuya", "JP-13", "1500002",
         "東京都渋谷区渋谷1-2-3 見本ビル2F"),
        ("1-2 Honcho", "見本市", "JP-06", "9990001", "山形県見本市1-2 Honcho"),
        ("1-2 Nowhere", "渋谷区", "JP-13", "1500002", "東京都渋谷区1-2 Nowhere"),
        (None, "渋谷区", "JP-13", "1500000", "東京都渋谷区"),
        (None, None, None, None, ""),
    ],
)
def test_format_address(freeform, locality, region, postcode, expected):
    a = format_address(freeform, locality, region, postcode, POSTAL)
    assert a.prefecture + a.city + a.rest == expected


def test_postal_codes_drop_notes():
    assert POSTAL["1500000"][0].town == ""
    assert (POSTAL["6020001"][0].town, POSTAL["6020001"][0].town_kana) == ("西", "ニシ")


def test_romaji():
    assert to_romaji("シャッキョウ") == "shakkyou"
    assert romaji_key("Ōsaka") == romaji_key("Oosaka") == romaji_key("osaka")
    assert romaji_key("Shimbashi") == romaji_key(to_romaji("シンバシ"))
