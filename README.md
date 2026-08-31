# CodeSync

CodeSync is a Manifest V3 browser extension for Brave and Chrome. It watches the coding platform's own submission-status responses and, after an **Accepted** verdict, saves the problem statement and your solution to a GitHub repository.

Supported platforms:

- LeetCode
- HackerRank
- HackerEarth

## What you need

You need:

1. Brave (or another Chromium browser).
2. A GitHub account.
3. A GitHub repository for your solutions. Initialize it with a README and keep note of its branch name (normally `main`).
4. One **fine-grained GitHub personal access token** restricted to that repository.

You do **not** need an OpenAI key, LeetCode key, HackerRank key, HackerEarth key, backend server, or paid API.

## Quick install in Brave

If you downloaded the complete CodeSync project:

1. Extract the ZIP file to a permanent folder. Do not delete or move it after loading the extension.
2. Open Brave and enter `brave://extensions` in the address bar.
3. Enable **Developer mode** at the top-right.
4. Click **Load unpacked**.
5. Select the extracted project's **`dist` folder**. Select the folder itself—not the ZIP and not an individual file.
6. CodeSync should appear in the extensions list. Pin it from Brave's Extensions menu if desired.
7. Open CodeSync → **Settings**, enter the GitHub details described below, save, and click **Test connection**.
8. Reload any LeetCode, HackerRank, or HackerEarth tab that was already open. Content scripts only become active after a reload.

After changing the source code, run `npm run build`, open `brave://extensions`, and click the reload icon on the CodeSync card.

## Create the GitHub token

1. Create or choose a repository, for example `coding-solutions`. Creating it with a README ensures the `main` branch exists.
2. In GitHub, open **Settings → Developer settings → Personal access tokens → Fine-grained tokens**.
3. Choose **Generate new token** and set an expiration date.
4. Select your account as the resource owner.
5. Under **Repository access**, choose **Only select repositories**, then select only the solutions repository.
6. Under **Repository permissions**, set **Contents** to **Read and write**. GitHub adds read-only Metadata permission automatically.
7. Generate the token, copy it once, and paste it into CodeSync Settings.

Do not grant Administration, Issues, Actions, organization, or account permissions. If the repository belongs to an organization, an administrator may need to approve the token.

Official references: [GitHub token guidance](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens) and [fine-grained permission reference](https://docs.github.com/rest/authentication/permissions-required-for-fine-grained-personal-access-tokens).

## Configure CodeSync

Open the extension popup and choose **Settings**.

| Setting | Example | Meaning |
|---|---|---|
| Token | `github_pat_...` | Fine-grained token from the previous section |
| Owner | `basheer-ahmed` | GitHub username or organization that owns the repo |
| Repository | `coding-solutions` | Repository name only, not its full URL |
| Branch | `main` | Existing target branch |
| Duplicate behavior | Overwrite | Replace, skip, or timestamp repeat solutions |

Keep automatic sync and the desired platforms enabled. Click **Save settings**, then **Test connection**. A successful result names the connected repository.

## Daily use

1. Open a supported problem page and write your solution.
2. Submit it normally.
3. Keep the page open until the platform shows **Accepted**.
4. CodeSync detects the verdict, reads the current editor, and commits the files.
5. Open the popup to see the status, today's count, and a GitHub link.

If automatic detection misses a verdict, keep the problem and solution open and click **Sync current page** in the popup.

The repository structure is:

```text
leetcode/easy/two-sum/
├── README.md
└── solution.py

hackerrank/sql/weather-observation-station-1/
├── README.md
└── solution.sql
```

A root `README.md` index is updated after each successful sync.

## Retry and error behavior

- Temporary network errors enter a persistent queue and retry every five minutes with backoff.
- After three unsuccessful retries, the item is marked failed and can be retried from the popup.
- `401` means the token is invalid or expired.
- `403` usually means Contents permission, repository access, organization approval, or rate limit is blocking the request.
- `404` usually means the owner, repository, or branch is incorrect, or the token cannot see the repository.

## Settings backup

The Options page can export/import a JSON backup. The token is excluded by default. Include it only when storing the backup securely; anyone with the token can write to its allowed repository until it expires or is revoked.

## Build from source

Requirements: Node.js 20 or newer and npm.

```bash
npm install
npm run build
```

Load the generated `dist` directory as the unpacked extension. For development, use `npm run dev`; after code changes, reload the extension and target page.

## Security and privacy

- The GitHub token is stored in `chrome.storage.local`, not synced to a cloud profile by this extension.
- The token is sent only to `https://api.github.com`.
- Host access is limited to the three coding platforms and GitHub's API; there is no `<all_urls>` permission.
- CodeSync has no analytics, advertisements, telemetry, remote code, or external backend.
- Revoke the token in GitHub immediately if you believe it was exposed.

See [PRIVACY.md](PRIVACY.md) for the concise privacy statement.

## Known limitations

- Coding platforms change private endpoints and editor implementations. An adapter may need an update after a site redesign.
- The problem page must remain open long enough for CodeSync to observe the verdict and read the editor.
- Some dynamically rendered statement sections or protected images may not convert perfectly to Markdown.
- GitHub's Contents API creates separate commits for the problem README, solution, and root index.
- This build is intended for personal unpacked installation and is not packaged for the Chrome Web Store.

## Project layout

```text
src/
├── background/          GitHub client, commits, queue, retries
├── content-scripts/     page bridge and platform adapters
├── options/             settings, test, export/import
├── popup/               status, toggle, manual sync, retry
└── shared/              types, defaults, storage
```

## Synced Problems

| Platform | Problem | Difficulty / Category | Date | Link |
|---|---|---|---|---|
<!-- codesync:hackerrank:py-hello-world -->
| hackerrank | Say "Hello, World!" With Python | challenges | 2026-08-31 | [Solution](hackerrank/challenges/py-hello-world/) |
