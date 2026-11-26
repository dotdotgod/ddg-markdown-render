import { createActionHandler } from './action.js';

const handleAction = createActionHandler(chrome);
chrome.action.onClicked.addListener(tab => handleAction(tab).catch(() => {
  // A closed tab/window or denied popup cannot display an error; never log page data.
}));
