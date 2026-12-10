/**
 * 取得先候補の組み立て。
 *
 * 1 つの URL に賭けると private リポジトリや PR の差分で 404 になるため、
 * 候補を並べて順に試し、最初に 200 が返ったものを採用する。
 */
(() => {
  'use strict';

  const GHP = (globalThis.GHP ||= {});

  function dedupe(targets) {
    const seen = new Set();
    return targets.filter((t) => {
      if (!t || !t.url || seen.has(t.url)) return false;
      seen.add(t.url);
      return true;
    });
  }

  GHP.targets = {
    /** ファイル表示ページ（/blob/…）の候補 */
    forBlobPage(rawAnchor) {
      const { computeRoots, parseBlobPath } = GHP.github;
      const targets = [];

      // 1) Raw ボタンの href（ブランチ名に "/" を含む場合も正しい）
      if (rawAnchor && rawAnchor.href) {
        try {
          const url = new URL(rawAnchor.href, location.href).href;
          targets.push({ url, ...(computeRoots(url) || {}) });
        } catch {
          /* 壊れた href は無視 */
        }
      }

      const parsed = parseBlobPath();
      if (parsed) {
        const { owner, repo, rest } = parsed;
        // 2) raw.githubusercontent.com 直
        const rawUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${rest}`;
        targets.push({ url: rawUrl, ...(computeRoots(rawUrl) || {}) });
        // 3) github.com 経由（private リポジトリは cookie で読めるのでこちらが通る）
        const ghUrl = `https://github.com/${owner}/${repo}/raw/${rest}`;
        targets.push({ url: ghUrl, ...(computeRoots(ghUrl) || {}) });
      }

      return dedupe(targets);
    },

    /** 差分ページの 1 ファイル分の候補（path はリポジトリルートからの相対パス） */
    forDiffFile(path, container) {
      const repo = GHP.github.parseRepo();
      if (!repo) return [];

      const { owner, repo: name } = repo;
      const { targetFromRefPath } = GHP.github;
      const targets = [];

      const pushRef = (ref) => {
        if (!ref) return;
        targets.push(targetFromRefPath(owner, name, ref, path, 'raw'));
        // refs/pull/N/head は github.com/…/raw/ では解決されないため raw のみ
        if (!ref.startsWith('refs/pull/')) {
          targets.push(targetFromRefPath(owner, name, ref, path, 'github'));
        }
      };

      // 1) 差分ブロック内の blob リンクから ref を取り出す（最も確実）
      if (container) {
        const encoded = GHP.util.encodePath(path);
        for (const a of container.querySelectorAll('a[href*="/blob/"]')) {
          const m = a.getAttribute('href').match(/\/[^/]+\/[^/]+\/blob\/(.+)$/);
          if (!m) continue;
          const rest = m[1].split(/[?#]/)[0];
          for (const suffix of [encoded, path]) {
            if (rest.endsWith('/' + suffix)) {
              pushRef(rest.slice(0, rest.length - suffix.length - 1));
              break;
            }
          }
        }
      }

      const p = location.pathname;

      // 2) コミットページなら URL の SHA
      const commit = p.match(/\/commits?\/([0-9a-f]{7,40})/);
      if (commit) pushRef(commit[1]);

      // 3) PR ページ: 確実な順に head を探す
      const pull = p.match(/\/pull\/(\d+)\//);
      if (pull) {
        for (const ref of GHP.refs.fromEmbeddedJson()) pushRef(ref);
        pushRef(`refs/pull/${pull[1]}/head`); // public リポジトリならこれで取れる
        for (const sha of GHP.refs.commitShas()) pushRef(sha);

        for (const link of GHP.refs.branches()) {
          // private は cookie で読める github.com 側が本命なので先に置く
          targets.push(targetFromRefPath(link.owner, link.repo, link.ref, path, 'github'));
          targets.push(targetFromRefPath(link.owner, link.repo, link.ref, path, 'raw'));
        }
      }

      // 4) 比較ページなら head 側の ref
      const compare = p.match(/\/compare\/(.+)$/);
      if (compare) {
        const head = decodeURIComponent(compare[1].split('...').pop()).split(/[?#]/)[0];
        // fork 間比較（owner:branch）は base リポジトリからは引けないので除外
        if (head && !head.includes(':')) pushRef(head);
      }

      return dedupe(targets);
    },

    /** 候補を順に試し、最初に成功したものを返す */
    async fetchFirstOk(targets) {
      const failures = [];
      for (const target of targets) {
        const res = await GHP.net.fetch(target.url, 'text');
        if (res.ok) return { target, text: res.body };
        failures.push(`${res.error || 'HTTP ' + res.status}  ${GHP.util.shortUrl(target.url)}`);
      }
      throw new Error(
        'HTMLを取得できませんでした。試した URL:\n' +
          (failures.length ? failures.join('\n') : '(候補なし)')
      );
    },
  };
})();
