/** CSS 内の url() と @import を再帰的に解決してインライン化する。 */
(() => {
  'use strict';

  const GHP = (globalThis.GHP ||= {});

  const URL_FN_RE = /url\(\s*(['"]?)([^'")]*)\1\s*\)/gi;
  const IMPORT_RE = /@import\s+(?:url\(\s*(['"]?)([^'")]*)\1\s*\)|(['"])([^'"]*)\3)([^;]*);/gi;

  /** @import を、取得した中身そのもので置き換える */
  async function expandImports(text, cssBaseUrl, fetcher, depth) {
    const imports = [];
    text.replace(IMPORT_RE, (match, _q1, urlFn, _q2, urlStr, media) => {
      imports.push({ match, ref: urlFn || urlStr, media: (media || '').trim() });
      return match;
    });
    if (!imports.length) return text;

    const replacements = new Map();
    await GHP.util.runLimited(
      imports.map((imp) => async () => {
        if (!GHP.util.isInlinable(imp.ref)) return;
        const { value, url } = await fetcher.load(imp.ref, cssBaseUrl, 'text');
        if (value == null) return;
        const inner = await GHP.rewriteCss(value, url, fetcher, depth + 1);
        replacements.set(imp.match, imp.media ? `@media ${imp.media}{\n${inner}\n}` : inner);
      }),
      GHP.FETCH_CONCURRENCY
    );

    let result = text;
    for (const [needle, value] of replacements) {
      result = result.split(needle).join(value);
    }
    return result;
  }

  /** url(...) の中身を data URL に差し替える */
  async function inlineUrls(text, cssBaseUrl, fetcher) {
    const refs = new Set();
    text.replace(URL_FN_RE, (match, _q, ref) => {
      if (GHP.util.isInlinable(ref)) refs.add(ref.trim());
      return match;
    });
    if (!refs.size) return text;

    const resolved = new Map();
    await GHP.util.runLimited(
      Array.from(refs).map((ref) => async () => {
        const { value, url } = await fetcher.load(ref, cssBaseUrl, 'dataurl');
        resolved.set(ref, value || url); // 失敗時は絶対 URL にだけしておく
      }),
      GHP.FETCH_CONCURRENCY
    );

    return text.replace(URL_FN_RE, (match, _q, ref) => {
      const trimmed = (ref || '').trim();
      if (!resolved.has(trimmed)) return match;
      return `url("${resolved.get(trimmed).replace(/"/g, '%22')}")`;
    });
  }

  GHP.rewriteCss = async function rewriteCss(cssText, cssBaseUrl, fetcher, depth = 0) {
    const expanded =
      depth < GHP.MAX_CSS_IMPORT_DEPTH
        ? await expandImports(cssText, cssBaseUrl, fetcher, depth)
        : cssText;
    return inlineUrls(expanded, cssBaseUrl, fetcher);
  };
})();
