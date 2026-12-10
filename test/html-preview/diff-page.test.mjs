/** 差分ページでのファイル検出と、ボタンの挿入位置。 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { loadPage, settle } from '../helpers/harness.mjs';
import * as fx from '../helpers/fixtures.mjs';

const CHANGES_URL = `https://github.com/${fx.OWNER}/${fx.REPO}/pull/319/changes`;
const buttons = (document) => [...document.querySelectorAll('.ghp-diff-preview-btn')];

test('Changes タブ: ツリーと差分パネルで表記が違っても 1 つだけ差し込む', async () => {
  // ツリーは "資料/導入ガイド.html"、パネルは "導入ガイド.html" と粒度が違う
  const { document } = await loadPage({
    url: CHANGES_URL,
    body: fx.fileTree() + fx.diffPanel(),
  });

  const found = buttons(document);
  assert.equal(found.length, 1, 'ボタンは 1 つだけ');
  assert.equal(found[0].dataset.ghpPath, fx.HTML_PATH, 'フルパスを保持すること');
  assert.equal(
    document.querySelector('.Diff-module__diffTargetable .ghp-diff-preview-btn'),
    null,
    '差分パネル側には付けないこと（遅延描画と React の再描画で不安定なため）'
  );
});

test('Changes タブ: ツリー行の中身（item-content）の末尾に入る', async () => {
  const { document } = await loadPage({ url: CHANGES_URL, body: fx.fileTree() });

  const button = buttons(document)[0];
  const content = document.querySelector('.PRIVATE_TreeView-item-content');
  assert.ok(button, 'ボタンが生成されること');
  assert.equal(button.parentElement, content, '<li> 直下だと行の枠外に出て見えなくなる');
  assert.equal(content.lastElementChild, button, 'ファイル名の後ろに置くこと');
  assert.equal(button.textContent, '', 'アイコンのみであること');
  assert.match(button.title, new RegExp(fx.HTML_PATH), 'ツールチップにフルパスを出すこと');
});

test('DOM が変化して再スキャンされてもボタンは増えない', async () => {
  const { window, document } = await loadPage({ url: CHANGES_URL, body: fx.fileTree() });

  document.body.appendChild(window.document.createElement('div'));
  await settle(150);

  assert.equal(buttons(document).length, 1);
});

test('ファイルツリーのサイドバーそのものには付けない', async () => {
  const { document } = await loadPage({
    url: CHANGES_URL,
    body: fx.fileTree() + fx.diffPanel(),
  });

  // ツリー行への挿入は Changes タブ専用の意図的な経路。
  // それ以外の探索経路がツリーを拾っていないことを、ボタン総数で確認する。
  assert.equal(buttons(document).length, 1);
});

test('旧 UI の Files changed: 差分ヘッダのアクション群に入り、HTML 以外は無視する', async () => {
  const { document } = await loadPage({
    url: `https://github.com/${fx.OWNER}/${fx.REPO}/pull/42/files`,
    body:
      fx.legacyDiffFile('docs/index.html') +
      '<div class="file" data-tagsearch-path="src/app.ts"><div class="file-header" data-path="src/app.ts"></div></div>',
  });

  const found = buttons(document);
  assert.equal(found.length, 1, 'HTML ファイルの分だけ差し込むこと');
  assert.equal(found[0].dataset.ghpPath, 'docs/index.html');
  assert.equal(found[0].parentElement.className, 'file-actions');
});

test('commit ページと compare ページでも差し込む', async () => {
  const commit = await loadPage({
    url: `https://github.com/${fx.OWNER}/${fx.REPO}/commit/${fx.HEAD_SHA}`,
    body: fx.legacyDiffFile('docs/index.html'),
  });
  assert.equal(buttons(commit.document).length, 1);

  const compare = await loadPage({
    url: `https://github.com/${fx.OWNER}/${fx.REPO}/compare/main...${fx.HEAD_BRANCH}`,
    body: fx.legacyDiffFile('docs/index.html'),
  });
  assert.equal(buttons(compare.document).length, 1);
});

test('差分ページ以外では何も差し込まない', async () => {
  const { document } = await loadPage({
    url: `https://github.com/${fx.OWNER}/${fx.REPO}/pull/319`,
    body: fx.fileTree(),
  });
  assert.equal(buttons(document).length, 0);
});

test('Changes タブ（2026-12）: data-file-path を持つボタンの中には入れず、ファイル名の見出しの直後に置く', async () => {
  const { document } = await loadPage({
    url: CHANGES_URL,
    body: fx.fileTree() + fx.diffHeader2026(),
  });

  const found = buttons(document);
  assert.equal(found.length, 1, 'ボタンは 1 つだけ');
  assert.equal(found[0].parentElement.closest('button'), null, 'ボタンの中に入れないこと');
  assert.equal(
    found[0].previousElementSibling?.tagName,
    'H3',
    '見出しは direction: rtl なので、中ではなく直後に置くこと'
  );
});
