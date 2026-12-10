/**
 * PR 一覧の行の読み取りと、承認マークの描画。
 */
(() => {
  'use strict';

  const GHP = (globalThis.GHP ||= {});

  const MARK_CLASS = 'ghp-review-mark';

  function rows() {
    const result = [];
    for (const link of document.querySelectorAll('a[data-testid="listitem-title-link"]')) {
      if (link.hostname !== location.hostname) continue;
      const m = link.pathname.match(/^\/([^/]+\/[^/]+)\/pull\/(\d+)/);
      const row = link.closest('li');
      if (m && row) result.push({ row, repo: m[1], number: m[2] });
    }
    return result;
  }

  const SUCCESS = 'var(--fgColor-success, #1a7f37)';
  const DANGER = 'var(--fgColor-danger, #d1242f)';

  /** octicon check-circle-fill-16（GitHub が Compact 表示の Approved に使うもの） */
  function checkCircleIcon() {
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'octicon octicon-check-circle-fill');
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('width', '16');
    svg.setAttribute('height', '16');
    svg.setAttribute('fill', 'currentColor');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(NS, 'path');
    path.setAttribute(
      'd',
      'M8 16A8 8 0 1 1 8 0a8 8 0 0 1 0 16Zm3.78-9.72a.751.751 0 0 0-.018-1.042.751.751 0 0 0-1.042-.018L6.75 9.19 5.28 7.72a.751.751 0 0 0-1.042.018.751.751 0 0 0-.018 1.042l2 2a.75.75 0 0 0 1.06 0Z'
    );
    svg.append(path);
    return svg;
  }

  function createDot(color) {
    const dot = document.createElement('span');
    dot.className = 'ghp-review-dot';
    dot.textContent = '●';
    dot.style.color = color;
    dot.style.margin = '0 4px';
    return dot;
  }

  /** GitHub 標準のレビュー判定は文字だけなので丸を足す */
  function decorateNativeDecision(row) {
    const button = row.querySelector('[data-testid="review-decision-icon"] button');
    if (!button || button.parentNode.querySelector('.ghp-review-dot')) return;
    if (/Changes requested/.test(button.textContent)) button.before(createDot(DANGER));
    else if (/Approved/.test(button.textContent)) button.before(createDot(SUCCESS));
  }

  /** 必須承認ありのリポジトリでは GitHub がレビュー判定を出すので、自前のマークは要らない */
  function hasNativeDecision(row) {
    return !!row.querySelector(
      '[data-testid="review-decision-icon"],[data-testid="review-decision-compact"]'
    );
  }

  function render(row, state) {
    const compactCell = row.querySelector('[class*="metadataReview"]');
    const anchor = row.querySelector('[data-testid="timestamp-container"]');
    const placed = compactCell
      ? compactCell.querySelector(`.${MARK_CLASS}`)
      : anchor?.nextElementSibling?.classList.contains(MARK_CLASS);
    if (state === 'approved' && placed) return;

    // 表示密度の切り替えなどで React が li を使い回すと、前の表示用のマークが残る
    for (const old of row.querySelectorAll(`.${MARK_CLASS}`)) {
      if (old.parentElement.matches('[class*="metadataReview"]')) {
        old.parentElement.style.fontSize = '';
      }
      old.remove();
    }
    if (state !== 'approved') return;

    const mark = document.createElement('span');
    mark.className = MARK_CLASS;
    mark.dataset.state = state;

    if (compactCell) {
      mark.append(checkCircleIcon());
      mark.title = 'Approved';
      mark.style.fontSize = '14px';
      mark.style.color = SUCCESS;
      // React 管理の「—」を消すと再描画で React が落ちるので、文字サイズで隠す
      compactCell.style.fontSize = '0px';
      compactCell.append(mark);
      return;
    }

    if (!anchor) return;
    mark.style.marginLeft = '4px';
    mark.append('·', createDot(SUCCESS), 'Approved');
    anchor.after(mark);
  }

  GHP.reviewMarks = { rows, decorateNativeDecision, hasNativeDecision, render };
})();
