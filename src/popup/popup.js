(async () => {
  'use strict';

  const { settings } = globalThis.GHP;
  await settings.load();

  for (const input of document.querySelectorAll('input[type="checkbox"]')) {
    input.checked = settings.enabled(input.name);
    input.addEventListener('change', () => settings.set(input.name, input.checked));
  }

  document.querySelector('[data-action="help"]').addEventListener('click', (event) => {
    event.preventDefault();
    chrome.runtime.openOptionsPage();
  });
})();
