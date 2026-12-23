/** 1 つの店名から試す検索の数。0 件のたびに次を試すので、増やすと候補が出るまで遅くなる */
const MAX_QUERIES = 4;

/**
 * 共有された店名から、候補の検索に使う語を、試す順に作る。
 *
 * 検索（search_places）は、空白で区切った語がすべて店名か住所にあるお店だけを返す。
 * 「二代目 ○○」や「○○ 渋谷店」のように、データにない語が付いていると 0 件になるので、
 * 語を減らしたものも用意する。
 *
 * Node だけでテストできるように、このファイルは react-native などを読み込まない。
 */
export function toNameQueries(name: string): string[] {
  // かっこの中は、読み方や旧店名など。検索では記号が無視され、店名とつながってしまう
  const bare = name.replace(/[(（【［[][^)）】］\]]*[)）】］\]]/g, ' ');
  const words = split(bare);
  const isBranch = words.length > 1 && isBranchName(words[words.length - 1]);
  const main = isBranch ? words.slice(0, -1) : words;

  const queries = [split(name), words, main];
  if (main.length > 1) {
    // 飾りの語は前にも後ろにも付く。店名のほうが長いことが多いので、長く残るほうを先に試す
    const shorter = [main.slice(1), main.slice(0, -1)];
    queries.push(...shorter.sort((a, b) => b.join('').length - a.join('').length));
  }
  const unique = new Set(queries.map((query) => query.join(' ')).filter((query) => query !== ''));
  return [...unique].slice(0, MAX_QUERIES);
}

function split(text: string): string[] {
  return text.split(/\s+/).filter((word) => word !== '');
}

/** 「渋谷店」「本店」など。「○○商店」「○○酒店」は店名の一部とみなす */
function isBranchName(word: string): boolean {
  return /店$/.test(word) && !/[商酒飯肉魚菓茶書麺]店$/.test(word);
}
