/**
 * PR 一覧に承認マークを出す。
 *
 * 必須承認数 0 のリポジトリでは GitHub が一覧に Approved を出さないため、
 * PR ごとのレビュー状態を取って補う。
 */
(() => {
  'use strict';

  const GHP = (globalThis.GHP ||= {});
  const marks = GHP.reviewMarks;

  let cachedHref = null;

  function isListPage() {
    return /^\/(pulls|[^/]+\/[^/]+\/pulls)\/?$/.test(location.pathname);
  }

  GHP.usecases.push({
    setting: 'reviewMarks',
    run() {
      // 遷移のたびに取り直す。一覧を離れたら基準も忘れ、PR を承認して同じ URL に戻ったときも取り直す
      if (!isListPage()) {
        cachedHref = null;
        return;
      }
      if (location.href !== cachedHref) {
        GHP.reviewState.clear();
        cachedHref = location.href;
      }

      for (const { row, repo, number } of marks.rows()) {
        marks.decorateNativeDecision(row);
        // GitHub の判定は一覧の描画より遅れて出ることがあるので、出たら自前のマークを外す
        if (marks.hasNativeDecision(row)) {
          marks.render(row, null);
          continue;
        }
        GHP.reviewState.get(repo, number).then((state) => {
          marks.render(row, marks.hasNativeDecision(row) ? null : state);
        });
      }
    },
  });
})();
