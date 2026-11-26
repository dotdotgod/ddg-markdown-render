/** @typedef {import('./platform.js').ChromePlatform} ChromePlatform */
/** @typedef {import('./platform.js').ActionTab} ActionTab */

/** @param {ChromePlatform} platform */
export function createActionHandler(platform) {
  let pending = Promise.resolve();

  /** @param {ActionTab} tab */
  async function execute(tab) {
    let supported = false;
    try {
      const { protocol } = new URL(tab.url ?? '');
      supported = protocol === 'http:' || protocol === 'https:';
    } catch { /* Missing or non-web URLs use the same generic error surface. */ }

    if (supported) {
      try {
        await platform.scripting.executeScript({
          target: { tabId: tab.id, frameIds: [0] },
          world: 'ISOLATED',
          files: ['content.js'],
        });
        return;
      } catch { /* Restricted web pages can reject injection too. */ }
    }

    // openPopup selects a window's active tab, not a tabId. Do not report on another tab.
    const [active] = await platform.tabs.query({ active: true, lastFocusedWindow: true });
    if (active?.id !== tab.id || active.windowId !== tab.windowId) return;
    try {
      await platform.action.setPopup({ tabId: tab.id, popup: 'error.html' });
      // shortcut: focus can still change after this query; replace if Chrome adds tab-targeted openPopup.
      const [current] = await platform.tabs.query({ active: true, lastFocusedWindow: true });
      if (current?.id !== tab.id || current.windowId !== tab.windowId) return;
      await platform.action.openPopup({ windowId: tab.windowId });
    } finally {
      await platform.action.setPopup({ tabId: tab.id, popup: '' });
    }
  }

  // Serialize popup setup/open/clear so overlapping clicks cannot clear a newer popup.
  /** @param {ActionTab} tab */
  return function handleAction(tab) {
    const result = pending.then(() => execute(tab));
    pending = result.catch(() => {});
    return result;
  };
}
