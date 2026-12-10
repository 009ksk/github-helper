/**
 * 拡張機能オリジンでのリソース取得。
 *
 * content script から直接 fetch すると、ページのオリジン（github.com）を起点と
 * した CORS の制約を受ける。private リポジトリでは
 *   github.com/{owner}/{repo}/raw/… --302--> raw.githubusercontent.com/…
 * というクロスオリジンのリダイレクトが起き、cookie を送るために
 * credentials:'include' を付けると転送先が Access-Control-Allow-Origin: * を
 * 返すため CORS エラーになる。
 *
 * 拡張機能オリジンからの fetch なら host_permissions の範囲で CORS の対象外に
 * なり、cookie も送れる。
 */

import { guessMime } from './mime.js';

/** 1 リソースあたりの上限。data URL 化してメッセージで渡すため青天井にはしない */
const MAX_ASSET_BYTES = 8 * 1024 * 1024;

/**
 * manifest の host_permissions と対応。ここだけ cookie を送る。
 * 外部 CDN に credentials を付けると Access-Control-Allow-Origin: * と衝突して失敗する。
 */
const CREDENTIALED_HOSTS = new Set([
  'github.com',
  'raw.githubusercontent.com',
  'media.githubusercontent.com',
  'objects.githubusercontent.com',
]);

/** service worker には FileReader が無いので自前で base64 化する */
function toBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  const CHUNK = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary);
}

/**
 * @param {string} url
 * @param {'text'|'dataurl'} as
 * @returns {Promise<{ok: boolean, status: number, body?: string, error?: string}>}
 */
export async function fetchResource(url, as) {
  let host = '';
  try {
    host = new URL(url).host;
  } catch {
    return { ok: false, status: 0, error: '不正な URL' };
  }

  const res = await fetch(url, {
    credentials: CREDENTIALED_HOSTS.has(host) ? 'include' : 'omit',
    redirect: 'follow',
  });
  if (!res.ok) return { ok: false, status: res.status };

  if (as === 'text') {
    return { ok: true, status: res.status, body: await res.text() };
  }

  const buffer = await res.arrayBuffer();
  if (buffer.byteLength > MAX_ASSET_BYTES) {
    return { ok: false, status: res.status, error: 'サイズ超過' };
  }
  const mime = guessMime(url, res.headers.get('content-type') || '').split(';')[0];
  return { ok: true, status: res.status, body: `data:${mime};base64,${toBase64(buffer)}` };
}
