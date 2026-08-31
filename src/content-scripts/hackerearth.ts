import { BaseAdapter, type NetworkDetail } from "./base";
import type { SubmissionPayload } from "../shared/types";

export class HackerEarthAdapter extends BaseAdapter {
  readonly platform = "hackerearth" as const;

  protected isAccepted({ url, data }: NetworkDetail): { accepted: boolean; id?: string } {
    if (!/(submission|verdict|status)/i.test(url)) return { accepted: false };
    const root = data as Record<string, unknown>;
    const model = (root.data ?? root.submission ?? root) as Record<string, unknown>;
    const status = String(model.verdict ?? model.status ?? model.result ?? "").toLowerCase();
    return { accepted: ["ac", "accepted", "success"].includes(status), id: String(model.id ?? model.submission_id ?? "") };
  }

  async captureNow(): Promise<SubmissionPayload | null> {
    const match = location.pathname.match(/\/problem\/([^/]+)/);
    const title = this.textFrom(["h1.problem-title", ".problem-title", "h1"]);
    const editor = await this.editorState();
    if (!title || !editor.code.trim()) return null;
    const difficulty = this.textFrom([".difficulty", "[class*='difficulty']"]);
    const language = this.textFrom([".language-selector button", "select[name*='language'] option:checked"]);
    return {
      platform: this.platform, problemTitle: title,
      problemSlug: match?.[1] || this.slug(title), difficulty: difficulty || "uncategorized",
      tags: [],
      problemStatementMarkdown: this.markdownFrom([".problem-statement", ".problem-details", "[class*='problem-statement']"]),
      language: language || editor.language || "text", code: editor.code,
      submittedAt: new Date().toISOString(), problemUrl: location.href.split("?")[0] ?? location.href
    };
  }
}
