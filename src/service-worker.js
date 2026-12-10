/** content script からの取得依頼を受ける窓口。 */

import { fetchResource } from './usecases/html-preview/background/fetch.js';

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || message.type !== 'ghp:fetch') return undefined;

  fetchResource(message.url, message.as)
    .then(sendResponse)
    .catch((err) => sendResponse({ ok: false, status: 0, error: err.message || String(err) }));

  return true; // 非同期に応答する
});
