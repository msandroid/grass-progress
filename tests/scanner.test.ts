import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { collectVisualProgress } from "../src/core/collector";

describe("collectVisualProgress", () => {
  it("evaluates declarative grass-progress.json slots, markdown checklists, and frontmatter cards", () => {
    const sampleDir = path.resolve(
      process.cwd(),
      "examples/sample-workspace"
    );
    const payload = collectVisualProgress({
      targetDir: sampleDir,
      embedMediaDataUri: true
    });

    expect(payload.workspaceName).toBe("統合プロダクト開発サンプル");
    expect(payload.projects.length).toBe(2);

    const coreProj = payload.projects[0];
    expect(coreProj.id).toBe("core-engine");
    expect(coreProj.priority).toBe(1);

    const modulesStage = coreProj.stages.find((s) => s.id === "modules");
    expect(modulesStage).toBeDefined();
    expect(modulesStage?.units.length).toBe(2);

    // MOD-01 has both src/renderer.ts and assets/pipeline-diagram.svg -> 2/2 (level 4) + embedded SVG preview
    const mod01 = modulesStage?.units.find((u) => u.id === "MOD-01");
    expect(mod01?.doneSlots).toBe(2);
    expect(mod01?.totalSlots).toBe(2);
    expect(mod01?.level).toBe(4);
    expect(mod01?.previewUrl?.startsWith("data:image/svg+xml;base64,")).toBe(
      true
    );

    // MOD-02 has src/audio.ts but missing tests/audio.spec.ts -> 1/2 (level 2)
    const mod02 = modulesStage?.units.find((u) => u.id === "MOD-02");
    expect(mod02?.doneSlots).toBe(1);
    expect(mod02?.totalSlots).toBe(2);
    expect(mod02?.level).toBe(2);

    // QA stage should detect review and blocked markers
    const qaStage = coreProj.stages.find((s) => s.id === "qa");
    expect(qaStage?.reviewCount).toBe(1);
    expect(qaStage?.blockedCount).toBe(1);

    // Web client should also pick up tasks/SEC-01.md YAML frontmatter card
    const webProj = payload.projects[1];
    const secStage = webProj.stages.find((s) => s.label === "セキュリティ監査");
    expect(secStage?.doneUnits).toBe(1);
  });

  it("works in zero-config mode on an arbitrary directory with only TODO.md", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "gp-zeroconf-"));
    try {
      fs.writeFileSync(
        path.join(tmpDir, "TODO.md"),
        [
          "# Project Roadmap",
          "## Backend",
          "- [x] Setup HTTP router",
          "- [ ] Add rate limiter",
          "## Frontend",
          "- [x] Theme variables"
        ].join("\n"),
        "utf8"
      );

      const payload = collectVisualProgress({
        targetDir: tmpDir,
        locale: "en"
      });

      expect(payload.projects.length).toBe(1);
      expect(payload.projects[0].totalUnits).toBe(3);
      expect(payload.projects[0].doneUnits).toBe(2);
      expect(payload.calendarByProject.__all__.length).toBeGreaterThanOrEqual(
        365
      );
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
