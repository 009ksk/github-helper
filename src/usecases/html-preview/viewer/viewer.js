/**
 * viewer.js
 *
 * 拡張機能ページ（chrome-extension://）として動作するホスト。
 * content.js が chrome.storage.local に置いたペイロードを取り出し、
 * sandbox.html の iframe に postMessage で渡す。
 *
 * content.js は「クリック直後（ユーザー操作中）」にこのタブを開くため、
 * ペイロードはまだ書き込まれていないことがある。その場合は
 * chrome.storage.onChanged で到着を待つ。
 */
(() => {
  'use strict';

  const KEY = decodeURIComponent(location.hash.slice(1));
  const frame = document.getElementById('ghp-frame');
  const status = document.getElementById('ghp-status');
  const notice = document.getElementById('ghp-notice');
  const noticeText = document.getElementById('ghp-notice-text');

  document.getElementById('ghp-notice-close').addEventListener('click', () => {
    notice.classList.remove('is-visible');
  });

  /** sandbox.html が読み込まれ、メッセージを受け取れる状態になったら解決する */
  const sandboxReady = new Promise((resolve) => {
    window.addEventListener('message', (event) => {
      if (event.data && event.data.type === 'ghp:sandbox-ready') resolve();
    });
    // 念のためのフォールバック（ready メッセージを取りこぼした場合）
    frame.addEventListener('load', () => setTimeout(resolve, 50));
  });

  /** ペイロードの到着を待つ（既にあれば即座に返す） */
  function waitForPayload() {
    return new Promise((resolve) => {
      if (!KEY) {
        resolve({ error: 'プレビューデータのキーが指定されていません。' });
        return;
      }
      const onChanged = (changes, area) => {
        if (area !== 'local' || !changes[KEY] || !changes[KEY].newValue) return;
        chrome.storage.onChanged.removeListener(onChanged);
        resolve(changes[KEY].newValue);
      };
      chrome.storage.onChanged.addListener(onChanged);

      chrome.storage.local.get(KEY, (items) => {
        if (items && items[KEY]) {
          chrome.storage.onChanged.removeListener(onChanged);
          resolve(items[KEY]);
        }
      });
    });
  }

  (async () => {
    const payload = await waitForPayload();

    // 一度使ったペイロードは破棄（storage.local を汚さない）
    if (KEY) chrome.storage.local.remove(KEY);

    if (payload.error) {
      status.textContent = 'プレビューに失敗しました: ' + payload.error;
      return;
    }

    document.title = (payload.title || 'HTML Preview') + ' – Preview';

    if (Array.isArray(payload.warnings) && payload.warnings.length) {
      noticeText.textContent =
        payload.warnings.length +
        ' 件のリソースを取り込めませんでした: ' +
        payload.warnings.slice(0, 3).join(' / ') +
        (payload.warnings.length > 3 ? ' ほか' : '');
      notice.classList.add('is-visible');
      console.warn('[GitHub Helper]', payload.warnings);
    }

    await sandboxReady;
    // 表示前に描画させると window.innerWidth が 0 になり、キャンバスなどが潰れる
    status.classList.add('is-hidden');
    frame.classList.add('is-visible');
    await new Promise((resolve) => requestAnimationFrame(resolve));
    frame.contentWindow.postMessage({ type: 'ghp:render', html: payload.html }, '*');
  })();
})();
