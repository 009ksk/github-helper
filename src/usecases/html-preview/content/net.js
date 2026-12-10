/**
 * ネットワーク取得の窓口。
 *
 * content script から直接 fetch すると、ページのオリジン（github.com）を
 * 起点とした CORS の制約を受ける。private リポジトリでは
 *   github.com/{owner}/{repo}/raw/… --302--> raw.githubusercontent.com/…
 * というクロスオリジンのリダイレクトが起き、cookie を送るために
 * credentials:'include' を付けると転送先が Access-Control-Allow-Origin: * を
 * 返すため "Failed to fetch"（CORS エラー）になる。
 *
 * 拡張機能オリジンからの fetch なら host_permissions の範囲で CORS の対象外に
 * なり cookie も送れるので、実際の取得は background service worker に任せる。
 */
(() => {
  'use strict';

  const GHP = (globalThis.GHP ||= {});

  /** 拡張機能を再読み込みした直後など、background と話せないときの代替経路 */
  async function fetchFromPage(url, as) {
    const res = await fetch(url, { credentials: 'omit' });
    if (!res.ok) return { ok: false, status: res.status };
    if (as === 'text') return { ok: true, status: res.status, body: await res.text() };

    const blob = await res.blob();
    const body = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error || new Error('read failed'));
      reader.readAsDataURL(blob);
    });
    return { ok: true, status: res.status, body };
  }

  GHP.net = {
    /**
     * @param {string} url
     * @param {'text'|'dataurl'} as
     * @returns {Promise<{ok: boolean, status: number, body?: string, error?: string}>}
     */
    async fetch(url, as) {
      try {
        const res = await chrome.runtime.sendMessage({ type: 'ghp:fetch', url, as });
        return res || { ok: false, status: 0, error: 'background から応答がありません' };
      } catch (err) {
        try {
          return await fetchFromPage(url, as);
        } catch (fallbackErr) {
          return { ok: false, status: 0, error: `${err.message} / ${fallbackErr.message}` };
        }
      }
    },
  };
})();
