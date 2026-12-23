# Welcome to your Expo app 👋

This is an [Expo](https://expo.dev) project created with [`create-expo-app`](https://www.npmjs.com/package/create-expo-app).

## Get started

1. Install dependencies

   ```bash
   npm install
   ```

2. Start the app

   ```bash
   npx expo start
   ```

In the output, you'll find options to open the app in a

- [development build](https://docs.expo.dev/develop/development-builds/introduction/)
- [Android emulator](https://docs.expo.dev/workflow/android-studio-emulator/)
- [iOS simulator](https://docs.expo.dev/workflow/ios-simulator/)
- [Expo Go](https://expo.dev/go), a limited sandbox for trying out app development with Expo

You can start developing by editing the files inside the **app** directory. This project uses [file-based routing](https://docs.expo.dev/router/introduction).

## Get a fresh project

When you're ready, run:

```bash
npm run reset-project
```

This command will move the starter code to the **app-example** directory and create a blank **app** directory where you can start developing.

### Other setup steps

- To set up ESLint for linting, run `npx expo lint`, or follow our guide on ["Using ESLint and Prettier"](https://docs.expo.dev/guides/using-eslint/)
- If you'd like to set up unit testing, follow our guide on ["Unit Testing with Jest"](https://docs.expo.dev/develop/unit-testing/)
- Learn more about the TypeScript setup in this template in our guide on ["Using TypeScript"](https://docs.expo.dev/guides/typescript/)

## Learn more

To learn more about developing your project with Expo, look at the following resources:

- [Expo documentation](https://docs.expo.dev/): Learn fundamentals, or go into advanced topics with our [guides](https://docs.expo.dev/guides).
- [Learn Expo tutorial](https://docs.expo.dev/tutorial/introduction/): Follow a step-by-step tutorial where you'll create a project that runs on Android, iOS, and the web.

## Join the community

Join our community of developers creating universal apps.

- [Expo on GitHub](https://github.com/expo/expo): View our open source platform and contribute.
- [Discord community](https://chat.expo.dev): Chat with Expo users and ask questions.

## TestFlight に配る版を作る

`ios/` は Git の対象外で、配るたびに作り直します。

1. `.env.local` に、接続先とチーム ID を入れる（書き方は [`.env.example`](.env.example)）。
2. `app.json` の `ios.buildNumber` を、前に配った版より大きくしてコミットする。
3. `npm run ios:release` を実行する。足りない値があれば、ここで止まる。なければ `ios/` を作り直して Xcode を開く。
4. Xcode で、実行先を Any iOS Device にして Product > Archive を選ぶ。

共有の拡張のバージョンは、`ios/` を作り直したときだけ本体とそろいます。`expo prebuild --no-clean` で作ったものは配らないでください。

## アイコンと起動画面

元の絵は [`assets/source/icon.svg`](assets/source/icon.svg) です。変えたときは `python3 scripts/build-icons.py` で、ほかの画像を作り直します（`rsvg-convert` が必要です）。

## お店の候補データの出典

お店を登録するときに出る候補には、[Overture Maps Foundation](https://overturemaps.org/) の places データ（`2026-12-16.0`）を加工したものを使っています。出典の文は [Overture の案内](https://docs.overturemaps.org/attribution/#places)のとおりです。

- Data from Meta. Available under CDLA Permissive 2.0.
- Data from Foursquare. Copyright 2024 Foursquare Labs, Inc. All rights reserved. Available under Apache 2.0. Foursquare data was transformed to the Overture schema. Changed: 2026-03-18. ([NOTICE](https://opensource.foursquare.com/places-notice-txt/))
- Data from AllThePlaces. Available under CC0 1.0.
- Data from Microsoft. Available under CDLA Permissive 2.0.
- Data from Uberall. Available under CDLA Permissive 2.0.
- Data from PinMeTo. Available under CDLA Permissive 2.0.

元のデータから、次の点を変えています（Foursquare のデータを含む）。

- 日本の飲食店だけを取り出し、店名、住所、位置、信頼度のほかの項目を除いた。
- 閉店と明記されたお店と、店名が記号だけのお店を除いた。
- 近くにある同じ店名のお店を、1 件にまとめた。
- 住所の重なりを除き、抜けていた都道府県を補い、ローマ字の町名を漢字に直した。日本郵便の[郵便番号データ](https://www.post.japanpost.jp/service/search/zipcode/download/readme.html)を使っている。

ライセンスの本文と Foursquare の NOTICE の全文は [`src/features/data-sources/licenses/`](src/features/data-sources/licenses/) にあり、アプリの「データの出典」画面でも読めます。データを取り込む手順は [`scripts/places/README.md`](scripts/places/README.md) にあります。

## ライセンス

[LICENSE](LICENSE) の対象は、このリポジトリのコードだけです。お店の候補データと、`src/features/data-sources/licenses/` にあるライセンスと NOTICE の文面は対象に含みません。データには、上の出典ごとのライセンスが適用されます。
