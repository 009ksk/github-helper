/**
 * PR ごとのレビュー状態。PR ページが使っている page_data/review_requests から取る。
 */
(() => {
  'use strict';

  const GHP = (globalThis.GHP ||= {});

  /** key: "owner/repo#number" → Promise<'approved' | null> */
  const cache = new Map();

  async function fetchState(repo, number) {
    // このヘッダが無いと 406 になる
    const res = await fetch(`/${repo}/pull/${number}/page_data/review_requests`, {
      headers: { accept: 'application/json', 'x-requested-with': 'XMLHttpRequest' },
    });
    if (!res.ok) return null;
    const data = await res.json();
    const states = (data.completedReviews || []).map((r) => r.state);
    if (states.includes('REVIEW_STATE_CHANGES_REQUESTED')) return null;
    return states.includes('REVIEW_STATE_APPROVED') ? 'approved' : null;
  }

  GHP.reviewState = {
    /** 同じ PR は 1 回だけ取得する */
    get(repo, number) {
      const key = `${repo}#${number}`;
      if (!cache.has(key)) cache.set(key, fetchState(repo, number).catch(() => null));
      return cache.get(key);
    },

    clear() {
      cache.clear();
    },
  };
})();

