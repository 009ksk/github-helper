/**
 * sandbox.js
 *
 * manifest の `sandbox.pages` に登録されたページで動作する。
 * このページは一意な（opaque な）オリジンを持ち、GitHub の CSP も
 * 拡張機能ページの CSP も継承しない。そのため 'unsafe-inline' が許可され、
 * ユーザーの HTML に含まれるインライン <script> / <style> をそのまま実行できる。
 *
 * viewer.js から postMessage で HTML 文字列を受け取り、自分自身の document を
 * 置き換えることでプレビューを描画する。
 */
(() => {
  'use strict';

  let rendered = false;

  window.addEventListener('message', (event) => {
    const data = event.data;
    if (!data || data.type !== 'ghp:render' || typeof data.html !== 'string') return;
    if (rendered) return;
    rendered = true;

    // document.write で丸ごと置き換える。ここで書き込まれた <script> は
    // sandbox ページの CSP（unsafe-inline 許可）のもとで実行される。
    document.open();
    document.write(data.html);
    document.close();
  });

  // viewer 側に「受信準備完了」を伝える
  if (window.parent && window.parent !== window) {
    window.parent.postMessage({ type: 'ghp:sandbox-ready' }, '*');
  }
})();
