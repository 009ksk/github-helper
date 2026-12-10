# GitHub Helper

GitHub 上の HTML ファイルページに「Preview」ボタンを追加し、そのままブラウザでレンダリング結果を確認できる Chrome 拡張機能（Manifest V3）。

## どこに Preview ボタンが出るか

| ページ | 出る場所 |
| --- | --- |
| ファイル表示（`/blob/…`） | コピー / ダウンロードが並ぶアイコン群の末尾（👁 アイコン） |
| PR の Changes（`/pull/N/changes`） | HTML ファイルの差分ヘッダ |
| PR の Files changed（`/pull/N/files`） | 同上 |
| コミット（`/commit/{sha}`） | 同上 |
| 比較（`/compare/…`） | 同上 |

差分ページのファイル検出は、GitHub の UI 変更に耐えるよう5系統を併用している。

1. `data-path` / `data-tagsearch-path` / `data-file-path` を持つ差分ブロック（旧 UI）
2. ファイル名が `title` / `aria-label` に入っている見出し
3. blob へのリンク（"View file" 等）からパスを逆算
4. 差分ヘッダらしいコンテナ内で、テキストがそのままファイルパスになっている要素
5. 左のファイルツリー（`<li role="treeitem">` の `id` が完全パス）。新しい Changes タブはこの経路

新しい Changes タブでは、差分パネルではなく **ファイルツリーの行末** にボタンを置く。
差分パネル側にも挿し込む実装を試したが、

- パネルは遅延描画で、クリック時点でまだ存在しないことがある
- React 管理下の DOM なので再描画で消される
- 隠れたオーバーフローメニューの中に入ってしまうことがある

と不安定だった。ツリーの行は常に存在し構造も安定しているため、そちらに固定している。

ボタンは GitHub 純正のものと見分けが付くよう **アクセントカラー（青）** で塗ってある。
ホバーすると「HTML プレビュー / パス / GitHub Helper が追加したボタンです」が出る。

差分ヘッダは `index.html`、ファイルツリーは `docs/index.html` のように粒度の違う表記をするため、
重複判定は「片方がもう片方の末尾になっていれば同一ファイル」とみなしている。

## インストール

1. `chrome://extensions` を開く
2. 「デベロッパーモード」を ON
3. 「パッケージ化されていない拡張機能を読み込む」でこのフォルダを選択

ビルドは不要。ソースを編集したら、拡張機能カードの 🔄 と対象ページの再読み込みで反映される。

## テスト

```
npm install   # jsdom（テスト時のみ必要）
npm test
```

jsdom 上に GitHub のページを再現し、`manifest.json` に書かれた順で content script を
読み込んで動かす。ネットワークは差し替えるが、取得処理は実際の
`src/usecases/html-preview/background/fetch.js` をそのまま呼ぶ。

- `test/html-preview/blob-page.test.mjs` — ボタン生成、相対 / ルート相対パスの解決、private リポジトリ、取得漏れの警告
- `test/html-preview/diff-page.test.mjs` — 差分ページのファイル検出と挿入位置、重複防止
- `test/html-preview/head-ref.test.mjs` — PR の head ref をどこから取るか、失敗時のエラー内容
- `test/pr-review-marks/review-marks.test.mjs` — PR 一覧の承認マーク（Comfortable / Compact）
- `test/popup.test.mjs` — 機能ごとの ON/OFF
- `test/helpers/fixtures.mjs` — 実際の GitHub から採取した DOM 構造（架空のリポジトリ名に置換済み）

GitHub の UI が変わってボタンが出なくなったときは、壊れたページの DOM を
`fixtures.mjs` に追加してから直すと再発を防ぎやすい。

## ファイル構成

Chrome から呼ばれる入口（ハンドラ）を `src/` 直下に置き、機能は `src/usecases/` に 1 フォルダずつ置く。
機能の中は、どこで動くか（content / background / viewer）でさらに分ける。

```
manifest.json
icons/               拡張機能のアイコン（icon.svg から各サイズの PNG を書き出し）
src/
  content.js         content script のハンドラ。設定を読み、DOM の変化のたびに usecase を実行
  service-worker.js  background のハンドラ。content script からの取得依頼を受ける
  popup/             ツールバーのポップアップ（機能ごとの ON/OFF）
  options/           説明ページ（拡張機能のオプションページ）
  shared/
    core.js            共有名前空間・定数・ログ・usecase の登録先
    settings.js        機能ごとの ON/OFF（chrome.storage.sync）。ポップアップからも読む
  usecases/
    html-preview/      HTML ファイルのプレビュー
      content/
        util.js            汎用ヘルパ（パス判定・並列実行など）
        net.js             background への取得依頼
        github.js          GitHub の URL 構造とページ種別の判定
        refs.js            PR の head ref を探す（埋め込み JSON / SHA / ブランチ）
        targets.js         取得先候補の組み立てと順次試行
        fetcher.js         1 プレビュー分の取得・キャッシュ・URL 解決
        rewrite-css.js     CSS の url() と @import を解決
        rewrite-html.js    HTML 内の参照をすべてインライン化
        preview.js         プレビューの組み立てとタブ起動
        buttons.js         ボタンの生成
        discover.js        差分ページ上のファイルと挿入位置の探索
        index.js           ボタンの差し込み（usecase として登録）
      background/
        fetch.js           取得本体（cookie の出し分け・サイズ上限・base64 化）
        mime.js            拡張子からの MIME 推定
      viewer/          プレビューを表示する拡張機能ページ
        viewer.html / viewer.js    ペイロードを受け取り sandbox に渡す
        sandbox.html / sandbox.js  一意なオリジンで実際に HTML を描画する
    pr-review-marks/   PR 一覧の承認マーク
      content/
        review-state.js    PR ごとのレビュー状態（page_data/review_requests）の取得とキャッシュ
        marks.js           一覧の行の読み取りとマークの描画
        index.js           実行の流れ（usecase として登録）
test/              usecase ごとのフォルダに、jsdom 上で content script を動かす回帰テスト
```

