const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('expo/config-plugins');

// expo-sharing が決めている、共有の拡張のフォルダ名
const EXTENSION_FOLDER = 'expo-sharing-extension';

/**
 * 共有シートに出る名前を変える。expo-sharing には名前の設定がなく、そのままだと
 * 「expo-sharing-extension」と出る。
 *
 * app.json では expo-sharing より前に書くこと。この種の処理は後に書いたものから動くので、
 * 前に書かないと、書き換える Info.plist がまだない。
 */
module.exports = function withShareExtensionName(config, { name }) {
  return withDangerousMod(config, [
    'ios',
    (config) => {
      const file = path.join(config.modRequest.platformProjectRoot, EXTENSION_FOLDER, 'Info.plist');
      const before = fs.readFileSync(file, 'utf8');
      const after = before.replace(
        /(<key>CFBundleDisplayName<\/key>\s*)<string>[^<]*<\/string>/,
        (_, key) => `${key}<string>${escapeXml(name)}</string>`,
      );
      // expo-sharing の更新で形が変わったときに、気付かず元の名前に戻らないようにする
      if (!after.includes(`<string>${escapeXml(name)}</string>`)) {
        throw new Error(`共有の拡張の表示名を変えられませんでした: ${file}`);
      }
      fs.writeFileSync(file, after);
      return config;
    },
  ]);
};

function escapeXml(text) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
