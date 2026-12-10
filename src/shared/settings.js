/**
 * 機能ごとの ON/OFF（chrome.storage.sync）。content script とポップアップの両方から読み込む。
 */
(() => {
  'use strict';

  const GHP = (globalThis.GHP ||= {});

  const DEFAULTS = { preview: true, reviewMarks: true };
  let values = { ...DEFAULTS };

  GHP.settings = {
    async load() {
      try {
        values = { ...DEFAULTS, ...(await chrome.storage.sync.get(DEFAULTS)) };
      } catch (err) {
        GHP.log.error('設定を読めないので既定値で動かします', err);
      }
    },

    set(name, value) {
      values[name] = value;
      return chrome.storage.sync.set({ [name]: value });
    },

    /** @param {() => void} callback */
    onChange(callback) {
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area !== 'sync') return;
        for (const [key, { newValue }] of Object.entries(changes)) {
          if (key in DEFAULTS) values[key] = newValue ?? DEFAULTS[key];
        }
        callback();
      });
    },

    enabled(name) {
      return values[name] !== false;
    },
  };
})();
