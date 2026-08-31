import { defineManifest } from "@crxjs/vite-plugin";

export default defineManifest({
  manifest_version: 3,
  name: "CodeSync",
  description: "Automatically save accepted coding solutions to GitHub.",
  version: "1.0.0",
  permissions: ["storage", "alarms", "activeTab"],
  host_permissions: [
    "https://leetcode.com/*",
    "https://www.hackerrank.com/*",
    "https://www.hackerearth.com/*",
    "https://api.github.com/*"
  ],
  background: { service_worker: "src/background/worker.ts", type: "module" },
  action: { default_popup: "popup.html", default_title: "CodeSync" },
  options_page: "options.html",
  content_scripts: [
    {
      matches: [
        "https://leetcode.com/*",
        "https://www.hackerrank.com/*",
        "https://www.hackerearth.com/*"
      ],
      js: ["src/content-scripts/page-bridge.ts"],
      run_at: "document_start",
      world: "MAIN"
    },
    {
      matches: [
        "https://leetcode.com/*",
        "https://www.hackerrank.com/*",
        "https://www.hackerearth.com/*"
      ],
      js: ["src/content-scripts/content.ts"],
      run_at: "document_start"
    }
  ]
});
