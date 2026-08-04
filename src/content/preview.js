/** プレビューの組み立てとタブの起動。 */
(() => {
  'use strict';

  const GHP = (globalThis.GHP ||= {});

  /** 候補から HTML を取得し、自己完結した HTML 文字列に変換する */
  async function buildPreview(targets) {
    const { target, text } = await GHP.targets.fetchFirstOk(targets);
    // どの ref で取れたかを追えるようにしておく（意図しない版を掴んでいないかの確認用）
    GHP.log.debug('取得成功:', target.url);

    const doc = new DOMParser().parseFromString(text, 'text/html');
    const fetcher = GHP.createFetcher(target);
    await GHP.inlineDocument(doc, target.url, fetcher);

    // 文字化け防止（元 HTML に charset 指定が無い場合のみ付与）
    if (!doc.querySelector('meta[charset],meta[http-equiv="Content-Type"]')) {
      const meta = doc.createElement('meta');
      meta.setAttribute('charset', 'utf-8');
      doc.head.insertBefore(meta, doc.head.firstChild);
    }

    let fileName = 'preview';
    try {
      fileName = GHP.util.safeDecode(new URL(target.url).pathname.split('/').pop() || fileName);
    } catch {
      /* URL が壊れていれば既定値のまま */
    }

    return {
      html: '<!DOCTYPE html>\n' + doc.documentElement.outerHTML,
      title: (doc.title || '').trim() || fileName,
      sourceUrl: target.url,
      warnings: fetcher.warnings,
    };
  }

  /**
   * プレビュータブを開いて、組み上げた HTML を chrome.storage 経由で渡す。
   *
   * targetsFactory はクリック時に評価する（SPA 遷移で DOM が変わるため）。
   */
  GHP.openPreview = async function openPreview(targetsFactory) {
    const key = 'ghp-preview:' + crypto.randomUUID();

    // ポップアップブロック回避のため、クリックのユーザー操作中に同期的に開く。
    // fetch を await した後に開くとユーザー操作扱いにならずブロックされる。
    // 第3引数に 'noopener' を渡すと戻り値が null になりブロック検知できないため付けない。
    const win = window.open(
      chrome.runtime.getURL(GHP.VIEWER_PAGE) + '#' + encodeURIComponent(key),
      '_blank'
    );
    if (!win) {
      alert('プレビュータブを開けませんでした。ポップアップブロックを解除してください。');
      return;
    }

    try {
      const targets = targetsFactory();
      GHP.log.debug(
        '取得候補',
        targets.map((t) => t.url)
      );
      await chrome.storage.local.set({ [key]: await buildPreview(targets) });
    } catch (err) {
      GHP.log.error(err);
      await chrome.storage.local.set({ [key]: { error: err.message } });
    }
  };
})();
