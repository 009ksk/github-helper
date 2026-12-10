/**
 * HTML 内の参照をすべて解決してインライン化する。
 *
 * <base href> を挿す方式は使えない。raw.githubusercontent.com は CSS を
 * text/plain で返すため、nosniff によりスタイルとして適用されないため。
 */
(() => {
  'use strict';

  const GHP = (globalThis.GHP ||= {});

  /** data URL に置き換えるバイナリリソース: [セレクタ, 属性名] */
  const ASSET_ATTRS = [
    ['img[src]', 'src'],
    ['image[href]', 'href'],
    ['input[type="image"][src]', 'src'],
    ['video[src]', 'src'],
    ['video[poster]', 'poster'],
    ['audio[src]', 'src'],
    ['source[src]', 'src'],
    ['track[src]', 'src'],
    ['embed[src]', 'src'],
    ['object[data]', 'data'],
    ['iframe[src]', 'src'],
    ['link[rel~="icon"][href]', 'href'],
    ['link[rel="manifest"][href]', 'href'],
  ];

  /** インライン化した <script> に引き継がない属性 */
  const SCRIPT_DROP_ATTRS = ['src', 'integrity', 'crossorigin'];

  /** srcset ("a.png 1x, b.png 2x") の各 URL を置き換える */
  async function rewriteSrcset(value, baseUrl, fetcher) {
    const parts = await Promise.all(
      value.split(',').map(async (part) => {
        const trimmed = part.trim();
        if (!trimmed) return null;
        const m = trimmed.match(/^(\S+)(\s+.*)?$/);
        if (!m || !GHP.util.isInlinable(m[1])) return trimmed;
        const res = await fetcher.load(m[1], baseUrl, 'dataurl');
        return (res.value || res.url) + (m[2] || '');
      })
    );
    return parts.filter(Boolean).join(', ');
  }

  /** <link rel=stylesheet> を <style> に展開する */
  function collectStylesheetTasks(doc, baseUrl, fetcher, tasks) {
    doc.querySelectorAll('link[rel~="stylesheet"][href]').forEach((link) => {
      tasks.push(async () => {
        const ref = link.getAttribute('href');
        if (!GHP.util.isInlinable(ref)) return;
        const { value, url } = await fetcher.load(ref, baseUrl, 'text');
        if (value == null) {
          link.setAttribute('href', url); // 取得できなければ絶対 URL のまま残す
          return;
        }
        const style = doc.createElement('style');
        if (link.media) style.media = link.media;
        style.textContent = await GHP.rewriteCss(value, url, fetcher);
        link.replaceWith(style);
      });
    });

    doc.querySelectorAll('style').forEach((style) => {
      tasks.push(async () => {
        style.textContent = await GHP.rewriteCss(style.textContent || '', baseUrl, fetcher);
      });
    });

    doc.querySelectorAll('[style]').forEach((el) => {
      const value = el.getAttribute('style') || '';
      if (!/url\(/i.test(value)) return;
      tasks.push(async () => {
        el.setAttribute('style', await GHP.rewriteCss(value, baseUrl, fetcher));
      });
    });
  }

  /**
   * <script src> をインライン化する。
   * sandbox の CSP は script-src 'self' 'unsafe-inline' なので外部 URL のままでは
   * 実行されない。CORS が許可されている CDN は取得して埋め込む。
   */
  function collectScriptTasks(doc, baseUrl, fetcher, tasks) {
    /** インライン化した defer スクリプト。取得は並列なので、文書順の枠を先に確保する */
    const deferred = [];
    doc.querySelectorAll('script[src]').forEach((script) => {
      const slot = script.defer && script.type !== 'module' ? deferred.push(null) - 1 : -1;
      tasks.push(async () => {
        const ref = script.getAttribute('src');
        if (!GHP.util.isInlinable(ref)) return;
        const { value, url } = await fetcher.load(ref, baseUrl, 'text');
        if (value == null) {
          script.setAttribute('src', url);
          return;
        }

        const inline = doc.createElement('script');
        for (const attr of Array.from(script.attributes)) {
          if (!SCRIPT_DROP_ATTRS.includes(attr.name)) inline.setAttribute(attr.name, attr.value);
        }
        // ES module の相対 import までは解決できないため、その旨だけ記録する
        if (script.type === 'module' && /^\s*import\s|\bfrom\s+['"]\.\.?\//m.test(value)) {
          fetcher.warnings.push(`${GHP.util.shortUrl(url)} (module の相対 import は未解決)`);
        }
        inline.textContent = value;
        script.replaceWith(inline);
        if (slot >= 0) deferred[slot] = inline;
      });
    });
    return deferred;
  }

  /** インラインの <script> では defer が効かないので、本文を読み終えた位置（body の末尾）へ移す */
  function moveDeferredToEnd(doc, deferred) {
    for (const script of deferred) {
      if (!script) continue;
      script.removeAttribute('defer');
      (doc.body || doc.documentElement).append(script);
    }
  }

  /** 画像・動画・フォントなどを data URL にする */
  function collectAssetTasks(doc, baseUrl, fetcher, tasks) {
    for (const [selector, attr] of ASSET_ATTRS) {
      doc.querySelectorAll(selector).forEach((el) => {
        tasks.push(async () => {
          const ref = el.getAttribute(attr);
          if (!GHP.util.isInlinable(ref)) return;
          const { value, url } = await fetcher.load(ref, baseUrl, 'dataurl');
          el.setAttribute(attr, value || url);
        });
      });
    }

    doc.querySelectorAll('[srcset]').forEach((el) => {
      tasks.push(async () => {
        el.setAttribute(
          'srcset',
          await rewriteSrcset(el.getAttribute('srcset') || '', baseUrl, fetcher)
        );
      });
    });
  }

  /**
   * リンクとフォーム送信先を絶対 URL にする（クリックしても壊れないように）。
   * リポジトリ内を指すものは github.com のページ URL に戻す。
   */
  function absolutizeLinks(doc, baseUrl, fetcher) {
    doc.querySelectorAll('a[href],area[href],form[action]').forEach((el) => {
      const attr = el.hasAttribute('href') ? 'href' : 'action';
      const ref = el.getAttribute(attr);
      if (!GHP.util.isInlinable(ref)) return;
      try {
        el.setAttribute(attr, fetcher.resolveLink(ref, baseUrl));
      } catch {
        /* 不正な URL は放置 */
      }
    });
  }

  GHP.inlineDocument = async function inlineDocument(doc, baseUrl, fetcher) {
    // <base> は自前で解決するので削除する（残っていると二重解決になる）
    doc.querySelectorAll('base').forEach((el) => el.remove());

    const tasks = [];
    collectStylesheetTasks(doc, baseUrl, fetcher, tasks);
    const deferred = collectScriptTasks(doc, baseUrl, fetcher, tasks);
    collectAssetTasks(doc, baseUrl, fetcher, tasks);
    absolutizeLinks(doc, baseUrl, fetcher);

    await GHP.util.runLimited(tasks, GHP.FETCH_CONCURRENCY);
    moveDeferredToEnd(doc, deferred);
  };
})();
