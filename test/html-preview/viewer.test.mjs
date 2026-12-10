/** プレビュータブ（viewer）が sandbox に HTML を渡すまで。 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { JSDOM } from 'jsdom';

import { settle } from '../helpers/harness.mjs';

const VIEWER = new URL('../../src/usecases/html-preview/viewer/', import.meta.url);
const readText = (name) => fs.readFileSync(new URL(name, VIEWER), 'utf8');

test('sandbox に HTML を渡す時点で iframe が表示されている（幅 0 で描画させない）', async () => {
  const KEY = 'ghp-preview:test';
  const dom = new JSDOM(readText('viewer.html').replace('<script src="viewer.js"></script>', ''), {
    url: `chrome-extension://test/viewer.html#${encodeURIComponent(KEY)}`,
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  });
  const { window } = dom;
  window.chrome = {
    storage: {
      local: {
        get: (key, callback) => callback({ [KEY]: { html: '<canvas></canvas>', warnings: [] } }),
        remove: () => {},
      },
      onChanged: { addListener: () => {}, removeListener: () => {} },
    },
  };

  const frame = window.document.getElementById('ghp-frame');
  const posted = [];
  frame.contentWindow.postMessage = (message) =>
    posted.push({ type: message.type, visible: frame.classList.contains('is-visible') });

  window.eval(readText('viewer.js'));
  window.postMessage({ type: 'ghp:sandbox-ready' }, '*');
  await settle(200);

  assert.deepEqual(posted, [{ type: 'ghp:render', visible: true }]);
});
