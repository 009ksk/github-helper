(async () => {
  'use strict';

  const DEFAULTS = { preview: true, reviewMarks: true };
  const values = await chrome.storage.sync.get(DEFAULTS);

  for (const input of document.querySelectorAll('input[type="checkbox"]')) {
    input.checked = values[input.name] !== false;
    input.addEventListener('change', () => {
      chrome.storage.sync.set({ [input.name]: input.checked });
    });
  }

  document.querySelector('[data-action="help"]').addEventListener('click', (event) => {
    event.preventDefault();
    chrome.runtime.openOptionsPage();
  });
})();
