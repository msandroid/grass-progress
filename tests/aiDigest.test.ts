import path from "node:path";
import { describe, expect, it } from "vitest";
import { generateAiDigestMarkdown } from "../src/core/aiDigest";
import { collectVisualProgress } from "../src/core/collector";

describe("generateAiDigestMarkdown", () => {
  it("produces a compact (<35 lines) delta-only summary prioritizing blocked and review items", () => {
    const sampleDir = path.resolve(
      process.cwd(),
      "examples/sample-workspace"
    );
    const payload = collectVisualProgress({ targetDir: sampleDir });

    const digestJa = generateAiDigestMarkdown(payload, "ja");
    const linesJa = digestJa.trimEnd().split("\n");

    expect(linesJa.length).toBeLessThanOrEqual(35);
    expect(digestJa).toContain("# 進捗ダイジェスト");
    expect(digestJa).toContain("[停止]");
    expect(digestJa).toContain("QA-03");
    // Completed items like ENG-01 should be collapsed into counts, never listed individually
    expect(digestJa).not.toContain("ENG-01");

    const digestEn = generateAiDigestMarkdown(payload, "en");
    expect(digestEn).toContain("# Progress Digest");
    expect(digestEn).toContain("[BLOCKED]");
    expect(digestEn).not.toContain("ENG-01");
  });
});
