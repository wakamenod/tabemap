/**
 * 共有で届いた中身から、保存するリンクを取り出して整える。
 *
 * 通信はしない。短縮 URL の転送先もたどらない。
 * Node だけでテストできるように、このファイルは react-native などを読み込まない。
 */

type LinkService = {
  /** 画面に出す名前 */
  label: string;
  matches: (url: URL) => boolean;
  /** 共有した人の追跡などに使われ、なくても同じページが開く引数。小文字で書く */
  trackingParams: readonly string[];
  /**
   * 共有文の 1 行目を、お店の候補の検索に使うか。使うのは検索の語としてだけで、
   * 保存もログへの出力もしない。やめるときは、ここを false にするだけでよい。
   */
  usesSharedName: boolean;
};

const SERVICES: readonly LinkService[] = [
  {
    label: 'Instagram',
    matches: ({ hostname }) => isHostOf(hostname, 'instagram.com'),
    trackingParams: ['igsh', 'igshid', 'avpt'],
    usesSharedName: false,
  },
  {
    label: '食べログ',
    matches: ({ hostname }) => isHostOf(hostname, 'tabelog.com'),
    trackingParams: [],
    // ストアに公開する前に、食べログの規約を確かめ直すこと
    usesSharedName: true,
  },
  {
    label: 'Google マップ',
    matches: ({ hostname, pathname }) =>
      hostname === 'maps.app.goo.gl' ||
      /^maps\.google\.(com|co\.jp)$/.test(hostname) ||
      (/^((www\.)?google\.(com|co\.jp)|goo\.gl)$/.test(hostname) && /^\/maps(\/|$)/.test(pathname)),
    trackingParams: ['g_st'],
    usesSharedName: false,
  },
];

/** どのサービスでも落とす引数。知らない引数は、ページの指定かもしれないので残す */
const COMMON_TRACKING_PARAMS = ['fbclid', 'gclid'];

/** DB の制約と同じ値 */
const MAX_URL_BYTES = 2048;

/** 候補の検索に使う共有文の長さの上限。店名ではない長い文が届いても、全部は送らない */
const MAX_NAME_LENGTH = 60;

/** 共有で届いた項目のうち、ここで使うもの（expo-sharing の SharePayload の一部） */
export type SharedItem = { shareType: string; value: string };

export type SharedLink = {
  /** 整えたリンク。見つからなければ null */
  url: string | null;
  /** お店の候補の検索にだけ使う語。保存もログへの出力もしないこと */
  nameHint: string | null;
};

/**
 * 届いた項目から、最初のリンクと、検索に使う店名を取り出す。
 *
 * 届き方は共有元で違う。url の項目だけ、文の中に URL、空の text と url など。
 * 項目の順番には頼らず、url の項目を先に見る。
 */
export function parseSharedItems(items: readonly SharedItem[]): SharedLink {
  const texts = items.filter(({ shareType }) => shareType === 'text').map(({ value }) => value);
  const candidates = [
    ...items.filter(({ shareType }) => shareType === 'url').map(({ value }) => value),
    ...texts.flatMap(findUrls),
  ];

  for (const candidate of candidates) {
    const url = normalizeUrl(candidate);
    if (url !== null) {
      return { url, nameHint: findService(url)?.usesSharedName ? findName(texts) : null };
    }
  }
  return { url: null, nameHint: null };
}

/** 保存する形に整える。保存できない URL なら null */
export function normalizeUrl(raw: string): string | null {
  // ホスト名などを小文字にするのは URL の役目
  const url = parseHttpUrl(raw.trim());
  if (url === null) return null;

  const tracking = [
    ...COMMON_TRACKING_PARAMS,
    ...(SERVICES.find(({ matches }) => matches(url))?.trackingParams ?? []),
  ];
  // searchParams で消すと、残した引数の書き方まで変わる（%20 が + になるなど）。
  // 元の文字のまま残したいので、自分で分ける。
  const params = url.search.replace(/^\?/, '').split('&');
  const kept = params.filter((param) => {
    const name = param.split('=', 1)[0].toLowerCase();
    return param !== '' && !name.startsWith('utm_') && !tracking.includes(name);
  });
  if (kept.length < params.length) url.search = kept.join('&');

  const { href } = url;
  return new TextEncoder().encode(href).length <= MAX_URL_BYTES ? href : null;
}

/** 開いてよいリンクか。DB から読んだ値にも使う */
export function isOpenableUrl(url: string): boolean {
  return parseHttpUrl(url) !== null;
}

/** 「Instagram」などのサービス名。知らないサービスならホスト名 */
export function describeService(url: string): string {
  return findService(url)?.label ?? parseHttpUrl(url)?.hostname ?? 'リンク';
}

function findService(url: string): LinkService | undefined {
  const parsed = parseHttpUrl(url);
  return parsed === null ? undefined : SERVICES.find(({ matches }) => matches(parsed));
}

/** instagram.com.example.com のような偽物を通さないよう、完全一致か「.」で区切った末尾で見る */
function isHostOf(hostname: string, domain: string): boolean {
  return hostname === domain || hostname.endsWith(`.${domain}`);
}

function parseHttpUrl(raw: string): URL | null {
  // URL は途中の改行や空白を黙って取り除いたり直したりするので、先に調べる
  if (!/^https?:\/\/[^\s]+$/i.test(raw)) return null;
  try {
    const url = new URL(raw);
    // https://instagram.com@example.com/ のように、別のサイトに見せかけられる
    if (url.username !== '' || url.password !== '') return null;
    return url.protocol === 'https:' || url.protocol === 'http:' ? url : null;
  } catch {
    return null;
  }
}

function urlPattern(): RegExp {
  // 日本語の文では、空白を置かずに句読点やかっこが続くことがある
  return /https?:\/\/[^\s<>"「」『』（）【】［］、。，．！？]+/gi;
}

function findUrls(text: string): string[] {
  // 文の終わりの記号は URL に含めない。閉じかっこは、URL の中に開きかっこがあれば残す
  return (text.match(urlPattern()) ?? []).map((found) => {
    const url = found.replace(/[.,!?;:'*]+$/, '');
    return url.endsWith(')') && !url.includes('(') ? url.slice(0, -1) : url;
  });
}

/** 共有文から URL を除いた、最初の空でない行 */
function findName(texts: readonly string[]): string | null {
  for (const line of texts
    .join('\n')
    .replace(urlPattern(), '')
    .split(/\r\n|\r|\n/)) {
    const name = line.trim();
    if (name !== '') return name.slice(0, MAX_NAME_LENGTH);
  }
  return null;
}