content script は同じ isolated world で順に実行されるため、トップレベルの
`const` / `let` はファイル間で衝突する。各ファイルを IIFE で包み、`globalThis.GHP`
にぶら下げて共有している。参照は呼び出し時に解決されるので、読み込み順の制約は
**`shared/` を最初に、`src/content.js` を最後に置くこと**だけ。

機能を足すときは `src/usecases/<名前>/content/index.js` で
`GHP.usecases.push({ setting, run })` し、`settings.js` の既定値とポップアップに項目を足す。

background は ESM（manifest の `"type": "module"`）なので `import` / `export` で分割している。
`src/usecases/html-preview/background/package.json` はテストを Node で走らせるときに ESM と認識させるためだけの
ファイルで、拡張機能の動作には関与しない。

## 取得先 URL の決め方

1 つの URL に賭けると private リポジトリや PR の差分で 404 になるため、候補を順に試して
最初に 200 が返ったものを採用する。全滅した場合は試した URL 一覧をエラーとして表示する。

| ページ | 候補（上から順に試す） |
| --- | --- |
| `/blob/…` | Raw ボタンの href → `raw.githubusercontent.com/{o}/{r}/{ref}/{path}` → `github.com/{o}/{r}/raw/{ref}/{path}` |
| `/pull/N/changes`<br>`/pull/N/files` | 差分内の blob リンクから取った SHA → `refs/pull/N/head` → ページ内に現れるコミット SHA → PR ヘッダの head ブランチ |
| `/commit/{sha}` | その SHA |
| `/compare/a...b` | `b` 側の ref |

private リポジトリでは `raw.githubusercontent.com` の `?token=` が **ファイル単位** で発行されるため、
兄弟ファイル（CSS や画像）には効かない。その場合は cookie で読める
`github.com/{o}/{r}/raw/{ref}/{path}` を自動で代替に使う。

また `raw.githubusercontent.com` は cookie 認証に対応しておらず、`github.com/…/raw/` は
`refs/pull/N/head` 形式を解決しない。つまり **private リポジトリの PR では
`refs/pull/N/head` はどちらの経路でも取得できない**。

新しい Changes タブには 40 桁のコミット SHA がリンクとして現れないため、最終的な頼みは
PR ヘッダの「… wants to merge N commits into `base` from `head`」に出る **head ブランチの
`/tree/` リンク**になる。fork からの PR ではリンク先が fork 側なので owner/repo ごと引き継ぐ。
base ブランチも同じ形で並ぶので、head を先に試すよう順序を制御している。

実際にどの URL で取得できたかは Console に出る。

```
[GitHub Helper] 取得成功: https://github.com/{owner}/{repo}/raw/{branch}/docs/index.html
```

## 仕組み

```
[github.com] content script
     │ 1. 既存ボタンを複製して 👁 ボタンを挿入          (buttons / discover / index)
     │ 2. クリック → 先にビュータブを開く              (preview)
     │    ※ fetch を待ってから開くとポップアップブロックに掛かる
     │ 3. 取得先候補を順に試して HTML を取得            (targets → net → background)
     │ 4. CSS / JS / 画像 / フォントを再帰的に解決      (rewrite-html / rewrite-css)
     │ 5. chrome.storage.local にペイロードを保存
     ▼
[chrome-extension://…/src/usecases/html-preview/viewer/viewer.html]
     │ 6. ペイロードを取り出して postMessage
     ▼
[src/usecases/html-preview/viewer/sandbox.html]（opaque origin / unsafe-inline 許可）
       7. document.write でレンダリング
```

`about:blank` は生成元（github.com）の CSP を継承するため、`window.open('')` +
`document.write` ではスタイルもスクリプトもほぼ全てブロックされる。
そのため描画は必ず sandbox ページ上で行っている。

### なぜ取得を background に置いているか

content script からの fetch はページのオリジン（github.com）を起点とした CORS の
制約を受ける。private リポジトリでは

```
github.com/{owner}/{repo}/raw/…  --302-->  raw.githubusercontent.com/…
```

というクロスオリジンのリダイレクトが発生し、cookie を送るために
`credentials:'include'` を付けるとリダイレクト先が `Access-Control-Allow-Origin: *`
を返すため **"Failed to fetch"（CORS エラー）** になる。
拡張機能オリジンからの fetch なら host_permissions の範囲で CORS の対象外となり、
cookie も送れるため、取得はすべて service worker 側で行っている。

## 対応している参照

- 相対パス（`style.css` / `../assets/logo.png`）
- ルート相対パス（`/assets/app.css`）— リポジトリルート基準で解決
- `<link rel=stylesheet>` → `<style>` にインライン化
- CSS 内の `url()` と `@import`（3 段まで再帰）
- `<style>` タグ・`style` 属性内の `url()`
- `<script src>` → インライン化（CORS 許可済みの CDN も可）
- `img` / `video` / `audio` / `source` / `iframe` / `object` / favicon / `srcset`
- private リポジトリの `?token=` 引き継ぎ
- リポジトリ内へのリンクは github.com のページ URL に変換

## 既知の制限

- ES module の相対 `import` は解決しない（警告バーに表示）
- `fetch` / `XHR` で動的に読むデータは解決しない
- 8MB を超えるリソースはインライン化せず元の URL のまま
- CORS を許可していない外部 CDN のスクリプトは実行されない
