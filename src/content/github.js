/** GitHub の URL 構造とページ種別に関する知識をまとめる。 */
(() => {
  'use strict';

  const GHP = (globalThis.GHP ||= {});

  GHP.github = {
    /** /{owner}/{repo}/… から owner と repo を取り出す */
    parseRepo() {
      const m = location.pathname.match(/^\/([^/]+)\/([^/]+)(?:\/|$)/);
      return m ? { owner: m[1], repo: m[2] } : null;
    },

    /** ファイル表示ページなら {owner, repo, rest} を返す（rest = ref + '/' + path） */
    parseBlobPath() {
      const m = location.pathname.match(/^\/([^/]+)\/([^/]+)\/(?:blob|blame)\/(.+)$/);
      return m ? { owner: m[1], repo: m[2], rest: m[3] } : null;
    },

    /** 現在のページが HTML ファイルの blob ビューか */
    isHtmlBlobPage() {
      const parsed = GHP.github.parseBlobPath();
      return !!parsed && GHP.util.isHtmlPath(GHP.util.safeDecode(parsed.rest));
    },

    /** 差分が並ぶページ（PR の Changes / Files changed / commit / compare）か */
    isDiffPage() {
      return /^\/[^/]+\/[^/]+\/(pull\/\d+\/(changes|files|commits)|commit\/|compare\/)/.test(
        location.pathname
      );
    },

    /** GitHub UI 上の Raw ボタン（配置とスタイルの基準にも使う） */
    findRawAnchor() {
      return (
        document.querySelector('a[data-testid="raw-button"]') ||
        document.querySelector('a#raw-url') ||
        document.querySelector('a[data-testid="download-raw-button"]') ||
        null
      );
    },

    /** ブランチ／タグ名を UI から取得する（取れなければ null） */
    detectRefName() {
      const el = document.querySelector(
        '#branch-picker-repos-header-ref-selector,[data-hotkey="w"],summary[title="Switch branches or tags"]'
      );
      if (!el) return null;
      const text = (el.getAttribute('title') || el.textContent || '').trim();
      if (!text || /\s/.test(text) || /switch|branch|tag/i.test(text)) return null;
      return text;
    },

    /**
     * ref と path が確定している場合の取得先一式を組み立てる。
     *   url      : HTML 本体の URL
     *   rawRoot  : リポジトリルート（ルート相対パス /assets/x.css の解決に使う）
     *   pageRoot : 対応する github.com の blob URL（リンク先の変換に使う）
     *
     * host='github' は cookie が効くので private リポジトリで必要になる。
     */
    targetFromRefPath(owner, repo, ref, path, host = 'raw') {
      const rawRoot =
        host === 'raw'
          ? `https://raw.githubusercontent.com/${owner}/${repo}/${ref}/`
          : `https://github.com/${owner}/${repo}/raw/${ref}/`;
      return {
        url: rawRoot + GHP.util.encodePath(path),
        rawRoot,
        pageRoot: `https://github.com/${owner}/${repo}/blob/${ref}/`,
      };
    },

    /**
     * ファイル表示ページ用: raw URL から ref の区切り位置を逆算してルートを求める。
     *
     * ref にスラッシュを含むブランチ名（feature/foo）があり得るため URL だけでは
     * 一意に決まらない。
     *   1. UI から取得したブランチ名で確定させる
     *   2. 取れなければ blob パスと raw パスの末尾一致から推定する
     * の順で判定し、確信が持てなければ null を返す。
     */
    computeRoots(rawUrl) {
      let raw;
      try {
        raw = new URL(rawUrl);
      } catch {
        return null;
      }
      const parsed = GHP.github.parseBlobPath();
      if (!parsed) return null;

      const { owner, repo, rest } = parsed;
      const pageSegs = rest.split('/').filter(Boolean);
      const rawSegs = raw.pathname.replace(/^\/+/, '').split('/').filter(Boolean);

      // depth = リポジトリルートから見たファイルパスのセグメント数
      const rootsAtDepth = (depth) => {
        if (depth < 1 || rawSegs.length <= depth || pageSegs.length <= depth) return null;
        return {
          rawRoot: raw.origin + '/' + rawSegs.slice(0, rawSegs.length - depth).join('/') + '/',
          pageRoot:
            `${location.origin}/${owner}/${repo}/blob/` +
            pageSegs.slice(0, pageSegs.length - depth).join('/') +
            '/',
        };
      };

      // 1) ブランチ名が分かればファイルパスの深さが確定する
      const refName = GHP.github.detectRefName();
      if (refName) {
        const refSegs = refName.split('/');
        if (refSegs.every((seg, i) => seg === pageSegs[i]) && pageSegs.length > refSegs.length) {
          const roots = rootsAtDepth(pageSegs.length - refSegs.length);
          if (roots) return roots;
        }
      }

      // 2) 末尾一致から推定（ref が単一セグメントの一般的なケース向け）
      let common = 0;
      while (
        common < pageSegs.length &&
        common < rawSegs.length &&
        pageSegs[pageSegs.length - 1 - common] === rawSegs[rawSegs.length - 1 - common]
      ) {
        common++;
      }
      // ref に最低 1 セグメント、raw 側に owner/repo/ref の 3 セグメントを残す
      return rootsAtDepth(Math.min(common, pageSegs.length - 1, rawSegs.length - 3));
    },
  };
})();
