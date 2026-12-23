import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  describeService,
  isOpenableUrl,
  normalizeUrl,
  parseSharedItems,
  type SharedItem,
} from './shared-link.ts';

const text = (value: string): SharedItem => ({ shareType: 'text', value });
const url = (value: string): SharedItem => ({ shareType: 'url', value });

// 実機で届いた形。ID や店名は架空のもの
test('Instagram: url だけが届く', () => {
  assert.deepEqual(parseSharedItems([url('https://www.instagram.com/p/EXAMPLE/?avpt=abc')]), {
    url: 'https://www.instagram.com/p/EXAMPLE/',
    nameHint: null,
  });
});

test('食べログ: 店名、電話番号、住所、URL が 1 つの文で届く', () => {
  const shared =
    '二代目 見本商店\n03-0000-0000\n東京都見本区見本1-2-3\nhttps://tabelog.com/tokyo/A0000/A000000/00000000/';
  const expected = {
    url: 'https://tabelog.com/tokyo/A0000/A000000/00000000/',
    nameHint: '二代目 見本商店',
  };
  assert.deepEqual(parseSharedItems([text(shared)]), expected);
  assert.deepEqual(parseSharedItems([text(shared.replaceAll('\n', '\r\n'))]), expected);
});

test('Google マップ: 空の文と url が届く。順番は問わない', () => {
  const link = url('https://maps.app.goo.gl/EXAMPLE?g_st=com.example.app.ShareExtension');
  const expected = { url: 'https://maps.app.goo.gl/EXAMPLE', nameHint: null };
  for (const empty of ['', ' ', '\n', ' \r\n\u3000']) {
    assert.deepEqual(parseSharedItems([text(empty), link]), expected);
    assert.deepEqual(parseSharedItems([link, text(empty)]), expected);
  }
});

test('店名を使うのは食べログだけ', () => {
  for (const link of [
    'https://maps.app.goo.gl/EXAMPLE',
    'https://www.instagram.com/p/EXAMPLE/',
    'https://example.com/',
    'https://tabelog.com.example.com/',
  ]) {
    assert.deepEqual(parseSharedItems([text(`見本食堂\n${link}`)]), { url: link, nameHint: null });
  }
});

test('食べログで店名がないとき', () => {
  const link = 'https://tabelog.com/tokyo/A0000/A000000/00000000/';
  assert.deepEqual(parseSharedItems([url(link)]), { url: link, nameHint: null });
  assert.deepEqual(parseSharedItems([text(`\n${link}\n`)]), { url: link, nameHint: null });
  assert.equal(parseSharedItems([url(link), text('見本食堂')]).nameHint, '見本食堂');
});

test('同じリンクが url と文の両方で届いても 1 つにする', () => {
  const link = 'https://www.instagram.com/reel/EXAMPLE/';
  assert.equal(parseSharedItems([text(`${link}?igsh=x`), url(`${link}?igsh=y`)]).url, link);
});

test('リンクがない、使えない', () => {
  const none = { url: null, nameHint: null };
  assert.deepEqual(parseSharedItems([]), none);
  assert.deepEqual(parseSharedItems([text('')]), none);
  assert.deepEqual(parseSharedItems([text('見本食堂\n03-0000-0000')]), none);
  assert.deepEqual(parseSharedItems([url('file:///a.jpg'), url('')]), none);
  // 使えないものは飛ばして、次を見る
  assert.equal(
    parseSharedItems([url('tabemap://x'), text('https://example.com/a')]).url,
    'https://example.com/a',
  );
});

test('文の中の URL', () => {
  const cases: [string, string][] = [
    ['ここ！https://example.com/a。おいしい', 'https://example.com/a'],
    ['「https://example.com/a」', 'https://example.com/a'],
    ['(https://example.com/a)', 'https://example.com/a'],
    ['https://example.com/a_(b) を見て', 'https://example.com/a_(b)'],
    ['See https://example.com/a?x=1.', 'https://example.com/a?x=1'],
    ['https://example.com/1 https://example.com/2', 'https://example.com/1'],
    ['HTTPS://EXAMPLE.COM/A', 'https://example.com/A'],
  ];
  for (const [shared, expected] of cases) {
    assert.equal(parseSharedItems([text(shared)]).url, expected, shared);
  }
});

test('追跡用と分かっている引数だけを落とす', () => {
  const cases: [string, string][] = [
    [
      'https://example.com/?utm_source=a&b=%20c+d&UTM_Medium=x&fbclid=1&gclid=2',
      'https://example.com/?b=%20c+d',
    ],
    [
      'https://www.instagram.com/p/X/?img_index=2&igsh=a&igshid=b',
      'https://www.instagram.com/p/X/?img_index=2',
    ],
    // ほかのサイトでは、意味のある引数かもしれない
    ['https://example.com/?igsh=1&avpt=2&g_st=3', 'https://example.com/?igsh=1&avpt=2&g_st=3'],
    [
      'https://www.google.com/maps/place/X?g_st=a&hl=ja',
      'https://www.google.com/maps/place/X?hl=ja',
    ],
    ['https://www.google.com/search?q=a&g_st=b', 'https://www.google.com/search?q=a&g_st=b'],
    ['https://example.com/a#b', 'https://example.com/a#b'],
    ['https://example.com?', 'https://example.com/'],
  ];
  for (const [raw, expected] of cases) {
    const normalized = normalizeUrl(raw);
    assert.equal(normalized, expected);
    // もう一度整えても変わらない（重複を見つけるため）
    assert.equal(normalizeUrl(expected), expected);
  }
});

test('保存も、開くこともできないもの', () => {
  for (const raw of [
    'javascript:alert(1)',
    'ftp://example.com/',
    'https://',
    'https://example.com/a b',
    'https://example.com/\nx',
    'https://instagram.com@example.com/',
    '',
  ]) {
    assert.equal(normalizeUrl(raw), null, raw);
    assert.equal(isOpenableUrl(raw), false, raw);
  }
});

test('長さの上限は 2,048 バイト', () => {
  const base = 'https://example.com/';
  assert.equal(normalizeUrl(base + 'a'.repeat(2048 - base.length))?.length, 2048);
  assert.equal(normalizeUrl(base + 'a'.repeat(2049 - base.length)), null);
  // 日本語は 1 文字が 9 文字（%E3%81%82）になる
  assert.equal(normalizeUrl(base + 'あ'.repeat(300)), null);
});

test('サービス名。偽のホスト名はそのまま出す', () => {
  const cases: [string, string][] = [
    ['https://www.instagram.com/p/X/', 'Instagram'],
    ['https://instagram.com/x', 'Instagram'],
    ['https://instagram.com.example.com/', 'instagram.com.example.com'],
    ['https://notinstagram.com/', 'notinstagram.com'],
    ['https://s.tabelog.com/x', '食べログ'],
    ['https://maps.app.goo.gl/X', 'Google マップ'],
    ['https://goo.gl/maps/X', 'Google マップ'],
    ['https://goo.gl/X', 'goo.gl'],
    ['https://maps.google.com/?q=x', 'Google マップ'],
    ['https://www.google.co.jp/maps?q=x', 'Google マップ'],
    ['https://google.com.example.com/maps', 'google.com.example.com'],
    ['https://www.google.com/mapsx', 'www.google.com'],
  ];
  for (const [link, expected] of cases) assert.equal(describeService(link), expected, link);
});
