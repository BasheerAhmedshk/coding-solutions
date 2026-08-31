import { BaseAdapter, type NetworkDetail } from "./base";
import type { SubmissionPayload } from "../shared/types";

export class HackerRankAdapter extends BaseAdapter {
  readonly platform = "hackerrank" as const;

  protected isAccepted({ url, data }: NetworkDetail): { accepted: boolean; id?: string } {
    if (!/\/submissions?\//.test(url) && !/submission/i.test(url)) return { accepted: false };
    const root = data as Record<string, unknown>;
    const model = (root.model ?? root.submission ?? root) as Record<string, unknown>;
    const status = String(model.status ?? model.status_name ?? model.result ?? "").toLowerCase();
    return { accepted: status === "accepted" || status === "ac", id: String(model.id ?? model.submission_id ?? "") };
  }

  async captureNow(): Promise<SubmissionPayload | null> {
    const match = location.pathname.match(/\/challenges\/([^/]+)/);
    const pathSlug = match?.[1] ?? "";
    const title = this.textFrom(["h1.challenge-title", "h1[data-analytics='ChallengeName']", ".challenge-view h1", "h1"]);
    const editor = await this.editorState();
    if (!title || !editor.code.trim()) return null;
    const selectedLanguage = this.textFrom(["button[data-analytics*='Language']", "[class*='language-select'] button", "select[name*='language'] option:checked"]);
    const category = this.textFrom(["[data-analytics*='TrackName']", ".challenge-breadcrumb a:nth-last-child(2)"]) || "challenges";
    return {
      platform: this.platform, problemTitle: title,
      problemSlug: pathSlug || this.slug(title), category: this.slug(category),
      tags: [],
      problemStatementMarkdown: this.markdownFrom([".challenge-body-html", ".problem-statement", "[class*='challenge-body']"]),
      language: selectedLanguage || editor.language || "text", code: editor.code,
      submittedAt: new Date().toISOString(), problemUrl: location.href.split("?")[0] ?? location.href
    };
  }
}
