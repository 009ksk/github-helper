/**
 * 1 回のプレビュー生成ごとに作る、リソース取得と URL 解決の担当。
 * キャッシュ・警告・リポジトリルートの情報を 1 つにまとめて持ち回る。
 */
(() => {
  'use strict';

  const GHP = (globalThis.GHP ||= {});

  /**
   * @param {{rawRoot?: string, pageRoot?: string}} roots 取得に成功した候補
   */
  GHP.createFetcher = function createFetcher(roots) {
    const { rawRoot = null, pageRoot = null } = roots || {};
    const cache = new Map();
    const warnings = [];

    function get(url, as) {
      const key = as + '|' + url;
      if (cache.has(key)) return cache.get(key);

      const promise = (async () => {
        const res = await GHP.net.fetch(url, as);
        if (!res.ok) throw new Error(res.error || `HTTP ${res.status}`);
        return res.body;
      })();

      cache.set(key, promise);
      return promise;
    }

    /**
     * 相対パスを絶対化する。
     * - "/..." はリポジトリルート基準（GitHub Pages と同じ感覚で解決する）
     * - private リポジトリの raw URL に付く ?token= は同一ホストなら引き継ぐ
     */
    function resolve(ref, baseUrl) {
      const base = new URL(baseUrl);
      const trimmed = String(ref).trim();
      const isRootRelative = /^\/(?!\/)/.test(trimmed);
      const url =
        isRootRelative && rawRoot
          ? new URL(trimmed.replace(/^\/+/, ''), rawRoot)
          : new URL(trimmed, base);

      const token = base.searchParams.get('token');
      if (token && url.host === base.host && !url.searchParams.has('token')) {
        url.searchParams.set('token', token);
      }
      return url;
    }

    /**
     * 実際に取得を試す URL の一覧。
     * private リポジトリの ?token= はファイル単位に発行されるため兄弟ファイルには
     * 効かない。その場合は cookie で読める github.com/…/raw/… を代替に使う。
     */
    function urlsFor(ref, baseUrl) {
      const primary = resolve(ref, baseUrl);
      const urls = [primary.href];
      if (rawRoot && pageRoot && primary.href.startsWith(rawRoot)) {
        const rest = primary.href.slice(rawRoot.length).split('?')[0];
        const alt = pageRoot.replace('/blob/', '/raw/') + rest;
        if (alt !== primary.href) urls.push(alt);
      }
      return urls;
    }

    return {
      warnings,

      /** 候補を順に試す。全滅したら警告に記録して value: null を返す */
      async load(ref, baseUrl, as) {
        const urls = urlsFor(ref, baseUrl);
        let lastError = null;
        for (const url of urls) {
          try {
            return { value: await get(url, as), url };
          } catch (err) {
            lastError = err;
          }
        }
        warnings.push(
          `${GHP.util.shortUrl(urls[0])} (${lastError ? lastError.message : '取得失敗'})`
        );
        return { value: null, url: urls[0] };
      },

      /**
       * リンク用の URL 解決。
       * リポジトリ内のファイルを指す場合は raw ではなく github.com のページ URL に
       * 変換する（クリックしてもソースの生表示にならないように）。
       */
      resolveLink(ref, baseUrl) {
        const href = resolve(ref, baseUrl).href;
        if (rawRoot && pageRoot && href.startsWith(rawRoot)) {
          return pageRoot + href.slice(rawRoot.length);
        }
        return href;
      },
    };
  };
})();
