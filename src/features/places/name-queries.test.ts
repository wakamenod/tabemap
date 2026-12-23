import assert from 'node:assert/strict';
import { test } from 'node:test';

import { toNameQueries } from './name-queries.ts';

test('店名を、試す順に減らす', () => {
  const cases: [string, string[]][] = [
    ['見本食堂', ['見本食堂']],
    ['二代目 見本商店', ['二代目 見本商店', '見本商店', '二代目']],
    ['見本商店 はなれ', ['見本商店 はなれ', '見本商店', 'はなれ']],
    ['見本 渋谷店', ['見本 渋谷店', '見本']],
    ['麺処　見本亭 本店', ['麺処 見本亭 本店', '麺処 見本亭', '見本亭', '麺処']],
    ['見本（みほん）', ['見本（みほん）', '見本']],
    ['【旧店名】見本 (MIHON) 渋谷店', ['【旧店名】見本 (MIHON) 渋谷店', '見本 渋谷店', '見本']],
    ['  ', []],
  ];
  for (const [name, expected] of cases) assert.deepEqual(toNameQueries(name), expected, name);
});
