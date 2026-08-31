import "../ui.css";
import { getSettings, saveSettings } from "../shared/storage";
import type { PendingItem, SyncStatus } from "../shared/types";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const enabled = $<HTMLInputElement>("enabled");
const syncButton = $<HTMLButtonElement>("syncNow");
const actionMessage = $("actionMessage");

function showState(response: Record<string, unknown>): void {
  const status = (response.lastStatus ?? { state: "idle", message: "Waiting for an accepted submission." }) as SyncStatus;
  const card = $("statusCard");
  card.className = `status-card ${status.state}`;
  $("statusTitle").textContent = status.problemTitle || (status.state === "idle" ? "Ready" : status.state[0]?.toUpperCase() + status.state.slice(1));
  $("statusMessage").textContent = status.message;
  const link = $<HTMLAnchorElement>("statusLink");
  link.classList.toggle("hidden", !status.url);
  if (status.url) link.href = status.url;
  const counts = (response.syncCounts ?? {}) as Record<string, number>;
  $("todayCount").textContent = String(counts[String(response.today)] ?? 0);
  renderQueue((response.pendingQueue ?? []) as PendingItem[]);
}

function renderQueue(queue: PendingItem[]): void {
  $("queueSection").classList.toggle("hidden", queue.length === 0);
  $("queueCount").textContent = String(queue.length);
  const list = $("queueList"); list.replaceChildren();
  for (const item of queue) {
    const wrapper = document.createElement("div"); wrapper.className = "queue-item";
    const title = document.createElement("strong"); title.textContent = item.payload.problemTitle;
    const error = document.createElement("small"); error.textContent = item.lastError;
    const retry = document.createElement("button"); retry.className = "retry"; retry.textContent = item.state === "failed" ? "Retry failed item" : "Retry now";
    retry.addEventListener("click", () => void retryItem(item.id, retry));
    wrapper.append(title, error, retry); list.append(wrapper);
  }
}

async function refresh(): Promise<void> {
  const [settings, state] = await Promise.all([getSettings(), chrome.runtime.sendMessage({ type: "GET_STATE" })]);
  enabled.checked = settings.enabled;
  showState(state as Record<string, unknown>);
}

async function retryItem(id: string, button: HTMLButtonElement): Promise<void> {
  button.disabled = true; button.textContent = "Retrying…";
  await chrome.runtime.sendMessage({ type: "RETRY_PENDING", id });
  await refresh();
}

enabled.addEventListener("change", async () => {
  const settings = await getSettings(); settings.enabled = enabled.checked; await saveSettings(settings);
  actionMessage.textContent = enabled.checked ? "CodeSync is enabled." : "CodeSync is paused.";
});

syncButton.addEventListener("click", async () => {
  syncButton.disabled = true; syncButton.textContent = "Reading current page…"; actionMessage.textContent = "";
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id || !/leetcode|hackerrank|hackerearth/.test(tab.url ?? "")) throw new Error("Open a supported problem page first.");
    const result = await chrome.tabs.sendMessage(tab.id, { type: "CAPTURE_NOW" }) as { ok?: boolean; error?: string };
    actionMessage.textContent = result.ok ? "Sync request completed." : result.error || "Could not sync this page.";
  } catch (error) { actionMessage.textContent = error instanceof Error ? error.message : String(error); }
  finally { syncButton.disabled = false; syncButton.textContent = "Sync current page"; await refresh(); }
});

$("options").addEventListener("click", () => chrome.runtime.openOptionsPage());
chrome.storage.onChanged.addListener(() => void refresh());
void refresh();
