const { findSupabaseEnvProblems } = require('./scripts/supabase-env');

// 設定の本体は app.json。ここには、公開リポジトリに書けない値と、配る前の確認だけを置く。
module.exports = ({ config }) => {
  // CONFIGURATION は Xcode が入れる。Release のビルドでは、接続先がなければここで止める。
  // 止めないと、開いた直後に落ちるアプリができてしまう。
  if (process.env.CONFIGURATION === 'Release') {
    const problems = findSupabaseEnvProblems();
    if (problems.length > 0) {
      throw new Error(`.env.local を確認してください。${problems.join('')}`);
    }
  }

  return {
    ...config,
    ios: {
      ...config.ios,
      // prebuild で作り直しても、署名のチームを Xcode で選び直さなくてよいようにする
      appleTeamId: process.env.APPLE_TEAM_ID || undefined,
    },
  };
};
