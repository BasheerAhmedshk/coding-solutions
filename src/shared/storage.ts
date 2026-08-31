import { DEFAULT_SETTINGS, type PendingItem, type Settings, type SyncStatus } from "./types";

export async function getSettings(): Promise<Settings> {
  const { settings } = await chrome.storage.local.get("settings");
  const saved = (settings ?? {}) as Partial<Settings>;
  return {
    ...DEFAULT_SETTINGS,
    ...saved,
    platforms: { ...DEFAULT_SETTINGS.platforms, ...(saved.platforms ?? {}) },
    extensionMap: { ...DEFAULT_SETTINGS.extensionMap, ...(saved.extensionMap ?? {}) }
  };
}

export async function saveSettings(settings: Settings): Promise<void> {
  await chrome.storage.local.set({ settings });
}

export async function getQueue(): Promise<PendingItem[]> {
  const { pendingQueue = [] } = await chrome.storage.local.get("pendingQueue");
  return pendingQueue as PendingItem[];
}

export async function setQueue(pendingQueue: PendingItem[]): Promise<void> {
  await chrome.storage.local.set({ pendingQueue });
}

export async function setStatus(lastStatus: SyncStatus): Promise<void> {
  await chrome.storage.local.set({ lastStatus });
}

export function dayKey(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
