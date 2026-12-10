/** ツールバーのポップアップで機能ごとの ON/OFF を切り替える。 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { JSDOM } from 'jsdom';

import { settle } from './helpers/harness.mjs';

const ROOT = new URL('../', import.meta.url);
const readText = (relative) => fs.readFileSync(new URL(relative, ROOT), 'utf8');

async function openPopup(saved) {
  const stored = { ...saved };
  const opened = [];
  const dom = new JSDOM(readText('src/popup/popup.html'), { runScripts: 'outside-only' });
  const { window } = dom;
  window.chrome = {
    runtime: { openOptionsPage: () => opened.push('options') },
    storage: {
      onChanged: { addListener: () => {} },
      sync: {
        get: async (defaults) => ({ ...defaults, ...stored }),
        set: async (items) => Object.assign(stored, items),
      },
    },
  };
  // popup.html に書かれた順に読み込む（共有の設定モジュールも含む）
  for (const script of window.document.querySelectorAll('script[src]')) {
    window.eval(readText(new URL(script.getAttribute('src'), new URL('src/popup/', ROOT)).pathname.slice(new URL(ROOT).pathname.length)));
  }
  await settle();
  return { document: window.document, window, stored, opened };
}

test('保存済みの設定をチェックボックスに反映し、切り替えると保存する', async () => {
  const { document, window, stored } = await openPopup({ reviewMarks: false });

  const preview = document.querySelector('input[name="preview"]');
  const reviewMarks = document.querySelector('input[name="reviewMarks"]');
  assert.equal(preview.checked, true, '未保存の項目は ON');
  assert.equal(reviewMarks.checked, false);

  reviewMarks.checked = true;
  reviewMarks.dispatchEvent(new window.Event('change', { bubbles: true }));
  await settle();

  assert.equal(stored.reviewMarks, true);
});

test('「使い方」から説明ページ（オプションページ）を開く', async () => {
  const { document, window, opened } = await openPopup({});

  const link = document.querySelector('a[data-action="help"]');
  assert.ok(link, '「使い方」リンクがあること');
  link.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));

  assert.deepEqual(opened, ['options']);
});
