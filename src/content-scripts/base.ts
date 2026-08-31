import TurndownService from "turndown";
import type { PlatformAdapter, SubmissionPayload } from "../shared/types";
import { getSettings } from "../shared/storage";

export interface NetworkDetail { url: string; data: unknown }

export abstract class BaseAdapter implements PlatformAdapter {
  abstract readonly platform: SubmissionPayload["platform"];
  protected lastVerdictData: unknown;
  private captured = new Set<string>();
  private captureInProgress = false;
  protected turndown = new TurndownService({ headingStyle: "atx", codeBlockStyle: "fenced", bulletListMarker: "-" });

  init(): void {
    window.addEventListener("codesync:network", ((event: CustomEvent<NetworkDetail>) => {
      void this.handleNetwork(event.detail);
    }) as EventListener);
    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (message?.type !== "CAPTURE_NOW") return;
      void this.captureAndSend("manual").then(sendResponse);
      return true;
    });
  }

  protected abstract isAccepted(detail: NetworkDetail): { accepted: boolean; id?: string };
  abstract captureNow(): Promise<SubmissionPayload | null>;

  private async handleNetwork(detail: NetworkDetail): Promise<void> {
    const verdict = this.isAccepted(detail);
    if (!verdict.accepted) return;
    const key = verdict.id || `${this.platform}:${location.pathname}`;
    if (this.captured.has(key)) return;
    this.captured.add(key);
    this.lastVerdictData = detail.data;
    await this.captureAndSend("auto");
  }

  private async captureAndSend(source: "auto" | "manual"): Promise<{ ok: boolean; error?: string }> {
    if (this.captureInProgress) return { ok: false, error: "A capture is already running." };
    this.captureInProgress = true;
    try {
      const settings = await getSettings();
      if (!settings.enabled || !settings.platforms[this.platform]) {
        return { ok: false, error: `${this.platform} sync is disabled.` };
      }
      if (source === "auto" && !settings.autoSync) return { ok: false, error: "Automatic sync is disabled." };
      const payload = await this.captureNow();
      if (!payload) return { ok: false, error: "Could not read the problem and editor. Keep the problem page open and try again." };
      const response = await chrome.runtime.sendMessage({ type: "COMMIT_REQUESTED", payload, source });
      return response ?? { ok: false, error: "The background worker did not respond." };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) };
    } finally {
      this.captureInProgress = false;
    }
  }

  protected markdownFrom(selectors: string[]): string {
    const element = selectors.map((selector) => document.querySelector(selector)).find(Boolean);
    return element ? this.turndown.turndown((element as HTMLElement).innerHTML) : "";
  }

  protected textFrom(selectors: string[]): string {
    for (const selector of selectors) {
      const text = document.querySelector(selector)?.textContent?.trim();
      if (text) return text;
    }
    return "";
  }

  protected slug(value: string): string {
    return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "unknown-problem";
  }

  protected async editorState(): Promise<{ code: string; language: string }> {
    const requestId = crypto.randomUUID();
    return new Promise((resolve) => {
      const timer = window.setTimeout(() => {
        cleanup();
        const textarea = document.querySelector<HTMLTextAreaElement>("textarea");
        resolve({ code: textarea?.value ?? "", language: "" });
      }, 800);
      const handler = (event: Event) => {
        const detail = (event as CustomEvent<{ requestId: string; code: string; language: string }>).detail;
        if (detail.requestId !== requestId) return;
        cleanup();
        resolve({ code: detail.code ?? "", language: detail.language ?? "" });
      };
      const cleanup = () => {
        window.clearTimeout(timer);
        window.removeEventListener("codesync:editor-response", handler);
      };
      window.addEventListener("codesync:editor-response", handler);
      window.dispatchEvent(new CustomEvent("codesync:editor-request", { detail: { requestId } }));
    });
  }
}
