export type Platform = "leetcode" | "hackerrank" | "hackerearth";
export type DuplicateMode = "skip" | "overwrite" | "keep-both";

export interface SubmissionPayload {
  platform: Platform;
  problemTitle: string;
  problemSlug: string;
  difficulty?: string;
  category?: string;
  tags?: string[];
  problemStatementMarkdown: string;
  language: string;
  code: string;
  submittedAt: string;
  problemUrl: string;
  submissionId?: string;
  runtime?: string;
  memory?: string;
}

export interface PlatformAdapter {
  init(): void;
  captureNow(): Promise<SubmissionPayload | null>;
}

export interface Settings {
  token: string;
  owner: string;
  repo: string;
  branch: string;
  enabled: boolean;
  autoSync: boolean;
  duplicateMode: DuplicateMode;
  platforms: Record<Platform, boolean>;
  extensionMap: Record<string, string>;
}

export interface PendingItem {
  id: string;
  payload: SubmissionPayload;
  retries: number;
  state: "pending" | "failed";
  lastError: string;
  nextAttemptAt: number;
}

export interface SyncStatus {
  state: "idle" | "syncing" | "success" | "error";
  message: string;
  at?: string;
  url?: string;
  problemTitle?: string;
}

export const DEFAULT_EXTENSION_MAP: Record<string, string> = {
  python: "py", python3: "py", pypy: "py", pypy3: "py",
  java: "java", java8: "java", java15: "java", java17: "java",
  javascript: "js", javascript_node: "js", typescript: "ts",
  c: "c", cpp: "cpp", cpp14: "cpp", cpp17: "cpp", cpp20: "cpp",
  csharp: "cs", golang: "go", go: "go", rust: "rs", kotlin: "kt",
  swift: "swift", ruby: "rb", php: "php", scala: "scala",
  sql: "sql", mysql: "sql", mssql: "sql", oracle: "sql",
  postgres: "sql", postgresql: "sql", bash: "sh", shell: "sh"
};

export const DEFAULT_SETTINGS: Settings = {
  token: "", owner: "", repo: "", branch: "main",
  enabled: true, autoSync: true, duplicateMode: "overwrite",
  platforms: { leetcode: true, hackerrank: true, hackerearth: true },
  extensionMap: DEFAULT_EXTENSION_MAP
};

export type ExtensionMessage =
  | { type: "COMMIT_REQUESTED"; payload: SubmissionPayload; source?: "auto" | "manual" }
  | { type: "CAPTURE_NOW" }
  | { type: "TEST_CONNECTION" }
  | { type: "RETRY_PENDING"; id?: string }
  | { type: "GET_STATE" };
