import path from "node:path";
import { describe, expect, it } from "vitest";
import { collectVisualProgress } from "../src/core/collector";
import { computeBalanceReport, unitPassesSelectors } from "../src/core/balance";
import { formatBalanceReport, hasOverload } from "../src/core/balanceText";
import type { ProjectVisualSummary, UnitTile } from "../src/core/types";

const balanceDir = path.resolve(process.cwd(), "examples/balance-workspace");

function allUnits(project: ProjectVisualSummary): UnitTile[] {
  return project.stages.flatMap((stage) => stage.units);
}

describe("workload balance", () => {
  const payload = collectVisualProgress({ targetDir: balanceDir });
  const byId = new Map(payload.projects.map((p) => [p.id, p]));

  it("reads ordered status items and inline tags from a ledger", () => {
    const units = allUnits(byId.get("alpha")!);
    const ids = units.map((u) => u.id);
    expect(ids).toEqual(
      expect.arrayContaining(["PKG-01", "VID-01", "VID-02", "VID-03", "UI-01", "SYS-01", "QA-01"])
    );
    // A numbered line without a bracket status word is not a task.
    expect(units.length).toBe(7);

    const vid02 = units.find((u) => u.id === "VID-02")!;
    expect(vid02.status).toBe("empty");
    expect(vid02.tags?.seat).toEqual(["agy", "colab"]);
    expect(vid02.tags?.lane).toEqual(["asset"]);
    expect(vid02.title).not.toContain("lane:");

    expect(units.find((u) => u.id === "PKG-01")!.status).toBe("done");
    expect(units.find((u) => u.id === "VID-01")!.status).toBe("partial");
    expect(units.find((u) => u.id === "UI-01")!.status).toBe("review");
  });

  it("splits shared cards into projects by include and exclude selectors", () => {
    expect(allUnits(byId.get("beta")!).map((u) => u.id)).toEqual(["B-001"]);
    // "!_template.md" in taskFiles keeps the card template out.
    expect(allUnits(byId.get("other")!).map((u) => u.id)).toEqual(["C-001"]);

    const card = allUnits(byId.get("beta")!)[0];
    expect(card.status).toBe("partial");
    expect(card.tags?.worker).toEqual(["antigravity"]);
    expect(card.tags?.product).toEqual(["beta"]);
    // Checkboxes inside a card are its acceptance items, not tasks of their own.
    expect(card.doneSlots).toBe(1);
    expect(card.totalSlots).toBe(2);
    expect(card.missingItems).toEqual(["体験版が起動する"]);
  });

  it("flags caps and skew per project and across the workspace", () => {
    const report = payload.balance!;
    expect(report).toBeDefined();
    expect(report.count).toBe("open");
    expect(report.totalCounted).toBe(8);

    const kinds = report.findings.map((f) => `${f.kind}:${f.projectId ?? "*"}:${f.dimension ?? ""}:${f.bucket ?? ""}`);
    expect(kinds).toContain("bucket_over_cap:alpha:seat:agy");
    expect(kinds).toContain("bucket_over_cap:alpha:lane:asset");
    expect(kinds).toContain("project_over_cap:alpha::");
    expect(kinds).toContain("bucket_over_share:__workspace__:seat:agy");
    // Aliases fold worker names into the same seat bucket.
    const seat = report.workspaceDimensions.seat;
    expect(seat.find((b) => b.name === "agy")!.count).toBe(5);
    expect(seat.find((b) => b.name === "claude")!.count).toBe(2);
    expect(hasOverload(report)).toBe(true);
  });

  it("suggests queued work that avoids overloaded seats and projects", () => {
    const report = payload.balance!;
    const ids = report.suggestions.map((s) => s.unitId);
    expect(ids).toContain("C-001");
    expect(ids).not.toContain("VID-02");
    expect(ids).not.toContain("VID-03");
  });

  it("renders the report in pure Japanese labels and in English", () => {
    const ja = formatBalanceReport(payload.balance!, "ja");
    expect(ja).toContain("## 配分の偏り");
    expect(ja).toContain("[上限超え]");
    expect(ja).toContain("### 次に着手する候補");
    const en = formatBalanceReport(payload.balance!, "en");
    expect(en).toContain("## Workload Balance");
    expect(en).toContain("[OVER CAP]");
  });

  it("matches selectors by key, value and wildcard", () => {
    const unit = { tags: { product: ["beta"], seat: ["agy"] } } as unknown as UnitTile;
    expect(unitPassesSelectors(unit, ["product:beta"], undefined)).toBe(true);
    expect(unitPassesSelectors(unit, ["product:gamma"], undefined)).toBe(false);
    expect(unitPassesSelectors(unit, ["seat:*"], undefined)).toBe(true);
    expect(unitPassesSelectors(unit, undefined, ["product"])).toBe(false);
    expect(unitPassesSelectors(unit, undefined, undefined)).toBe(true);
  });

  it("enforces caps on suggestions when counting only active work", () => {
    const mk = (id: string, status: UnitTile["status"], seat: string): UnitTile =>
      ({ id, label: id, title: id, status, tags: { seat: [seat] } }) as unknown as UnitTile;
    const project = {
      id: "p",
      name: "p",
      priority: 1,
      stages: [
        {
          id: "s",
          units: [mk("A1", "partial", "agy"), mk("Q1", "empty", "agy"), mk("Q2", "empty", "claude")],
        },
      ],
    } as unknown as ProjectVisualSummary;
    const cfg = { id: "p", name: "p", priority: 1, root: "." } as Parameters<typeof computeBalanceReport>[1][number];
    const report = computeBalanceReport([project], [cfg], {
      count: "active",
      dimensions: { seat: { tagKeys: ["seat"], maxOpen: { "*": 1 } } },
    });
    expect(report.findings).toHaveLength(0);
    expect(report.suggestions.map((s) => s.unitId)).toEqual(["Q2"]);
  });
});
