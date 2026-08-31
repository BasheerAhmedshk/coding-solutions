import { BaseAdapter, type NetworkDetail } from "./base";
import type { SubmissionPayload } from "../shared/types";

interface LeetCodeQuestion {
  title: string;
  titleSlug: string;
  difficulty: string;
  content: string;
  topicTags?: Array<{ name: string }>;
}

export class LeetCodeAdapter extends BaseAdapter {
  readonly platform = "leetcode" as const;

  protected isAccepted({ url, data }: NetworkDetail): { accepted: boolean; id?: string } {
    if (!/\/submissions\/detail\/\d+\/check\//.test(url)) return { accepted: false };
    const item = data as Record<string, unknown>;
    const status = String(item.status_msg ?? item.status_display ?? "").toLowerCase();
    return { accepted: status === "accepted", id: String(item.submission_id ?? url.match(/detail\/(\d+)/)?.[1] ?? "") };
  }

  private async question(slug: string): Promise<LeetCodeQuestion | null> {
    const query = `query questionData($titleSlug: String!) { question(titleSlug: $titleSlug) { title titleSlug difficulty content topicTags { name } } }`;
    try {
      const response = await fetch("https://leetcode.com/graphql/", {
        method: "POST", credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ query, variables: { titleSlug: slug } })
      });
      const json = await response.json() as { data?: { question?: LeetCodeQuestion } };
      return json.data?.question ?? null;
    } catch { return null; }
  }

  async captureNow(): Promise<SubmissionPayload | null> {
    const pathMatch = location.pathname.match(/\/problems\/([^/]+)/);
    const urlSlug = pathMatch?.[1] ?? "";
    const question = urlSlug ? await this.question(urlSlug) : null;
    const editor = await this.editorState();
    const verdict = (this.lastVerdictData ?? {}) as Record<string, unknown>;
    const title = question?.title || this.textFrom(["[data-cy='question-title']", "a[href*='/problems/'] h1", "div[class*='text-title-large']"]);
    if (!title || !editor.code.trim()) return null;
    const language = String(verdict.lang ?? verdict.pretty_lang ?? (editor.language || "text"));
    return {
      platform: this.platform,
      problemTitle: title,
      problemSlug: question?.titleSlug || urlSlug || this.slug(title),
      difficulty: question?.difficulty || this.textFrom(["[diff]", "div[class*='text-difficulty']"]),
      tags: question?.topicTags?.map((tag) => tag.name) ?? [],
      problemStatementMarkdown: question?.content ? this.turndown.turndown(question.content) : this.markdownFrom(["[data-track-load='description_content']", "div[class*='elfjS']"]),
      language, code: editor.code, submittedAt: new Date().toISOString(),
      problemUrl: `${location.origin}/problems/${question?.titleSlug || urlSlug}/`,
      submissionId: String(verdict.submission_id ?? "") || undefined,
      runtime: String(verdict.status_runtime ?? verdict.runtime ?? "") || undefined,
      memory: String(verdict.status_memory ?? verdict.memory ?? "") || undefined
    };
  }
}
