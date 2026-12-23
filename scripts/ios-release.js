// 配る版の iOS プロジェクトを作り、Xcode で開く。ビルドの前に、足りない値に気付けるようにする。
const { execFileSync } = require('child_process');
const path = require('path');
const { load } = require('@expo/env');
const { findSupabaseEnvProblems } = require('./supabase-env');

const root = path.join(__dirname, '..');

// Release のビルドと同じ順で .env ファイルを読む
process.env.NODE_ENV = 'production';
load(root, { silent: true });

const problems = findSupabaseEnvProblems();
if (!/^[A-Z0-9]{10}$/.test(process.env.APPLE_TEAM_ID ?? '')) {
  problems.push('APPLE_TEAM_ID がないか、10 文字の英大文字と数字ではありません。');
}
if (problems.length > 0) {
  console.error('.env.local を確認してください（書き方は .env.example にあります）。');
  for (const problem of problems) console.error(`- ${problem}`);
  process.exit(1);
}

const { expo } = require('../app.json');
console.log(`バージョン ${expo.version}（ビルド ${expo.ios.buildNumber}）を作ります。`);

// 毎回作り直す。--no-clean では、共有の拡張のバージョンが前のまま残り、本体と合わなくなる。
const options = { cwd: root, stdio: 'inherit' };
try {
  execFileSync('npx', ['expo', 'prebuild', '--platform', 'ios', '--clean'], options);
  execFileSync('xed', ['ios'], options);
} catch (error) {
  process.exit(error.status ?? 1); // 理由は、呼んだコマンドが出している
}
