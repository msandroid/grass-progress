import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildServerlessArtifacts } from "../src/cli/buildServerless";
import { runServeCommand } from "../src/cli/serveKeepalive";

describe("CLI build & HTTP server integration", () => {
  it("generates standalone progress-dashboard.html, PROGRESS_AI.md, and visual-progress.json", () => {
    const sampleDir = path.resolve(
      process.cwd(),
      "examples/sample-workspace"
    );
    const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "gp-build-out-"));
    try {
      const res = buildServerlessArtifacts({
        targetDir: sampleDir,
        outDir,
        locale: "ja"
      });

      expect(fs.existsSync(res.htmlPath)).toBe(true);
      expect(fs.existsSync(res.aiDigestPath)).toBe(true);
      expect(fs.existsSync(res.jsonPath)).toBe(true);

      const html = fs.readFileSync(res.htmlPath, "utf8");
      expect(html).toContain("window.__GRASS_PROGRESS_DATA__ =");
      expect(html).toContain("data:text/javascript;base64,");
    } finally {
      fs.rmSync(outDir, { recursive: true, force: true });
    }
  });

  it("serves live API endpoints and blocks path traversal on /api/media", async () => {
    const sampleDir = path.resolve(
      process.cwd(),
      "examples/sample-workspace"
    );
    const port = 15284;

    const handle = await runServeCommand({
      targetDir: sampleDir,
      host: "127.0.0.1",
      port,
      locale: "ja",
      keepalive: false
    });

    try {
      const healthRes = await fetch(`http://127.0.0.1:${port}/api/health`);
      expect(healthRes.status).toBe(200);

      const progressRes = await fetch(
        `http://127.0.0.1:${port}/api/visual-progress`
      );
      expect(progressRes.status).toBe(200);
      const body = (await progressRes.json()) as { workspaceName: string };
      expect(body.workspaceName).toBe("統合プロダクト開発サンプル");

      const aiRes = await fetch(`http://127.0.0.1:${port}/api/progress-ai.md`);
      expect(aiRes.status).toBe(200);
      expect(await aiRes.text()).toContain("# 進捗ダイジェスト");

      // Valid SVG media inside project root
      const validMedia = await fetch(
        `http://127.0.0.1:${port}/api/media?project=core-engine&file=assets/pipeline-diagram.svg`
      );
      expect(validMedia.status).toBe(200);

      // Path traversal outside project root must be blocked with 403
      const traversalRes = await fetch(
        `http://127.0.0.1:${port}/api/media?project=core-engine&file=../../package.json`
      );
      expect(traversalRes.status).toBe(403);
    } finally {
      await handle.close();
    }
  });
});
