import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { generateAiDigestMarkdown } from "../core/aiDigest.js";
import { collectVisualProgress } from "../core/collector.js";
import type { Locale } from "../core/types.js";

export interface BuildOutputsResult {
  htmlPath: string;
  aiDigestPath: string;
  jsonPath: string;
  aiDigestLineCount: number;
}

export function buildServerlessArtifacts(options: {
  targetDir: string;
  outDir: string;
  locale?: Locale;
}): BuildOutputsResult {
  const targetDir = path.resolve(options.targetDir);
  const outDir = path.resolve(options.outDir);
  fs.mkdirSync(outDir, { recursive: true });

  const payload = collectVisualProgress({
    targetDir,
    locale: options.locale,
    embedMediaDataUri: true
  });

  const aiDigest = generateAiDigestMarkdown(payload, options.locale);
  const aiDigestPath = path.join(outDir, "PROGRESS_AI.md");
  fs.writeFileSync(aiDigestPath, aiDigest, "utf8");

  const jsonPath = path.join(outDir, "visual-progress.json");
  fs.writeFileSync(jsonPath, JSON.stringify(payload, null, 2) + "\n", "utf8");

  const { jsCode, cssCode } = loadServerlessUiBundle();
  const safeJson = JSON.stringify(payload).replace(/</g, "\\u003c");
  const jsBase64 = Buffer.from(jsCode, "utf8").toString("base64");
  const pageLang = payload.defaultLocale;
  const pageTitle =
    pageLang === "ja"
      ? `${escapeHtml(payload.workspaceName)} - 視覚的進捗コックピット`
      : `${escapeHtml(payload.workspaceName)} - Visual Progress Cockpit`;

  const html = `<!doctype html>
<html lang="${pageLang}">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${pageTitle}</title>
    <style>${cssCode}</style>
  </head>
  <body>
    <div id="root"></div>
    <script>window.__GRASS_PROGRESS_DATA__ = ${safeJson};</script>
    <script type="module" src="data:text/javascript;base64,${jsBase64}"></script>
  </body>
</html>
`;

  const htmlPath = path.join(outDir, "progress-dashboard.html");
  fs.writeFileSync(htmlPath, html, "utf8");

  const aiDigestLineCount = aiDigest.trimEnd().split("\n").length;
  return {
    htmlPath,
    aiDigestPath,
    jsonPath,
    aiDigestLineCount
  };
}

function loadServerlessUiBundle(): { jsCode: string; cssCode: string } {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const bundleDir = path.resolve(here, "../../dist/serverless-ui");
  const fallbackDir = path.resolve(here, "../serverless-ui");

  const resolvedDir = fs.existsSync(path.join(bundleDir, "app.js"))
    ? bundleDir
    : fallbackDir;

  const jsPath = path.join(resolvedDir, "app.js");
  const cssPath = path.join(resolvedDir, "style.css");

  if (!fs.existsSync(jsPath)) {
    throw new Error(
      `[ERROR] Prebuilt serverless UI bundle not found at ${jsPath}. Run "npm run build" first.`
    );
  }

  const jsCode = fs.readFileSync(jsPath, "utf8");
  const cssCode = fs.existsSync(cssPath)
    ? fs.readFileSync(cssPath, "utf8")
    : "";

  return { jsCode, cssCode };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
