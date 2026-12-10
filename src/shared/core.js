/**
 * 共有名前空間と定数。content_scripts の先頭で読み込む。
 *
 * content script の各ファイルは同じ isolated world で順に実行されるため、
 * トップレベルの const / let は互いに衝突する（Identifier already declared）。
 * 各ファイルを IIFE で包み、globalThis 上の 1 つのオブジェクトに
 * 機能ごとの名前空間をぶら下げて共有する。
 *
 * 参照は呼び出し時に解決されるので、読み込み順は src/content.js が最後であればよい。
 */
(() => {
  'use strict';

  const GHP = (globalThis.GHP ||= {});

  GHP.EXT_NAME = 'GitHub Helper';

  /** 各 usecase が { setting, run } を登録し、src/content.js が順に実行する */
  GHP.usecases = [];

  /** ファイル表示ページに差し込むボタンの id */
  GHP.BTN_ID = 'ghp-preview-btn';
  /** 差分ページに差し込むボタンの class */
  GHP.DIFF_BTN_CLASS = 'ghp-diff-preview-btn';

  /** リソース取得の同時実行数 */
  GHP.FETCH_CONCURRENCY = 6;
  /** CSS の @import を展開する深さの上限 */
  GHP.MAX_CSS_IMPORT_DEPTH = 3;

  /** プレビューを描画する拡張機能ページ */
  GHP.VIEWER_PAGE = 'src/usecases/html-preview/viewer/viewer.html';

  GHP.log = {
    debug: (...args) => console.debug(`[${GHP.EXT_NAME}]`, ...args),
    error: (...args) => console.error(`[${GHP.EXT_NAME}]`, ...args),
  };
})();
