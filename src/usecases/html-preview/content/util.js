/** 特定のドメイン知識を持たない汎用ヘルパ。 */
(() => {
  'use strict';

  const GHP = (globalThis.GHP ||= {});

  GHP.util = {
    /** HTML ファイルのパスか */
    isHtmlPath: (path) => /\.(html?|xhtml)(?:$|[?#])/i.test(String(path)),

    /**
     * ファイルパスらしい文字列か。
     * 空白入りのラベルや長すぎる文字列を弾いて誤検出を防ぐ。
     */
    looksLikePath(value) {
      const v = String(value || '').trim();
      return !!v && !/\s/.test(v) && v.length < 300 && GHP.util.isHtmlPath(v);
    },

    /**
     * 同じファイルを指しているか。
     * 差分ヘッダは "index.html"、ファイルツリーは "docs/index.html" のように
     * 粒度が違う表記をするため、片方がもう片方の末尾なら同一とみなす。
     */
    isSameFile: (a, b) => a === b || a.endsWith('/' + b) || b.endsWith('/' + a),

    /** 取得してインライン化する価値がある参照か */
    isInlinable(ref) {
      const v = String(ref || '').trim();
      if (!v) return false;
      // data:, blob:, javascript:, mailto:, #anchor などは対象外
      return !/^(data|blob|javascript|mailto|tel|about):/i.test(v) && !v.startsWith('#');
    },

    /** エラー表示用に URL を読みやすく短縮する */
    shortUrl(url) {
      let text = String(url).replace(/^https?:\/\//, '');
      try {
        text = decodeURIComponent(text);
      } catch {
        /* 不正なエスケープはそのまま */
      }
      return text.length > 200 ? text.slice(0, 200) + '…' : text;
    },

    /** URL の各セグメントをエンコードする（"/" は残す） */
    encodePath: (path) => String(path).split('/').map(encodeURIComponent).join('/'),

    /** 例外を投げずに decodeURIComponent する */
    safeDecode(value) {
      try {
        return decodeURIComponent(value);
      } catch {
        return value;
      }
    },

    /** 要素の深さ（祖先の数）。同じ文字列を持つ要素から最も内側を選ぶのに使う */
    depthOf(el) {
      let depth = 0;
      for (let p = el; p; p = p.parentElement) depth++;
      return depth;
    },

    /** 同時実行数を制限しながら並列実行する */
    async runLimited(tasks, limit) {
      let cursor = 0;
      const workers = Array.from({ length: Math.min(limit, tasks.length) }, async () => {
        while (cursor < tasks.length) {
          await tasks[cursor++]();
        }
      });
      await Promise.all(workers);
    },
  };
})();
