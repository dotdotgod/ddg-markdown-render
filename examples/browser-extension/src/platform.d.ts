export interface ActionTab {
  id: number;
  windowId: number;
  url?: string;
}

export interface ChromePlatform {
  tabs: {
    query(options: { active: true; lastFocusedWindow: true }): Promise<ActionTab[]>;
  };
  scripting: {
    executeScript(options: {
      target: { tabId: number; frameIds: number[] };
      world: 'ISOLATED';
      files: string[];
    }): Promise<unknown>;
  };
  action: {
    setPopup(options: { tabId: number; popup: string }): Promise<void>;
    openPopup(options: { windowId: number }): Promise<unknown>;
    onClicked: { addListener(listener: (tab: ActionTab) => unknown): void };
  };
}

declare global {
  const chrome: ChromePlatform;
}
