/**
 * HTML プレビュー: ファイル表示ページと PR の差分ページにプレビューボタンを差し込む。
 */
(() => {
  'use strict';

  const GHP = (globalThis.GHP ||= {});

  /** ファイル表示ページに 1 つだけ差し込む */
  function addBlobButton() {
    if (!GHP.github.isHtmlBlobPage()) {
      document.getElementById(GHP.BTN_ID)?.remove();
      return;
    }
    if (document.getElementById(GHP.BTN_ID)) return;

    const rawAnchor = GHP.github.findRawAnchor();
    if (!rawAnchor || !rawAnchor.parentNode) return;

    const { btn, reference } = GHP.buttons.createForBlobPage(rawAnchor);
    GHP.buttons.bindActivate(btn, () =>
      GHP.targets.forBlobPage(GHP.github.findRawAnchor() || rawAnchor)
    );
    reference.parentNode.insertBefore(btn, reference.nextSibling);

    // それでも折り返してしまう場合は余白を詰める
    if (btn.offsetTop > rawAnchor.offsetTop + 2) btn.style.marginLeft = '0';
  }

  /** 差分ページの HTML ファイルすべてに差し込む */
  function addDiffButtons() {
    if (!GHP.github.isDiffPage()) return;

    const entries = GHP.discover.diffEntries();
    if (entries.length) {
      GHP.log.debug(
        '差分ページで検出:',
        entries.map((e) => e.path)
      );
    }

    for (const { path, block, nameEl, inFileTree } of entries) {
      if (!GHP.targets.forDiffFile(path, block).length) continue;

      const btn = GHP.buttons.createForDiff(path, inFileTree);
      GHP.buttons.bindActivate(btn, () => GHP.targets.forDiffFile(path, block));

      const { parent, before } = inFileTree
        ? GHP.discover.treeAnchor(block)
        : GHP.discover.headerAnchor(block, path, nameEl);
      parent.insertBefore(btn, before);
    }
  }

  GHP.usecases.push({
    setting: 'preview',
    run() {
      addBlobButton();
      addDiffButtons();
    },
  });
})();
