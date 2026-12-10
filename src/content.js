/**
 * content script のハンドラ。設定を読み、DOM の変化と SPA 遷移のたびに
 * 登録された usecase を実行する。content_scripts の最後に読み込む。
 */
(() => {
  'use strict';

  const GHP = (globalThis.GHP ||= {});

  // MutationObserver は自分自身の DOM 変更でも発火するため、
  // requestAnimationFrame でまとめて 1 回だけ実行する（無限ループ防止）。
  let scheduled = false;
  function schedule() {
    // 拡張機能を再読み込みすると、開いていたタブの古いスクリプトは切り離されて API が使えなくなる
    if (!chrome.runtime?.id) {
      observer.disconnect();
      return;
    }
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      for (const usecase of GHP.usecases) {
        if (!GHP.settings.enabled(usecase.setting)) continue;
        try {
          usecase.run();
        } catch (err) {
          GHP.log.error(err);
        }
      }
    });
  }

  GHP.settings.load().then(schedule);
  GHP.settings.onChange(schedule);
  const observer = new MutationObserver(schedule);
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
  });

  // GitHub の SPA 遷移（Turbo / React Router）にも追従する
  for (const event of ['pjax:end', 'turbo:render', 'turbo:load', 'popstate']) {
    window.addEventListener(event, schedule);
  }
})();
