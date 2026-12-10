/**
 * 差分ページ上の HTML ファイルと、ボタンを差し込む位置を見つける。
 *
 * GitHub の差分 UI はマークアップの変更が激しく、新しい Changes タブに至っては
 * data 属性も blob リンクも持たない。そのため複数の手掛かりを併用し、
 * フルパスが得られるものを先に評価して粒度の粗い表記に先を越されないようにする。
 */
(() => {
  'use strict';

  const GHP = (globalThis.GHP ||= {});

  /** 差分 1 ファイル分のブロックがパスを持つ属性（旧 UI / 現行 UI 双方） */
  const PATH_ATTRS = ['data-path', 'data-tagsearch-path', 'data-file-path'];
  const BLOCK_SELECTOR = PATH_ATTRS.map((a) => `[${a}]`).join(',');

  /** 差分ブロックとみなせる祖先要素 */
  const BLOCK_ANCESTORS =
    `${BLOCK_SELECTOR},copilot-diff-entry,[id^="diff-"],section,article,[class*="iff"]`;

  /** 差分ヘッダらしいコンテナ（テキストからファイル名を拾うときの走査範囲） */
  const HEADER_SCOPE =
    'copilot-diff-entry,[id^="diff-"],[class*="iff"],[class*="ile-header"],' +
    '[class*="FileHeader"],[class*="file-info"],.file';

  /**
   * 左側のファイルツリーやサイドバーには付けない。
   * ツリーの行は aria-label がファイル名だけ（ディレクトリ抜き）だったり、
   * クラス名に "Diff" を含んでいたりして誤検出しやすいので広めに除外する。
   */
  const EXCLUDED_ANCESTORS =
    '[role="tree"],[role="treeitem"],[role="navigation"],nav,' +
    '[aria-label*="file tree" i],[aria-label*="ファイルツリー"],' +
    '[data-testid*="tree" i],[id*="file-tree" i],[class*="FileTree"],[class*="file-tree"]';

  /** 属性からパスを持つ差分ブロック（旧 UI / copilot-diff-entry） */
  function fromPathAttributes(add) {
    for (const el of document.querySelectorAll(BLOCK_SELECTOR)) {
      // 「全行を展開」ボタンなども data-file-path を持つ。ボタンを枠とみなすと中に差し込んでしまう
      if (el.matches('button,a')) continue;
      add(PATH_ATTRS.map((a) => el.getAttribute(a)).find(Boolean), el, null);
    }
  }

  /** blob へのリンク（"View file" など）からパスを逆算する */
  function fromBlobLinks(add) {
    for (const a of document.querySelectorAll('a[href*="/blob/"]')) {
      const m = (a.getAttribute('href') || '').match(/\/[^/]+\/[^/]+\/blob\/[^/]+\/(.+)$/);
      if (!m) continue;
      const path = GHP.util.safeDecode(m[1].split(/[?#]/)[0]);
      add(path, a.closest(BLOCK_ANCESTORS) || a.parentElement, null);
    }
  }

  /**
   * 新しい "Changes" タブ向け。
   * この UI は data 属性も blob リンクも持たないが、左のファイルツリーの
   * <li role="treeitem"> の id が完全パスになっている。
   *
   * 差分パネル側のヘッダに挿し込む方式も試したが、
   *   - パネルは遅延描画で、まだ存在しないことがある
   *   - React 管理下の DOM なので再描画で消される
   *   - 隠れたオーバーフローメニューの中に入ってしまうことがある
   * と不安定だった。ツリーの行は常に存在して構造も安定しているため、
   * こちらに固定する（除外設定を意図的に無視する）。
   */
  function fromFileTree(entries, seenPaths) {
    for (const row of document.querySelectorAll('[role="treeitem"][id]')) {
      const path = row.getAttribute('id');
      if (!GHP.util.looksLikePath(path)) continue;
      if (seenPaths.some((seen) => GHP.util.isSameFile(seen, path))) continue;
      if (row.querySelector(`.${GHP.DIFF_BTN_CLASS}`)) continue;

      seenPaths.push(path);
      entries.push({ path, block: row, nameEl: null, inFileTree: true });
    }
  }

  /** ファイル名を title / aria-label に持つ要素 */
  function fromLabels(add) {
    for (const el of document.querySelectorAll('[title],[aria-label]')) {
      const value = el.getAttribute('title') || el.getAttribute('aria-label');
      add(value, el.closest(BLOCK_ANCESTORS) || el.parentElement, el);
    }
  }

  /**
   * ファイル名がテキストとして入っているだけの要素（title 属性が無い React UI）。
   * ページ全体を走査すると本文中の "index.html" のような記述まで拾ってしまうため、
   * 差分ヘッダらしいコンテナの内側に限定する。
   */
  function fromHeaderText(add) {
    for (const container of document.querySelectorAll(HEADER_SCOPE)) {
      if (container.closest(EXCLUDED_ANCESTORS)) continue;

      // 同じ文字列を持つ祖先・子孫が並ぶので、最も深い要素（＝ファイル名そのもの）を選ぶ
      let best = null;
      let bestDepth = -1;
      for (const el of container.querySelectorAll('a,span,h1,h2,h3,h4,strong,button')) {
        const text = el.textContent.trim();
        if (!GHP.util.looksLikePath(text)) continue;
        const depth = GHP.util.depthOf(el);
        if (depth > bestDepth) {
          best = el;
          bestDepth = depth;
        }
      }
      if (best) add(best.textContent.trim(), container, best);
    }
  }

  GHP.discover = {
    /** @returns {{path: string, block: Element, nameEl: ?Element, inFileTree?: boolean}[]} */
    diffEntries() {
      const entries = [];

      // すでにボタンを付けたパスは対象外にする（MutationObserver で何度も走るため）。
      // 差分ブロックに印を付ける方式だと、祖先が大きい要素になったときに
      // 同じ祖先の中の他のファイルまで巻き添えで除外されてしまう。
      const seenPaths = Array.from(
        document.querySelectorAll(`.${GHP.DIFF_BTN_CLASS}`),
        (b) => b.dataset.ghpPath
      ).filter(Boolean);

      const add = (path, block, nameEl) => {
        if (!GHP.util.looksLikePath(path)) return;
        if (seenPaths.some((seen) => GHP.util.isSameFile(seen, path))) return;
        if (!block || block.closest(EXCLUDED_ANCESTORS)) return;
        // 同じブロックに既にボタンがあるなら二重に付けない
        if (block.querySelector(`.${GHP.DIFF_BTN_CLASS}`)) return;
        seenPaths.push(path);
        entries.push({ path, block, nameEl });
      };

      fromPathAttributes(add);
      fromBlobLinks(add);
      fromFileTree(entries, seenPaths);
      fromLabels(add);
      fromHeaderText(add);

      return entries;
    },

    /**
     * ファイルツリーの行の中での挿入位置。
     *
     * Primer の TreeView は
     *   <li role="treeitem">
     *     <div class="PRIVATE_TreeView-item-container">
     *       <div class="PRIVATE_TreeView-item-content">
     *         <span class="PRIVATE_TreeView-item-content-text">name</span>
     * という入れ子で、<li> 直下に足すと行の枠の外に出て見えなくなる。
     * 行の中身を持つ要素の末尾（＝ファイル名の直後）に入れる。
     */
    treeAnchor(row) {
      const content =
        row.querySelector('[class*="item-content"],[class*="ItemContent"]') ||
        row.querySelector('[class*="item-container"],[class*="ItemContainer"]');
      if (content) return { parent: content, before: null };

      // 想定の構造でなければ、ファイル名テキストを持つ最も深い要素の直後に置く
      const fileName = row.getAttribute('id').split('/').pop();
      let deepest = null;
      let deepestDepth = -1;
      for (const el of row.querySelectorAll('span,a,div')) {
        if (el.textContent.trim() !== fileName) continue;
        const depth = GHP.util.depthOf(el);
        if (depth > deepestDepth) {
          deepest = el;
          deepestDepth = depth;
        }
      }
      if (deepest && deepest.parentNode) {
        return { parent: deepest.parentNode, before: deepest.nextSibling };
      }
      return { parent: row, before: null };
    },

    /** 差分ヘッダでの挿入位置（右側のアクション群 → ファイル名の隣 → 先頭） */
    headerAnchor(block, path, nameEl) {
      const actions = block.querySelector(
        '.file-actions,[class*="file-header"] [class*="actions"],[data-testid*="actions"]'
      );
      if (actions) return { parent: actions, before: actions.firstChild };

      const label =
        nameEl ||
        Array.from(block.querySelectorAll('[title]')).find(
          (el) => el.getAttribute('title') === path
        ) ||
        block.querySelector('.file-info a,[class*="file-header"] a[href^="#diff"]');
      // 見出しはファイル名を左から省略するため direction: rtl で、中に入れると名前の左に出る
      const heading = label?.closest('h1,h2,h3,h4,h5,h6');
      if (heading && block.contains(heading)) {
        return { parent: heading.parentNode, before: heading.nextSibling };
      }
      if (label && label.parentNode) return { parent: label.parentNode, before: label.nextSibling };

      const header = block.querySelector('[class*="file-header"],[class*="FileHeader"]');
      if (header) return { parent: header, before: null };

      return { parent: block, before: block.firstChild };
    },
  };
})();
