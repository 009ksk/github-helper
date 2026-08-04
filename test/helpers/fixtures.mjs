/**
 * GitHub の DOM 構造を再現したフィクスチャ。
 *
 * 実際のページから採取した構造を、架空のリポジトリ名・パスに置き換えたもの。
 * 非 ASCII のパスは実際に不具合が出た箇所なので、あえて日本語のままにしてある。
 */

export const OWNER = 'octocat';
export const REPO = 'sample-docs';
export const HEAD_BRANCH = 'docs/update-guides';
export const HEAD_SHA = '0123456789abcdef0123456789abcdef01234567';

/** ディレクトリを含む非 ASCII のパス */
export const HTML_PATH = '資料/導入ガイド.html';
export const HTML_NAME = HTML_PATH.split('/').pop();

export const rawRoot = (ref) => `https://raw.githubusercontent.com/${OWNER}/${REPO}/${ref}/`;
export const githubRawRoot = (ref) => `https://github.com/${OWNER}/${REPO}/raw/${ref}/`;

/** 新しい Changes タブの左ファイルツリー（Primer TreeView） */
export const fileTree = (path = HTML_PATH) => `
<div id="pr-file-tree" class="PullRequestFileTree-module__FileTreeScrollable">
  <ul class="prc-TreeView-TreeViewRootUlStyles">
    <li id="${path.split('/')[0]}" role="treeitem" aria-level="1" class="PRIVATE_TreeView-item">
      <ul>
        <li id="${path}" role="treeitem" aria-level="2" tabindex="-1"
            aria-label="${path.split('/').pop()}"
            class="PRIVATE_TreeView-item DiffFileTree-module__file-tree-row">
          <div class="PRIVATE_TreeView-item-container">
            <div class="PRIVATE_TreeView-item-content">
              <span class="PRIVATE_TreeView-item-content-text">${path.split('/').pop()}</span>
            </div>
          </div>
        </li>
      </ul>
    </li>
  </ul>
</div>`;

/**
 * 新 UI の差分パネル。ファイル名だけを表示するため、
 * ツリーのフルパスと粒度が食い違い重複検出の原因になりやすい。
 */
export const diffPanel = (label = HTML_NAME) => `
<div class="Diff-module__diffTargetable">
  <div class="DiffFileHeader-module__diff-file-header">
    <h3 class="DiffFileHeader-module__file-name"><span>${label}</span></h3>
  </div>
</div>`;

/** PR ヘッダ: 「into <base> from <head>」の順にブランチが並ぶ */
export const prHeaderWithBranchLinks = () => `
<div class="gh-header-meta">
  <span>wants to merge 5 commits into</span>
  <a href="/${OWNER}/${REPO}/tree/main">main</a>
  <span>from</span>
  <a href="/${OWNER}/${REPO}/tree/${HEAD_BRANCH}">${HEAD_BRANCH}</a>
</div>`;

/** ブランチ名がリンクではなくコピーボタンの値になっているパターン */
export const prHeaderWithClipboard = () => `
<div class="gh-header-meta">
  <span>from</span>
  <clipboard-copy value="${HEAD_BRANCH}">copy</clipboard-copy>
</div>`;

/** React が埋め込む状態 JSON */
export const embeddedJson = () => `
<script type="application/json">
{"payload":{"pullRequest":{"headRefName":"${HEAD_BRANCH}","headRefOid":"${HEAD_SHA}"}}}
</script>`;

/** 旧 UI の差分ブロック（data-path と "View file" リンクを持つ） */
export const legacyDiffFile = (path, ref = HEAD_SHA) => `
<div class="file js-file" data-tagsearch-path="${path}">
  <div class="file-header" data-path="${path}">
    <div class="file-info"><a title="${path}" href="#diff-abc">${path}</a></div>
    <div class="file-actions">
      <a href="/${OWNER}/${REPO}/blob/${ref}/${path.split('/').map(encodeURIComponent).join('/')}">View file</a>
    </div>
  </div>
</div>`;

/** ファイル表示ページのツールバー（Raw + アイコンボタン群 + ドロップダウン） */
export const blobToolbar = () => `
<div class="toolbar" style="display:flex;gap:8px">
  <a data-testid="raw-button" data-hotkey="r" class="Button Button--secondary"
     href="${rawRoot('main')}${HTML_PATH.split('/').map(encodeURIComponent).join('/')}">
    <svg class="octicon octicon-file"></svg><span>Raw</span>
  </a>
  <div class="button-group" style="display:flex">
    <a data-testid="copy-raw-button" aria-describedby="tooltip-1"
       class="Button Button--iconOnly Button--secondary"><svg class="octicon octicon-copy"></svg></a>
    <a data-testid="download-raw-button"
       class="Button Button--iconOnly Button--secondary"><svg class="octicon octicon-download"></svg></a>
    <button aria-haspopup="true" class="Button Button--iconOnly"><svg class="octicon octicon-kebab"></svg></button>
  </div>
</div>
<button id="branch-picker-repos-header-ref-selector">main</button>`;
