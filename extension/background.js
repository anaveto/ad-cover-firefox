'use strict';

const api = globalThis.browser;

api.commands.onCommand.addListener(async (command) => {
  if (command !== 'start-selection') return;

  try {
    const [tab] = await api.tabs.query({ active: true, currentWindow: true });
    if (!tab || tab.id == null) return;
    await api.tabs.sendMessage(tab.id, { type: 'ac:start-selection' });
  } catch {
    // The active tab has no content script (about:, PDF viewer, add-on page, etc.).
  }
});
