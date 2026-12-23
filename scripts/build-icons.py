"""assets/source/icon.svg から、アイコンと起動画面の画像を作り直す。

使い方: python3 scripts/build-icons.py
rsvg-convert（brew install librsvg）と、macOS の sips を使う。

元の絵は、背景（rect）、ピン（path）、フォークとナイフ（g）の順に並んでいること。
色と影の付け方は assets/tabemap.icon/icon.json に書いてあり、ここでは変えない。
背景の色を変えたら、icon.json と app.json の色も合わせること。
"""

import subprocess
import tempfile
import xml.etree.ElementTree as ET
from pathlib import Path

ASSETS = Path(__file__).resolve().parent.parent / "assets"
SVG = "http://www.w3.org/2000/svg"
ET.register_namespace("", SVG)

background, pin, cutlery = (
    ET.tostring(element, encoding="unicode").replace(f' xmlns="{SVG}"', "").strip()
    for element in ET.parse(ASSETS / "source/icon.svg").getroot()
)


def svg(body: str, view_box: str = "0 0 1024 1024") -> str:
    return f'<svg xmlns="{SVG}" viewBox="{view_box}">{body}</svg>\n'


def png(name: str, source: str, size: int) -> Path:
    path = ASSETS / "images" / name
    command = ["rsvg-convert", "-w", str(size), "-h", str(size), "-o", str(path)]
    subprocess.run(command, input=source, text=True, check=True)
    return path


def remove_alpha(path: Path) -> None:
    """App Store 用の画像は透明を持てない。BMP を通すと、色を変えずに透明の情報だけが消える。"""
    with tempfile.TemporaryDirectory() as folder:
        bmp = Path(folder) / "icon.bmp"
        for args in (["bmp", path, "--out", bmp], ["png", bmp, "--out", path]):
            subprocess.run(["sips", "-s", "format", *args], check=True, stdout=subprocess.DEVNULL)


# iOS のアイコンの層。背景は icon.json の色で塗る
layers = ASSETS / "tabemap.icon/Assets"
(layers / "pin.svg").write_text(svg(pin))
(layers / "cutlery.svg").write_text(svg(cutlery))

remove_alpha(png("icon.png", svg(background + pin + cutlery), 1024))
png("favicon.png", svg(background + pin + cutlery), 48)

# Android は 108dp のうち中央の 72dp だけを見せるので、2/3 に縮めると元の絵と同じ見え方になる
SHRINK = 'transform="translate(512 512) scale(.6667) translate(-512 -512)"'
png("android-icon-foreground.png", svg(f"<g {SHRINK}>{pin}{cutlery}</g>"), 1024)
# モノクロ版は形だけが使われるので、フォークとナイフをくり抜く
BLACK = '<filter id="black"><feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0"/></filter>'
hole = f'<rect width="1024" height="1024" fill="#fff"/><g filter="url(#black)">{cutlery}</g>'
cut_out = f'{BLACK}<mask id="hole">{hole}</mask><g mask="url(#hole)">{pin}</g>'
png("android-icon-monochrome.png", svg(f"<g {SHRINK}>{cut_out}</g>"), 1024)

# 起動画面の色は app.json で塗る。ピンが中央に来るよう、ピンの周りだけを切り出す
png("splash-icon.png", svg(pin + cutlery, "112 119 800 800"), 1024)
