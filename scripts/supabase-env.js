/** 接続先の値の問題点を返す。値そのものは秘密ではないが、ログに残さないよう文には含めない。 */
function findSupabaseEnvProblems(env = process.env) {
  const url = env.EXPO_PUBLIC_SUPABASE_URL?.trim();
  const key = env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  const problems = [];

  if (!url) {
    problems.push('EXPO_PUBLIC_SUPABASE_URL がありません。');
  } else if (!/^https:\/\/[^/\s]+\/?$/.test(url)) {
    problems.push('EXPO_PUBLIC_SUPABASE_URL が https:// で始まる接続先ではありません。');
  }

  if (!key) {
    problems.push('EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY がありません。');
  } else if (isSecretKey(key)) {
    problems.push(
      'EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY に、アプリに入れてはいけない秘密の鍵が入っています。',
    );
  }
  return problems;
}

/** secret key か、JWT の形をした service_role キーか */
function isSecretKey(key) {
  if (key.startsWith('sb_secret_')) return true;
  try {
    const payload = JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString('utf8'));
    return payload.role === 'service_role';
  } catch {
    return false; // JWT ではない
  }
}

module.exports = { findSupabaseEnvProblems };
