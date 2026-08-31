import type { Settings, SubmissionPayload } from "../shared/types";

export class GitHubError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

interface GitHubContent { sha: string; content?: string; html_url?: string }
interface PutResult { content?: { html_url?: string } }

function encodePath(path: string): string {
  return path.split("/").map(encodeURIComponent).join("/");
}

function encodeBase64(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (let index = 0; index < bytes.length; index += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  }
  return btoa(binary);
}

function decodeBase64(value: string): string {
  const binary = atob(value.replace(/\n/g, ""));
  return new TextDecoder().decode(Uint8Array.from(binary, (char) => char.charCodeAt(0)));
}

export class GitHubClient {
  private readonly base: string;
  constructor(private settings: Settings) {
    this.base = `https://api.github.com/repos/${encodeURIComponent(settings.owner)}/${encodeURIComponent(settings.repo)}`;
  }

  private async request<T>(url: string, init: RequestInit = {}): Promise<T> {
    const response = await fetch(url, {
      ...init,
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${this.settings.token}`,
        "X-GitHub-Api-Version": "2022-11-28",
        ...(init.headers ?? {})
      }
    });
    if (!response.ok) {
      let detail = "";
      try { detail = String(((await response.json()) as { message?: string }).message ?? ""); } catch { /* no JSON */ }
      const guidance = response.status === 401
        ? "GitHub rejected the token. Create a new fine-grained token and save it in Options."
        : response.status === 403
          ? "GitHub denied the request. Check repository Contents: Read and write permission, repository access, and rate limits."
          : response.status === 404
            ? "Repository or branch was not found. Check owner, repository, branch, and token access."
            : detail || `GitHub request failed (${response.status}).`;
      throw new GitHubError(guidance, response.status);
    }
    if (response.status === 204) return undefined as T;
    return response.json() as Promise<T>;
  }

  async test(): Promise<{ login: string; repo: string }> {
    const user = await this.request<{ login: string }>("https://api.github.com/user");
    const repo = await this.request<{ full_name: string }>(this.base);
    return { login: user.login, repo: repo.full_name };
  }

  async get(path: string): Promise<GitHubContent | null> {
    try {
      return await this.request<GitHubContent>(`${this.base}/contents/${encodePath(path)}?ref=${encodeURIComponent(this.settings.branch)}`);
    } catch (error) {
      if (error instanceof GitHubError && error.status === 404) return null;
      throw error;
    }
  }

  async readText(path: string): Promise<{ text: string; sha: string } | null> {
    const item = await this.get(path);
    if (!item) return null;
    return { text: item.content ? decodeBase64(item.content) : "", sha: item.sha };
  }

  async put(path: string, content: string, message: string, sha?: string): Promise<string> {
    const body: Record<string, string> = {
      message, content: encodeBase64(content), branch: this.settings.branch
    };
    if (sha) body.sha = sha;
    const result = await this.request<PutResult>(`${this.base}/contents/${encodePath(path)}`, {
      method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(body)
    });
    return result.content?.html_url ?? `https://github.com/${this.settings.owner}/${this.settings.repo}/blob/${this.settings.branch}/${path}`;
  }
}

export function cleanSegment(value: string, fallback: string): string {
  return value.toLowerCase().trim().replace(/[^a-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "") || fallback;
}

export function solutionPaths(payload: SubmissionPayload, extension: string, keepBoth: boolean): { readme: string; solution: string; folder: string } {
  const platform = cleanSegment(payload.platform, "platform");
  const group = cleanSegment(payload.category || payload.difficulty || "uncategorized", "uncategorized");
  const slug = cleanSegment(payload.problemSlug || payload.problemTitle, "problem");
  const folder = `${platform}/${group}/${slug}`;
  const suffix = keepBoth ? `-${payload.submittedAt.replace(/[:.]/g, "-")}` : "";
  return { folder, readme: `${folder}/README.md`, solution: `${folder}/solution${suffix}.${cleanSegment(extension, "txt")}` };
}

export function problemReadme(payload: SubmissionPayload): string {
  const metadata = [
    payload.difficulty ? `- Difficulty: ${payload.difficulty}` : "",
    payload.category ? `- Category: ${payload.category}` : "",
    payload.tags?.length ? `- Tags: ${payload.tags.join(", ")}` : "",
    payload.runtime ? `- Runtime: ${payload.runtime}` : "",
    payload.memory ? `- Memory: ${payload.memory}` : "",
    `- Submitted: ${payload.submittedAt}`,
    `- Problem: ${payload.problemUrl}`
  ].filter(Boolean).join("\n");
  return `# ${payload.problemTitle}\n\n${metadata}\n\n## Problem Statement\n\n${payload.problemStatementMarkdown || "_Problem statement could not be extracted. Open the source link above._"}\n`;
}

export function updateIndex(current: string, payload: SubmissionPayload, folder: string): string {
  const heading = "# CodeSync Solutions";
  const columns = "| Platform | Problem | Difficulty / Category | Date | Link |\n|---|---|---|---|---|";
  const date = payload.submittedAt.slice(0, 10);
  const label = payload.difficulty || payload.category || "—";
  const safeTitle = payload.problemTitle.replace(/\|/g, "\\|");
  const row = `| ${payload.platform} | ${safeTitle} | ${label} | ${date} | [Solution](${folder}/) |`;
  const marker = `<!-- codesync:${payload.platform}:${payload.problemSlug} -->`;
  let text = current.trim();
  if (!text) text = `${heading}\n\nAutomatically maintained by CodeSync.\n\n${columns}`;
  if (!text.includes("| Platform | Problem |")) text += `\n\n## Synced Problems\n\n${columns}`;
  const escaped = marker.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const existing = new RegExp(`${escaped}\\n\\|[^\\n]*`, "m");
  if (existing.test(text)) text = text.replace(existing, `${marker}\n${row}`);
  else text += `\n${marker}\n${row}`;
  return `${text.trim()}\n`;
}
