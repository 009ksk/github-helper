/**
 * PR の head ref をどこから取るか。
 *
 * private リポジトリでは
 *   - raw.githubusercontent.com は cookie 認証に非対応
 *   - github.com/…/raw/ は refs/pull/N/head 形式を解決しない
 * のため refs/pull/N/head はどちらの経路でも 404 になる。
 * 実際のコミット SHA かブランチ名に辿り着けることを確認する。
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { loadPage, click, triedUrls } from '../helpers/harness.mjs';
import * as fx from '../helpers/fixtures.mjs';

const CHANGES_URL = `https://github.com/${fx.OWNER}/${fx.REPO}/pull/319/changes`;
const HTML = '<html><head><title>導入ガイド</title></head><body>ok</body></html>';

/** 指定した root だけが 200 を返す private リポジトリを再現する */
async function previewWith(header, okRoot) {
  const encoded = fx.HTML_PATH.split('/').map(encodeURIComponent).join('/');
  const page = await loadPage({
    url: CHANGES_URL,
    body: header + fx.fileTree(),
    fetchImpl: (url) => (url === okRoot + encoded ? { ok: true, status: 200, headers: { get: () => 'text/plain' }, text: async () => HTML } : { ok: false, status: 404, headers: { get: () => null } }),
  });

  const button = page.document.querySelector('.ghp-diff-preview-btn');
  assert.ok(button, 'ボタンが生成されること');
  await click(page.window, button);
  return page;
}

test('埋め込み JSON の headRefOid から取得できる', async () => {
  const { state, tried } = await previewWith(fx.embeddedJson(), fx.githubRawRoot(fx.HEAD_SHA));

  assert.equal(state.payload.error, undefined);
  assert.equal(state.payload.title, '導入ガイド');
  assert.ok(
    triedUrls(tried)[0].includes(fx.HEAD_SHA),
    '最も確実な手掛かりなので最初に試すこと'
  );
  assert.ok(tried.length <= 4, `無駄な試行が多すぎないこと（${tried.length}回）`);
});

test('ブランチ名がコピーボタンの値だけでも取得できる', async () => {
  const { state, tried } = await previewWith(
    fx.prHeaderWithClipboard(),
    fx.githubRawRoot(fx.HEAD_BRANCH)
  );

  assert.equal(state.payload.error, undefined);
  assert.ok(triedUrls(tried).some((url) => url.includes(`/raw/${fx.HEAD_BRANCH}/`)));
});

test('PR ヘッダのブランチリンクから取得でき、base より head を先に試す', async () => {
  const { state, tried } = await previewWith(
    fx.prHeaderWithBranchLinks(),
    fx.githubRawRoot(fx.HEAD_BRANCH)
  );

  assert.equal(state.payload.error, undefined);

  const urls = triedUrls(tried);
  const headIndex = urls.findIndex((url) => url.includes(`/raw/${fx.HEAD_BRANCH}/`));
  const baseIndex = urls.findIndex((url) => url.includes('/raw/main/'));
  assert.notEqual(headIndex, -1, 'head ブランチを試すこと');
  assert.ok(baseIndex === -1 || headIndex < baseIndex, 'base より先に head を試すこと');
});

test('public リポジトリは refs/pull/N/head で取得できる', async () => {
  const { state, tried } = await previewWith('', fx.rawRoot('refs/pull/319/head'));

  assert.equal(state.payload.error, undefined);
  assert.match(triedUrls(tried)[0], /refs\/pull\/319\/head/);
});

test('全候補が失敗したら、試した URL を添えてエラーにする', async () => {
  const page = await loadPage({
    url: CHANGES_URL,
    body: fx.embeddedJson() + fx.fileTree(),
  });
  await click(page.window, page.document.querySelector('.ghp-diff-preview-btn'));

  assert.match(page.state.payload.error, /HTMLを取得できませんでした/);
  assert.match(page.state.payload.error, /HTTP 404/);
  assert.match(page.state.payload.error, /導入ガイド\.html/, 'パスが欠けていないこと');
});
