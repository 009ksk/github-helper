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
  const dom = new JSDOM(readText('src/popup/popup.html'), { runScripts: 'outside-only' });
  const { window } = dom;
  window.chrome = {
    storage: {
      sync: {
        get: async (defaults) => ({ ...defaults, ...stored }),
        set: async (items) => Object.assign(stored, items),
      },
    },
  };
  window.eval(readText('src/popup/popup.js'));
  await settle();
  return { document: window.document, window, stored };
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
