/**
 * content script を jsdom 上で動かすための土台。
 *
 * - manifest.json に書かれた順で content script を連結する（実際の読み込み順と同じ）
 * - chrome.runtime.sendMessage は実際の background 実装（src/usecases/html-preview/background/fetch.js）に繋ぐ
 * - ネットワークは fetchImpl で差し替える
 */
import fs from 'node:fs';
import { JSDOM } from 'jsdom';

const ROOT = new URL('../../', import.meta.url);
const readText = (relative) => fs.readFileSync(new URL(relative, ROOT), 'utf8');

const manifest = JSON.parse(readText('manifest.json'));

export const CONTENT_SRC = manifest.content_scripts[0].js
  .map((relative) => `//# ${relative}\n${readText(relative)}`)
  .join('\n;\n');

const { fetchResource } = await import(new URL('src/usecases/html-preview/background/fetch.js', ROOT));

/** fetchImpl が返す Response 風オブジェクト */
export function makeResponse(body, contentType = 'text/plain') {
  return {
    ok: true,
    status: 200,
    headers: { get: () => contentType },
    text: async () => body,
    arrayBuffer: async () => new TextEncoder().encode(body).buffer,
  };
}

export const notFound = (status = 404) => ({
  ok: false,
  status,
  headers: { get: () => null },
});

/**
 * 仮想ファイル群から fetchImpl を作る。
 * @param {string} root 200 を返す URL の接頭辞
 * @param {Record<string, string>} files キーはデコード済みのリポジトリ内パス
 */
export function serveFiles(root, files) {
  return (url) => {
    if (!url.startsWith(root)) return notFound();
    const path = decodeURIComponent(url.slice(root.length).split('?')[0]);
    const body = files[path];
    return body === undefined ? notFound() : makeResponse(body);
  };
}

/**
 * content script を読み込んだページを 1 つ作る。
 *
 * @param {{url: string, body: string, fetchImpl?: (url: string) => object, pageFetch?: (url: string, options?: object) => object}} options
 *   pageFetch は content script が background を通さず直接呼ぶ window.fetch
 *   settings は chrome.storage.sync に保存済みの機能の ON/OFF
 * @returns {Promise<{window, document, tried: [string, string][], state: {payload: ?object}}>}
 *   tried には [URL, credentials] が取得順に入る
 */
export async function loadPage({ url, body, fetchImpl, pageFetch, settings = {} }) {
  const tried = [];
  const dom = new JSDOM(`<!DOCTYPE html><body>${body}</body>`, {
    url,
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  });
  const { window } = dom;
  const state = { payload: null };

  const sendMessage = async (message) => {
    if (!message || message.type !== 'ghp:fetch') return undefined;
    globalThis.fetch = async (target, options) => {
      tried.push([String(target), options.credentials]);
      return fetchImpl ? fetchImpl(String(target)) : notFound();
    };
    return fetchResource(message.url, message.as);
  };

  window.chrome = {
    runtime: { id: 'test-extension', getURL: (path) => path, sendMessage },
    storage: {
      sync: {
        get: async (defaults) => ({ ...defaults, ...settings }),
      },
      onChanged: { addListener: () => {} },
      local: {
        set: async (items) => {
          state.payload = Object.values(items)[0];
        },
      },
    },
  };
  window.fetch = async (target, options) =>
    pageFetch ? pageFetch(String(target), options) : notFound();
  window.open = () => ({});
  window.alert = () => {};
  if (!window.crypto.randomUUID) window.crypto.randomUUID = () => 'test-uuid';

  // content script のデバッグログはテスト出力を埋めるので黙らせる
  window.console.debug = () => {};
  window.console.error = () => {};

  window.eval(CONTENT_SRC);
  await settle();

  return { window, document: window.document, tried, state };
}

/** ボタンをクリックし、プレビュー生成の完了を待つ */
export async function click(window, button, ms = 400) {
  button.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
  await settle(ms);
}

/** requestAnimationFrame と非同期処理が落ち着くまで待つ */
export function settle(ms = 100) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** 取得順の URL を読みやすい形で取り出す */
export const triedUrls = (tried) => tried.map(([url]) => decodeURIComponent(url));
