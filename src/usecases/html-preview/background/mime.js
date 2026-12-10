/** 拡張子から MIME タイプを推定する。 */

const MIME_BY_EXT = {
  css: 'text/css',
  js: 'text/javascript',
  mjs: 'text/javascript',
  json: 'application/json',
  svg: 'image/svg+xml',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  avif: 'image/avif',
  ico: 'image/x-icon',
  woff: 'font/woff',
  woff2: 'font/woff2',
  ttf: 'font/ttf',
  otf: 'font/otf',
  eot: 'application/vnd.ms-fontobject',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
};

/**
 * raw.githubusercontent.com は CSS も画像も text/plain で返すことがあるため、
 * サーバの Content-Type が当てにならない場合は拡張子を優先する。
 *
 * @param {string} url
 * @param {string} [contentType] レスポンスの Content-Type
 */
export function guessMime(url, contentType) {
  let ext = '';
  try {
    ext = (new URL(url).pathname.match(/\.([a-z0-9]+)$/i) || [])[1] || '';
  } catch {
    /* 拡張子が取れなければ Content-Type に任せる */
  }
  const byExt = MIME_BY_EXT[ext.toLowerCase()];
  if (byExt && (!contentType || /^text\/plain|octet-stream/.test(contentType))) return byExt;
  return contentType || byExt || 'application/octet-stream';
}
