/**
 * PR の head を指す ref を、ページから拾える手掛かりで探す。
 *
 * private リポジトリでは
 *   - raw.githubusercontent.com は cookie 認証に非対応
 *   - github.com/…/raw/ は refs/pull/N/head 形式を解決しない
 * という制約があり、refs/pull/N/head はどちらの経路でも取得できない。
 * そのため実際のコミット SHA かブランチ名を突き止める必要がある。
 */
(() => {
  'use strict';

  const GHP = (globalThis.GHP ||= {});

  /** 埋め込み JSON から head を取り出すときに探すキー（優先度順） */
  const HEAD_KEYS = [
    'headRefOid',
    'headRefName',
    'head_sha',
    'headSha',
    'afterCommitOid',
    'endOid',
    'afterOid',
  ];

  GHP.refs = {
    /**
     * React が埋め込む JSON から head を取り出す。
     * 新しい PR 画面は <script type="application/json"> に状態を丸ごと持っており、
     * DOM の見た目に依存しないのでこの手掛かりが最も確実。
     */
    fromEmbeddedJson(limit = 4) {
      const found = [];
      for (const script of document.querySelectorAll('script[type="application/json"]')) {
        const text = script.textContent || '';
        if (!text || text.length > 4_000_000) continue;
        for (const key of HEAD_KEYS) {
          const m = text.match(new RegExp(`"${key}"\\s*:\\s*"([^"\\\\]+)"`));
          if (m && m[1]) found.push(m[1]);
        }
      }
      return Array.from(new Set(found)).slice(0, limit);
    },

    /** ページ内のリンクや属性に現れるコミット SHA */
    commitShas(limit = 4) {
      const shas = new Set();
      const push = (value) => {
        const m = String(value || '').match(/\b[0-9a-f]{40}\b/);
        if (m) shas.add(m[0]);
      };

      for (const el of document.querySelectorAll('a[href]')) {
        push(el.getAttribute('href'));
        if (shas.size >= limit) return Array.from(shas);
      }
      for (const el of document.querySelectorAll('[data-commit-oid],[data-oid],input[value]')) {
        push(el.getAttribute('data-commit-oid') || el.getAttribute('data-oid') || el.value);
        if (shas.size >= limit) break;
      }
      return Array.from(shas);
    },

    /**
     * PR ヘッダのブランチ。
     *
     * 「… wants to merge N commits into <base> from <head>」という並びで
     * base と head の双方が出るため、head を先に返すよう順序を制御する。
     * fork からの PR ではブランチが fork 側にあるので owner/repo も返す。
     */
    branches(limit = 3) {
      const seen = new Set();
      const found = [];

      const pushHref = (href) => {
        const m = String(href || '').match(
          /^(?:https:\/\/github\.com)?\/([^/]+)\/([^/]+)\/tree\/(.+)$/
        );
        if (!m) return;
        const ref = m[3].split(/[?#]/)[0];
        const key = `${m[1]}/${m[2]}/${ref}`;
        if (!ref || seen.has(key)) return;
        seen.add(key);
        found.push({ owner: m[1], repo: m[2], ref });
      };

      // head と明示されているものを最優先
      for (const el of document.querySelectorAll(
        '[class*="head-ref"] a[href],a[class*="head-ref"],[data-testid*="head-ref"] a[href]'
      )) {
        pushHref(el.getAttribute('href'));
      }
      // 次に /tree/ リンクを後ろから（base → head の順に並ぶため）
      for (const el of Array.from(document.querySelectorAll('a[href*="/tree/"]')).reverse()) {
        pushHref(el.getAttribute('href'));
        if (found.length >= limit) break;
      }

      // ブランチ名がリンクではなくコピーボタンの値になっていることがある。
      // ファイルパスのコピーボタンと紛れるので、拡張子付きの値は除外する。
      const repo = GHP.github.parseRepo();
      if (repo && found.length < limit) {
        const copyables = Array.from(
          document.querySelectorAll('clipboard-copy[value],[data-clipboard-text]')
        ).reverse();
        for (const el of copyables) {
          const value = (
            el.getAttribute('value') ||
            el.getAttribute('data-clipboard-text') ||
            ''
          ).trim();
          const looksLikeBranch =
            value && !/\s/.test(value) && !value.includes('://') && !/\.[a-z0-9]{1,6}$/i.test(value);
          if (!looksLikeBranch) continue;

          const key = `${repo.owner}/${repo.repo}/${value}`;
          if (seen.has(key)) continue;
          seen.add(key);
          found.push({ owner: repo.owner, repo: repo.repo, ref: value });
          if (found.length >= limit) break;
        }
      }

      return found.slice(0, limit);
    },
  };
})();
