"""お店の候補データを取り込むコマンド。使い方は README.md を参照。"""

from __future__ import annotations

import argparse
import json
import sys

import clean
import fetch
import load
from common import DATA_DIR, PlacesError, built_releases, read_manifest, release_dir


def build(args: argparse.Namespace) -> None:
    release = args.release or fetch.latest_release()
    directory = release_dir(release)
    directory.mkdir(parents=True, exist_ok=True)
    fetch.fetch_overture(release, directory / "overture.parquet")
    fetch.fetch_postal(directory / "postal.zip")
    earlier = [r for r in built_releases() if r < release]
    previous = read_manifest(earlier[-1]) if earlier else None
    clean.build(directory, release, previous, args.allow_count_change)
    print("DB にはまだ何もしていません。反映するには npm run places:load を実行します。")


def _built_release(args: argparse.Namespace) -> str:
    releases = built_releases()
    if not args.release and not releases:
        raise PlacesError("作られた版がありません。先に npm run places:build を実行してください。")
    return args.release or releases[-1]


def load_release(args: argparse.Namespace) -> None:
    release = _built_release(args)
    load.run(
        read_manifest(release),
        release_dir(release) / "places.csv",
        ca_cert=DATA_DIR / "supabase-ca.crt",
        local=args.local,
        allow_count_change=args.allow_count_change,
    )


def sources(args: argparse.Namespace) -> None:
    manifest = read_manifest(_built_release(args))
    output = {
        "release": manifest["release"],
        "places": manifest["rows"],
        "sources": manifest["sources"],
        "postal_code": {"provider": "日本郵便", "date": manifest["postal_code_date"]},
    }
    print(json.dumps(output, ensure_ascii=False, indent=2))


def main() -> int:
    parser = argparse.ArgumentParser(description="お店の候補データの取り込み")
    commands = parser.add_subparsers(required=True, metavar="コマンド")

    def command(name: str, run, help_: str) -> argparse.ArgumentParser:
        p = commands.add_parser(name, help=help_, description=help_)
        p.add_argument("--release", help="Overture の版（例: 2026-12-16.0）。省略すると最新")
        p.set_defaults(run=run)
        return p

    p_build = command("build", build, "データを取得して整理し、CSV を作る。DB には触れない")
    p_load = command("load", load_release, "作った CSV を DB に入れ、今の表と入れ替える")
    for p in (p_build, p_load):
        p.add_argument(
            "--allow-count-change", action="store_true", help="件数が大きく変わっていても続ける"
        )
    p_load.add_argument(
        "--local", action="store_true", help="手元の DB で試す。パスワードと確認を省く"
    )
    command("sources", sources, "取り込んだ版の出典とライセンスの一覧を JSON で出す")

    args = parser.parse_args()
    try:
        args.run(args)
    except PlacesError as e:
        print(f"\n中止: {e}", file=sys.stderr)
        return 1
    except (KeyboardInterrupt, EOFError):
        print("\n中断しました。", file=sys.stderr)
        return 130
    return 0


if __name__ == "__main__":
    sys.exit(main())
