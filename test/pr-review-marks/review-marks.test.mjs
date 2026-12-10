/**
 * PR 一覧の承認マーク。
 *
 * 必須承認数 0 のリポジトリでは GitHub が一覧に Approved を出さないため、
 * PR ごとの page_data/review_requests からレビュー状態を取って補う。
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { loadPage, notFound, settle } from '../helpers/harness.mjs';
import * as fx from '../helpers/fixtures.mjs';

const LIST_URL = `https://github.com/${fx.OWNER}/${fx.REPO}/pulls`;

const jsonResponse = (data) => ({
  ok: true,
  status: 200,
  headers: { get: () => 'application/json' },
  json: async () => data,
});

/** PR 番号ごとのレビュー状態を返す window.fetch。呼ばれた URL を calls に積む */
function reviewServer(byNumber) {
  const calls = [];
  const pageFetch = (url) => {
    calls.push(url);
    const m = url.match(/\/pull\/(\d+)\/page_data\/review_requests$/);
    const data = m && byNumber[m[1]];
    return data ? jsonResponse(data) : notFound();
  };
  return { calls, pageFetch };
}

test('Comfortable: 承認済みの PR に Approved を出す', async () => {
  const { pageFetch } = reviewServer({ 1: fx.reviewRequests('APPROVED') });
  const { document } = await loadPage({
    url: LIST_URL,
    body: fx.prList([fx.prRowComfortable(1)]),
    pageFetch,
  });

  const mark = document.querySelector('.ghp-review-mark');
  assert.ok(mark, 'マークが差し込まれること');
  assert.equal(mark.dataset.state, 'approved');
  assert.match(mark.textContent, /Approved/);
  assert.equal(
    mark.previousElementSibling?.dataset.testid,
    'timestamp-container',
    'GitHub 標準のレビュー判定と同じ位置（作成者の直後）に出ること'
  );
});

test('Changes requested を含む PR や未レビューの PR には Approved を出さない', async () => {
  const { pageFetch } = reviewServer({
    1: fx.reviewRequests('APPROVED', 'CHANGES_REQUESTED'),
    2: fx.reviewRequests('COMMENTED'),
  });
  const { document } = await loadPage({
    url: LIST_URL,
    body: fx.prList([fx.prRowComfortable(1, 'Changes requested'), fx.prRowComfortable(2)]),
    pageFetch,
  });

  assert.equal(document.querySelector('.ghp-review-mark[data-state="approved"]'), null);
});

test('Compact: 承認済みの PR はレビュー列の「—」をマークに置き換える', async () => {
  const { pageFetch } = reviewServer({ 1: fx.reviewRequests('APPROVED') });
  const { document } = await loadPage({
    url: LIST_URL,
    body: fx.prList([fx.prRowCompact(1)]),
    pageFetch,
  });

  const cell = document.querySelector('[class*="metadataReview"]');
  const mark = cell.querySelector('.ghp-review-mark');
  assert.ok(mark, 'レビュー列に差し込まれること');
  assert.equal(mark.dataset.state, 'approved');
  // React 管理のテキストノードは消さず、セルの文字サイズで隠す
  assert.equal(cell.style.fontSize, '0px', '「—」は見えなくすること');
  assert.notEqual(mark.style.fontSize, '0px');
  assert.match(mark.style.color, /success/, 'GitHub の成功色を使うこと');
  assert.ok(mark.querySelector('svg.octicon-check-circle-fill'), 'GitHub と同じ check-circle-fill アイコンを使うこと');
});

test('Comfortable: Approved の文字の左に緑の丸を付ける', async () => {
  const { pageFetch } = reviewServer({ 1: fx.reviewRequests('APPROVED') });
  const { document } = await loadPage({
    url: LIST_URL,
    body: fx.prList([fx.prRowComfortable(1)]),
    pageFetch,
  });

  const dot = document.querySelector('.ghp-review-mark .ghp-review-dot');
  assert.ok(dot, '丸が付くこと');
  assert.match(dot.style.color, /success/, 'GitHub の成功色を使うこと');
  assert.ok(
    dot.compareDocumentPosition(document.querySelector('.ghp-review-mark').lastChild) &
      dot.DOCUMENT_POSITION_FOLLOWING,
    '丸は文字の左に置くこと'
  );
});

test('Comfortable: GitHub 標準の Changes requested の文字の左に赤い丸を付ける', async () => {
  const { document } = await loadPage({
    url: LIST_URL,
    body: fx.prList([fx.prRowComfortable(1, 'Changes requested')]),
  });

  const decision = document.querySelector('[data-testid="review-decision-icon"]');
  const dot = decision.querySelector('.ghp-review-dot');
  assert.ok(dot, '丸が付くこと');
  assert.match(dot.style.color, /danger/, 'GitHub の危険色を使うこと');
  assert.ok(
    dot.compareDocumentPosition(decision.querySelector('button')) & dot.DOCUMENT_POSITION_FOLLOWING,
    '丸は文字の左に置くこと'
  );
});

test('再描画で何度走っても、同じ PR は 1 回しか取得せずマークも 1 つ', async () => {
  const { calls, pageFetch } = reviewServer({ 1: fx.reviewRequests('APPROVED') });
  const { document } = await loadPage({
    url: LIST_URL,
    body: fx.prList([fx.prRowComfortable(1)]),
    pageFetch,
  });

  document.body.append(document.createElement('div'));
  await settle();

  assert.equal(calls.length, 1);
  assert.equal(document.querySelectorAll('.ghp-review-mark').length, 1);
});

test('PR 一覧以外のページではレビュー状態を取りに行かない', async () => {
  const { calls, pageFetch } = reviewServer({ 1: fx.reviewRequests('APPROVED') });
  await loadPage({
    url: `https://github.com/${fx.OWNER}/${fx.REPO}/pull/1`,
    body: fx.prList([fx.prRowComfortable(1)]),
    pageFetch,
  });

  assert.equal(calls.length, 0);
});

