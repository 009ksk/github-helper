/** ファイル表示ページ（/blob/…）でのボタン生成と、相対パスの解決。 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { loadPage, click, serveFiles, triedUrls } from '../helpers/harness.mjs';
import * as fx from '../helpers/fixtures.mjs';

const blobUrl = (ref, path) =>
  `https://github.com/${fx.OWNER}/${fx.REPO}/blob/${ref}/` +
  path.split('/').map(encodeURIComponent).join('/');

test('ツールバーのアイコン群の末尾に、アイコンのみのボタンを差し込む', async () => {
  const { document } = await loadPage({
    url: blobUrl('main', fx.HTML_PATH),
    body: fx.blobToolbar(),
  });

  const button = document.getElementById('ghp-preview-btn');
  assert.ok(button, 'ボタンが生成されること');
  assert.equal(button.textContent.trim(), '', 'ラベルを持たないこと');
  assert.ok(button.querySelector('svg'), 'アイコンを持つこと');
  assert.equal(
    button.previousElementSibling.getAttribute('data-testid'),
    'download-raw-button',
    'ドロップダウンの手前に入ること'
  );
  assert.match(button.style.color, /accent/, '拡張機能製と分かるアクセント色であること');
  assert.match(button.title, /HTML プレビュー/);

  for (const attr of ['href', 'data-hotkey', 'data-testid', 'aria-describedby']) {
    assert.equal(button.hasAttribute(attr), false, `複製元の ${attr} を引き継がないこと`);
  }
});

test('HTML 以外のファイルや差分ページではボタンを出さない', async () => {
  const { document } = await loadPage({
    url: blobUrl('main', 'src/app.ts'),
    body: fx.blobToolbar(),
  });
  assert.equal(document.getElementById('ghp-preview-btn'), null);
});

test('private リポジトリでも github.com 経由に切り替えて全リソースを解決する', async () => {
  // raw.githubusercontent.com は cookie 認証に非対応なので private では 404 になる
  const root = fx.githubRawRoot(fx.HEAD_SHA);
  const files = {
    [fx.HTML_PATH]: `<html><head><title>導入ガイド</title>
      <link rel="stylesheet" href="style.css"></head>
      <body><img src="../共通/logo.png"><a href="別紙.html">別紙</a></body></html>`,
    '資料/style.css': 'body{background:url(../共通/bg.png)}',
    '共通/logo.png': 'LOGO-BYTES',
    '共通/bg.png': 'BG-BYTES',
  };

  const { window, document, state, tried } = await loadPage({
    url: blobUrl(fx.HEAD_SHA, fx.HTML_PATH),
    body: fx.blobToolbar(),
    fetchImpl: serveFiles(root, files),
  });

  await click(window, document.getElementById('ghp-preview-btn'));

  assert.equal(state.payload.error, undefined, '取得に失敗しないこと');
  assert.equal(state.payload.title, '導入ガイド', '<title> を拾うこと');
  // warnings は jsdom 側の realm で作られた配列なので deepEqual は使えない
  assert.equal(state.payload.warnings.length, 0, `取得漏れが無いこと: ${state.payload.warnings}`);

  const html = state.payload.html;
  assert.match(html, /<style>/, 'CSS がインライン化されること');
  assert.match(html, /url\("data:image\/png;base64,/, 'CSS 内の画像が data URL になること');
  assert.match(html, /<img src="data:image\/png;base64,/, '画像が data URL になること');
  assert.match(
    html,
    new RegExp(`href="https://github.com/${fx.OWNER}/${fx.REPO}/blob/`),
    'リポジトリ内リンクは github.com のページ URL に変換されること'
  );

  assert.ok(
    tried.some(([url]) => url.startsWith(root)),
    'cookie が効く github.com 経由で取得できていること'
  );
  assert.ok(
    tried.every(([, credentials]) => credentials === 'include'),
    'GitHub のホストには cookie を送ること'
  );
});

test('ルート相対パスをリポジトリルート基準で解決する', async () => {
  const root = fx.rawRoot('main');
  const files = {
    [fx.HTML_PATH]: '<html><head><link rel="stylesheet" href="/assets/app.css"></head><body></body></html>',
    'assets/app.css': 'html{margin:0}',
  };

  const { window, document, state, tried } = await loadPage({
    url: blobUrl('main', fx.HTML_PATH),
    body: fx.blobToolbar(),
    fetchImpl: serveFiles(root, files),
  });

  await click(window, document.getElementById('ghp-preview-btn'));

  assert.equal(state.payload.error, undefined);
  assert.match(state.payload.html, /html\{margin:0\}/, 'ルート相対の CSS が展開されること');
  assert.ok(
    triedUrls(tried).some((url) => url === `${root}assets/app.css`),
    'ホスト直下ではなくリポジトリルート基準で解決すること'
  );
});

test('取得できなかったリソースは警告として残し、元の URL を保つ', async () => {
  const root = fx.rawRoot('main');
  const files = {
    [fx.HTML_PATH]: '<html><body><img src="missing.png"></body></html>',
  };

  const { window, document, state } = await loadPage({
    url: blobUrl('main', fx.HTML_PATH),
    body: fx.blobToolbar(),
    fetchImpl: serveFiles(root, files),
  });

  await click(window, document.getElementById('ghp-preview-btn'));

  assert.equal(state.payload.error, undefined, '本体が取れていれば失敗にはしないこと');
  assert.equal(state.payload.warnings.length, 1, '取得漏れを警告に残すこと');
  assert.match(state.payload.warnings[0], /missing\.png/);
  assert.match(state.payload.html, /src="https:\/\/raw\.githubusercontent\.com\/.+missing\.png"/);
});

test('プレビューを OFF にしたらボタンを出さない', async () => {
  const { document } = await loadPage({
    url: blobUrl('main', fx.HTML_PATH),
    body: fx.blobToolbar(),
    settings: { preview: false },
  });
  assert.equal(document.getElementById('ghp-preview-btn'), null);
});

test('defer 付きのスクリプトはインライン化すると defer が効かないので、body の末尾に移す', async () => {
  const root = fx.rawRoot('main');
  const files = {
    [fx.HTML_PATH]: `<html><head>
      <script src="a.js" defer></script><script src="b.js" defer></script>
      </head><body><img id="target"></body></html>`,
    '資料/a.js': 'window.order = ["a"];',
    '資料/b.js': 'window.order.push("b");',
  };

  const { window, document, state } = await loadPage({
    url: blobUrl('main', fx.HTML_PATH),
    body: fx.blobToolbar(),
    fetchImpl: serveFiles(root, files),
  });
  await click(window, document.getElementById('ghp-preview-btn'));

  const html = state.payload.html;
  const target = html.indexOf('id="target"');
  const a = html.indexOf('window.order = ["a"]');
  const b = html.indexOf('window.order.push("b")');
  assert.ok(target < a && a < b, '本文より後ろに、元の順番のまま並ぶこと');
  assert.doesNotMatch(html, /<head>[\s\S]*window\.order[\s\S]*<\/head>/, 'head には残さないこと');
});
