import { GitHubClient, GitHubError, problemReadme, solutionPaths, updateIndex } from "./github";
import { dayKey, getQueue, getSettings, setQueue, setStatus } from "../shared/storage";
import type { ExtensionMessage, PendingItem, Settings, SubmissionPayload } from "../shared/types";

const MAX_RETRIES = 3;
const active = new Set<string>();

function validate(settings: Settings): void {
  if (!settings.token || !settings.owner || !settings.repo || !settings.branch) {
    throw new Error("Open CodeSync Options and save your GitHub token, owner, repository, and branch first.");
  }
}

function extensionFor(language: string, settings: Settings): string {
  const raw = language.toLowerCase().trim();
  const canonical = raw
    .replace(/c\+\+/g, "cpp")
    .replace(/c#/g, "csharp")
    .replace(/node\.js/g, "javascript")
    .replace(/postgresql/g, "postgres")
    .replace(/[^a-z0-9]+/g, "");
  const exact = settings.extensionMap[raw] ?? settings.extensionMap[canonical];
  if (exact) return exact;
  const candidates = Object.entries(settings.extensionMap)
    .map(([key, value]) => [key.replace(/c\+\+/g, "cpp").replace(/c#/g, "csharp").replace(/[^a-z0-9]+/g, ""), value] as const)
    .filter(([key]) => key.length > 0)
    .sort(([a], [b]) => b.length - a.length);
  return candidates.find(([key]) => canonical.startsWith(key))?.[1] ?? "txt";
}

async function alreadySeen(payload: SubmissionPayload): Promise<boolean> {
  const key = payload.submissionId ? `${payload.platform}:${payload.submissionId}` : "";
  if (!key) return false;
  const { seenSubmissions = [] } = await chrome.storage.local.get("seenSubmissions");
  return (seenSubmissions as string[]).includes(key);
}

async function markSeen(payload: SubmissionPayload): Promise<void> {
  if (!payload.submissionId) return;
  const { seenSubmissions = [] } = await chrome.storage.local.get("seenSubmissions");
  const key = `${payload.platform}:${payload.submissionId}`;
  const next = [...new Set([...(seenSubmissions as string[]), key])].slice(-500);
  await chrome.storage.local.set({ seenSubmissions: next });
}

async function sync(payload: SubmissionPayload): Promise<{ url: string; skipped?: boolean }> {
  const settings = await getSettings();
  validate(settings);
  if (!settings.enabled || !settings.platforms[payload.platform]) throw new Error(`${payload.platform} sync is disabled.`);
  const client = new GitHubClient(settings);
  const extension = extensionFor(payload.language, settings);
  const base = solutionPaths(payload, extension, false);
  const existingSolution = await client.get(base.solution);
  if (existingSolution && settings.duplicateMode === "skip") {
    return { url: existingSolution.html_url ?? `https://github.com/${settings.owner}/${settings.repo}/blob/${settings.branch}/${base.solution}`, skipped: true };
  }
  const paths = settings.duplicateMode === "keep-both" && existingSolution
    ? solutionPaths(payload, extension, true)
    : base;
  const message = `${existingSolution ? "Update" : "Add"}: ${payload.problemTitle} (${payload.platform}, ${payload.difficulty || payload.category || "Uncategorized"})`;
  const existingReadme = await client.get(paths.readme);
  await client.put(paths.readme, problemReadme(payload), message, existingReadme?.sha);
  const solutionExistingAtPath = paths.solution === base.solution ? existingSolution : await client.get(paths.solution);
  const url = await client.put(paths.solution, payload.code.endsWith("\n") ? payload.code : `${payload.code}\n`, message, solutionExistingAtPath?.sha);
  const root = await client.readText("README.md");
  await client.put("README.md", updateIndex(root?.text ?? "", payload, paths.folder), `Update CodeSync index: ${payload.problemTitle}`, root?.sha);
  return { url };
}

async function incrementToday(): Promise<void> {
  const key = dayKey();
  const { syncCounts = {} } = await chrome.storage.local.get("syncCounts");
  const counts = syncCounts as Record<string, number>;
  counts[key] = (counts[key] ?? 0) + 1;
  const recent = Object.fromEntries(Object.entries(counts).sort(([a], [b]) => b.localeCompare(a)).slice(0, 30));
  await chrome.storage.local.set({ syncCounts: recent });
}

function friendlyError(error: unknown): string {
  if (error instanceof GitHubError || error instanceof Error) return error.message;
  return String(error);
}

function isPermanent(error: unknown): boolean {
  return error instanceof GitHubError && [401, 403, 404, 422].includes(error.status);
}

async function enqueue(payload: SubmissionPayload, error: unknown): Promise<void> {
  const queue = await getQueue();
  const id = payload.submissionId ? `${payload.platform}:${payload.submissionId}` : `${payload.platform}:${payload.problemSlug}:${payload.submittedAt}`;
  const found = queue.find((item) => item.id === id);
  const item: PendingItem = found ?? { id, payload, retries: 0, state: "pending", lastError: "", nextAttemptAt: Date.now() + 60_000 };
  item.lastError = friendlyError(error);
  item.state = isPermanent(error) ? "failed" : "pending";
  const next = [...queue.filter((entry) => entry.id !== id), item].slice(-30);
  await setQueue(next);
}

async function commit(payload: SubmissionPayload, fromQueue = false): Promise<{ ok: boolean; error?: string; url?: string; skipped?: boolean }> {
  const lockKey = `${payload.platform}:${payload.submissionId || payload.problemSlug}`;
  if (active.has(lockKey)) return { ok: false, error: "This submission is already syncing." };
  if (!fromQueue && await alreadySeen(payload)) return { ok: true, skipped: true };
  active.add(lockKey);
  await setStatus({ state: "syncing", message: `Syncing ${payload.problemTitle}…`, problemTitle: payload.problemTitle, at: new Date().toISOString() });
  try {
    const result = await sync(payload);
    await markSeen(payload);
    if (!result.skipped) await incrementToday();
    await setStatus({ state: "success", message: result.skipped ? "Already exists; skipped." : "Synced successfully.", problemTitle: payload.problemTitle, at: new Date().toISOString(), url: result.url });
    return { ok: true, ...result };
  } catch (error) {
    const message = friendlyError(error);
    if (!fromQueue) await enqueue(payload, error);
    await setStatus({ state: "error", message, problemTitle: payload.problemTitle, at: new Date().toISOString() });
    return { ok: false, error: message };
  } finally { active.delete(lockKey); }
}

async function processQueue(onlyId?: string): Promise<{ processed: number }> {
  const queue = await getQueue();
  let processed = 0;
  const next: PendingItem[] = [];
  for (const item of queue) {
    const selected = !onlyId || item.id === onlyId;
    if (!selected || (!onlyId && (item.state === "failed" || item.nextAttemptAt > Date.now()))) {
      next.push(item); continue;
    }
    const result = await commit(item.payload, true);
    processed += 1;
    if (!result.ok) {
      item.retries += 1;
      item.lastError = result.error ?? "Unknown error";
      item.state = item.retries >= MAX_RETRIES ? "failed" : "pending";
      item.nextAttemptAt = Date.now() + Math.min(30, 2 ** item.retries * 2) * 60_000;
      next.push(item);
    }
  }
  await setQueue(next);
  return { processed };
}

async function getState(): Promise<Record<string, unknown>> {
  const data = await chrome.storage.local.get(["lastStatus", "pendingQueue", "syncCounts"]);
  return { ...data, today: dayKey() };
}

chrome.runtime.onMessage.addListener((message: ExtensionMessage, _sender, sendResponse) => {
  void (async () => {
    if (message.type === "COMMIT_REQUESTED") return commit(message.payload);
    if (message.type === "TEST_CONNECTION") {
      try { const settings = await getSettings(); validate(settings); return { ok: true, ...(await new GitHubClient(settings).test()) }; }
      catch (error) { return { ok: false, error: friendlyError(error) }; }
    }
    if (message.type === "RETRY_PENDING") return { ok: true, ...(await processQueue(message.id)) };
    if (message.type === "GET_STATE") return { ok: true, ...(await getState()) };
    return { ok: false, error: "Unsupported message." };
  })().then(sendResponse).catch((error) => sendResponse({ ok: false, error: friendlyError(error) }));
  return true;
});

chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create("codesync-retry", { periodInMinutes: 5 });
});
chrome.runtime.onStartup.addListener(() => { void processQueue(); });
chrome.alarms.onAlarm.addListener((alarm) => { if (alarm.name === "codesync-retry") void processQueue(); });