test('SPA 遷移で一覧に戻ったら取り直し、その間に付いた承認を反映する', async () => {
  const reviews = { 1: fx.reviewRequests('COMMENTED') };
  const { calls, pageFetch } = reviewServer(reviews);
  const { window, document } = await loadPage({
    url: LIST_URL,
    body: fx.prList([fx.prRowComfortable(1)]),
    pageFetch,
  });
  assert.equal(document.querySelector('.ghp-review-mark'), null);

  reviews[1] = fx.reviewRequests('APPROVED');
  window.history.pushState({}, '', `${LIST_URL}?q=is%3Aopen`);
  document.body.append(document.createElement('div'));
  await settle();

  assert.equal(calls.length, 2);
  assert.ok(document.querySelector('.ghp-review-mark[data-state="approved"]'));
});

test('承認マークを OFF にしたら、取得もマークもしない', async () => {
  const { calls, pageFetch } = reviewServer({ 1: fx.reviewRequests('APPROVED') });
  const { document } = await loadPage({
    url: LIST_URL,
    body: fx.prList([fx.prRowComfortable(1, 'Changes requested')]),
    pageFetch,
    settings: { reviewMarks: false },
  });

  assert.equal(calls.length, 0);
  assert.equal(document.querySelector('.ghp-review-mark, .ghp-review-dot'), null);
});

test('PR ページで承認してから同じ一覧 URL に戻ったら、取り直して反映する', async () => {
  const reviews = { 1: fx.reviewRequests('COMMENTED') };
  const { calls, pageFetch } = reviewServer(reviews);
  const { window, document } = await loadPage({
    url: LIST_URL,
    body: fx.prList([fx.prRowComfortable(1)]),
    pageFetch,
  });

  window.history.pushState({}, '', `https://github.com/${fx.OWNER}/${fx.REPO}/pull/1`);
  document.body.append(document.createElement('div'));
  await settle();

  reviews[1] = fx.reviewRequests('APPROVED');
  window.history.pushState({}, '', LIST_URL);
  document.body.append(document.createElement('div'));
  await settle();

  assert.equal(calls.length, 2);
  assert.ok(document.querySelector('.ghp-review-mark[data-state="approved"]'));
});

test('表示密度を切り替えて行の要素が使い回されても、新しい表示にマークを付け直す', async () => {
  const { pageFetch } = reviewServer({ 1: fx.reviewRequests('APPROVED') });
  const { document } = await loadPage({
    url: LIST_URL,
    body: fx.prList([fx.prRowComfortable(1)]),
    pageFetch,
  });
  assert.ok(document.querySelector('.ghp-review-mark'));

  // React は li を残したまま中身だけ Compact の構造に差し替える。古いマークは li に残る
  const li = document.querySelector('li');
  const compact = new document.defaultView.DOMParser()
    .parseFromString(fx.prRowCompact(1), 'text/html')
    .querySelector('[class*="metadataContainer"]');
  li.append(compact);
  await settle();

  const cell = document.querySelector('[class*="metadataReview"]');
  assert.ok(cell.querySelector('.ghp-review-mark'), 'Compact のレビュー列にマークが付くこと');
  assert.equal(document.querySelectorAll('.ghp-review-mark').length, 1, '古いマークは残さないこと');
});

test('必須承認ありのリポジトリで GitHub が Approved を出している行は、二重に出さず緑の丸だけ足す', async () => {
  const { pageFetch } = reviewServer({ 1: fx.reviewRequests('APPROVED'), 2: fx.reviewRequests('APPROVED') });
  const { document } = await loadPage({
    url: LIST_URL,
    body: fx.prList([fx.prRowComfortable(1, 'Approved'), fx.prRowCompact(2, 'Approved')]),
    pageFetch,
  });

  assert.equal(document.querySelectorAll('.ghp-review-mark').length, 0, '自前の Approved は出さないこと');
  const dot = document.querySelector('[data-testid="review-decision-icon"] .ghp-review-dot');
  assert.ok(dot, 'GitHub の Approved に丸を足すこと');
  assert.match(dot.style.color, /success/);
});

test('GitHub のレビュー判定が後から描画されたら、自前のマークは外す', async () => {
  const { pageFetch } = reviewServer({ 1: fx.reviewRequests('APPROVED') });
  const { document } = await loadPage({
    url: LIST_URL,
    body: fx.prList([fx.prRowComfortable(1)]),
    pageFetch,
  });
  assert.ok(document.querySelector('.ghp-review-mark'), '判定が無い間は自前で出す');

  document.querySelector('[data-testid="timestamp-container"]').insertAdjacentHTML(
    'afterend',
    '<span data-testid="review-decision-icon"><button><span>Approved</span></button></span>'
  );
  await settle();

  assert.equal(document.querySelector('.ghp-review-mark'), null);
});

test('拡張機能を再読み込みして古い content script が切り離されたら、もう動かない', async () => {
  const { calls, pageFetch } = reviewServer({ 1: fx.reviewRequests('APPROVED') });
  const { window, document } = await loadPage({
    url: LIST_URL,
    body: fx.prList([fx.prRowComfortable(1)]),
    pageFetch,
  });
  assert.equal(calls.length, 1);

  // 切り離されると chrome.runtime.id が無くなり、API を呼ぶと "Extension context invalidated" になる
  delete window.chrome.runtime.id;
  window.history.pushState({}, '', `${LIST_URL}?q=is%3Aclosed`);
  document.body.append(document.createElement('div'));
  await settle();

  assert.equal(calls.length, 1, '取得も描画もしないこと');
});
