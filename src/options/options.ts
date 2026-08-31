import "../ui.css";
import { DEFAULT_SETTINGS, type Settings } from "../shared/types";
import { getSettings, saveSettings } from "../shared/storage";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const field = (id: string) => $<HTMLInputElement>(id);

function collect(): Settings {
  let extensionMap: Record<string, string>;
  try { extensionMap = JSON.parse($<HTMLTextAreaElement>("extensionMap").value) as Record<string, string>; }
  catch { throw new Error("Language extensions must be valid JSON."); }
  if (!extensionMap || Array.isArray(extensionMap) || Object.values(extensionMap).some((value) => typeof value !== "string")) throw new Error("Language extensions must be a JSON object with string values.");
  return {
    token: field("token").value.trim(), owner: field("owner").value.trim(), repo: field("repo").value.trim(),
    branch: field("branch").value.trim() || "main", enabled: true, autoSync: field("autoSync").checked,
    duplicateMode: $<HTMLSelectElement>("duplicateMode").value as Settings["duplicateMode"],
    platforms: { leetcode: field("leetcode").checked, hackerrank: field("hackerrank").checked, hackerearth: field("hackerearth").checked },
    extensionMap
  };
}

function populate(settings: Settings): void {
  field("token").value = settings.token; field("owner").value = settings.owner; field("repo").value = settings.repo; field("branch").value = settings.branch;
  field("autoSync").checked = settings.autoSync; $<HTMLSelectElement>("duplicateMode").value = settings.duplicateMode;
  field("leetcode").checked = settings.platforms.leetcode; field("hackerrank").checked = settings.platforms.hackerrank; field("hackerearth").checked = settings.platforms.hackerearth;
  $<HTMLTextAreaElement>("extensionMap").value = JSON.stringify(settings.extensionMap, null, 2);
}

function toast(message: string, kind: "success" | "error"): void {
  const result = $("saveResult"); result.textContent = message; result.className = `save-result visible ${kind}`;
  window.setTimeout(() => result.classList.remove("visible"), 3500);
}

$("toggleToken").addEventListener("click", () => {
  const input = field("token"); input.type = input.type === "password" ? "text" : "password";
  $("toggleToken").textContent = input.type === "password" ? "Show" : "Hide";
});

$("save").addEventListener("click", async () => {
  try { const previous = await getSettings(); const next = collect(); next.enabled = previous.enabled; await saveSettings(next); toast("Settings saved.", "success"); }
  catch (error) { toast(error instanceof Error ? error.message : String(error), "error"); }
});

$("test").addEventListener("click", async () => {
  const result = $("connectionResult"); result.className = "result"; result.textContent = "Testing…";
  try {
    const previous = await getSettings(); const next = collect(); next.enabled = previous.enabled; await saveSettings(next);
    const response = await chrome.runtime.sendMessage({ type: "TEST_CONNECTION" }) as { ok: boolean; repo?: string; error?: string };
    result.className = `result ${response.ok ? "success" : "error"}`; result.textContent = response.ok ? `Connected to ${response.repo}` : response.error || "Connection failed.";
  } catch (error) { result.className = "result error"; result.textContent = error instanceof Error ? error.message : String(error); }
});

$("exportSettings").addEventListener("click", async () => {
  const settings = await getSettings(); if (!field("includeToken").checked) settings.token = "";
  const blob = new Blob([JSON.stringify({ format: "codesync-settings", version: 1, settings }, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob); const link = document.createElement("a"); link.href = url; link.download = "codesync-settings.json"; link.click(); URL.revokeObjectURL(url);
});

$("importSettings").addEventListener("click", () => field("importFile").click());
field("importFile").addEventListener("change", async () => {
  const file = field("importFile").files?.[0]; if (!file) return;
  try {
    const parsed = JSON.parse(await file.text()) as { format?: string; settings?: Partial<Settings> };
    if (parsed.format !== "codesync-settings" || !parsed.settings) throw new Error("This is not a CodeSync settings backup.");
    const current = await getSettings(); const imported = { ...DEFAULT_SETTINGS, ...current, ...parsed.settings, platforms: { ...current.platforms, ...(parsed.settings.platforms ?? {}) }, extensionMap: { ...DEFAULT_SETTINGS.extensionMap, ...(parsed.settings.extensionMap ?? {}) } };
    if (!parsed.settings.token) imported.token = current.token; await saveSettings(imported); populate(imported); toast("Settings imported.", "success");
  } catch (error) { toast(error instanceof Error ? error.message : String(error), "error"); }
  field("importFile").value = "";
});

void getSettings().then(populate);
