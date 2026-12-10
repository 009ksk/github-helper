/**
 * 機能ごとの ON/OFF。ポップアップが chrome.storage.sync に保存する。
 */
(() => {
  'use strict';

  const GHP = (globalThis.GHP ||= {});

  const DEFAULTS = { preview: true, reviewMarks: true };
  let values = { ...DEFAULTS };

  GHP.settings = {
    DEFAULTS,

    async load() {
      try {
        values = { ...DEFAULTS, ...(await chrome.storage.sync.get(DEFAULTS)) };
      } catch (err) {
        GHP.log.error('設定を読めないので既定値で動かします', err);
      }
    },

    /** @param {(changedKeys: string[]) => void} callback */
    onChange(callback) {
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area !== 'sync') return;
        for (const [key, { newValue }] of Object.entries(changes)) {
          if (key in DEFAULTS) values[key] = newValue ?? DEFAULTS[key];
        }
        callback(Object.keys(changes));
      });
    },

    enabled(name) {
      return values[name] !== false;
    },
  };
})();
