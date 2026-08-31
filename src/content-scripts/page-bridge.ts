type EditorState = { code: string; language: string };

declare global {
  interface Window {
    monaco?: { editor?: { getModels?: () => Array<{ getValue(): string; getLanguageId?: () => string }> } };
    ace?: { edit?: (element: Element) => { getValue(): string; session?: { getMode?: () => { $id?: string } } } };
  }
}

const NETWORK_EVENT = "codesync:network";

function emitNetwork(url: string, data: unknown): void {
  window.dispatchEvent(new CustomEvent(NETWORK_EVENT, { detail: { url, data } }));
}

function inspectResponse(response: Response): void {
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("json")) return;
  response.clone().json().then((data) => emitNetwork(response.url, data)).catch(() => undefined);
}

const originalFetch = window.fetch;
window.fetch = async function (...args: Parameters<typeof fetch>): Promise<Response> {
  const response = await originalFetch.apply(this, args);
  inspectResponse(response);
  return response;
};

const originalOpen = XMLHttpRequest.prototype.open;
XMLHttpRequest.prototype.open = function (method: string, url: string | URL, ...rest: unknown[]): void {
  this.addEventListener("load", () => {
    try {
      const contentType = this.getResponseHeader("content-type") ?? "";
      const data = this.responseType === "json"
        ? this.response
        : contentType.includes("json") || this.responseText.trim().startsWith("{")
          ? JSON.parse(this.responseText)
          : null;
      if (data) emitNetwork(this.responseURL || String(url), data);
    } catch { /* Ignore non-JSON responses. */ }
  });
  const async = rest[0] === undefined ? true : Boolean(rest[0]);
  originalOpen.call(this, method, url, async, rest[1] as string | undefined, rest[2] as string | undefined);
};

function getEditorState(): EditorState {
  try {
    const model = window.monaco?.editor?.getModels?.()[0];
    if (model) return { code: model.getValue(), language: model.getLanguageId?.() ?? "" };
  } catch { /* Try the next editor. */ }

  const codeMirror = document.querySelector(".CodeMirror") as (Element & {
    CodeMirror?: { getValue(): string; getOption?(key: string): unknown };
  }) | null;
  if (codeMirror?.CodeMirror) {
    const mode = codeMirror.CodeMirror.getOption?.("mode");
    const language = typeof mode === "string" ? mode : "";
    return { code: codeMirror.CodeMirror.getValue(), language };
  }

  const aceElement = document.querySelector(".ace_editor");
  try {
    if (aceElement && window.ace?.edit) {
      const editor = window.ace.edit(aceElement);
      const mode = editor.session?.getMode?.().$id?.split("/").pop() ?? "";
      return { code: editor.getValue(), language: mode };
    }
  } catch { /* Use textarea fallback below. */ }

  const textarea = document.querySelector<HTMLTextAreaElement>(
    "textarea[data-cy*='code'], textarea.inputarea, textarea"
  );
  return { code: textarea?.value ?? "", language: "" };
}

window.addEventListener("codesync:editor-request", ((event: CustomEvent<{ requestId: string }>) => {
  window.dispatchEvent(new CustomEvent("codesync:editor-response", {
    detail: { requestId: event.detail.requestId, ...getEditorState() }
  }));
}) as EventListener);

export {};
