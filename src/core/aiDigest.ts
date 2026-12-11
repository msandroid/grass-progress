import { balanceDigestLines } from "./balanceText.js";
import type {
  CalendarDay,
  Locale,
  ProjectVisualSummary,
  UnitTile,
  VisualProgressPayload
} from "./types.js";

export function generateAiDigestMarkdown(
  payload: VisualProgressPayload,
  locale?: Locale
): string {
  const lang = locale ?? payload.defaultLocale;
  const lines: string[] = [];

  if (lang === "ja") {
    lines.push(`# 進捗ダイジェスト (${payload.workspaceName})`);
    lines.push(`更新: ${payload.generatedAt.slice(0, 19).replace("T", " ")} UTC`);
    lines.push("");
    lines.push("## プロジェクト達成率");
    for (const proj of payload.projects) {
      const pct = Math.round(proj.overallRatio * 100);
      const stageCompact = proj.stages
        .map((s) => `${s.label}:${s.doneUnits}/${s.totalUnits}`)
        .join(" | ");
      lines.push(
        `- P${proj.priority} ${proj.name}: ${pct}% (${proj.doneUnits}/${proj.totalUnits}) [確認待ち:${proj.reviewCount} 停止:${proj.blockedCount}] ${stageCompact}`
      );
    }
    lines.push("");
    lines.push("## 優先対応ボトルネック（未完了差分のみ）");
    const bottlenecks = collectTopBottlenecks(payload.projects, 8);
    if (bottlenecks.length === 0) {
      lines.push("- 未完了タスクはありません（全項目完了）");
    } else {
      for (const item of bottlenecks) {
        const tag =
          item.unit.status === "blocked"
            ? "[停止]"
            : item.unit.status === "review"
              ? "[確認待ち]"
              : "[未完了]";
        const ref = item.unit.sourceRef ? ` (${item.unit.sourceRef})` : "";
        lines.push(
          `- ${tag} ${item.projectName} / ${item.stageLabel} / ${item.unit.id}: ${item.unit.title} [${item.unit.doneSlots}/${item.unit.totalSlots}]${ref}`
        );
      }
    }
    lines.push("");
    lines.push("## 直近7日モメンタム");
    const mom = summarizeRecentMomentum(payload.calendarByProject.__all__ ?? [], 7);
    lines.push(
      `- 合計:${mom.all} | コード:${mom.code} | アセット:${mom.assets} | タスク更新:${mom.tasks}`
    );
  } else {
    lines.push(`# Progress Digest (${payload.workspaceName})`);
    lines.push(`Updated: ${payload.generatedAt.slice(0, 19).replace("T", " ")} UTC`);
    lines.push("");
    lines.push("## Project Completion");
    for (const proj of payload.projects) {
      const pct = Math.round(proj.overallRatio * 100);
      const stageCompact = proj.stages
        .map((s) => `${s.label}:${s.doneUnits}/${s.totalUnits}`)
        .join(" | ");
      lines.push(
        `- P${proj.priority} ${proj.name}: ${pct}% (${proj.doneUnits}/${proj.totalUnits}) [review:${proj.reviewCount} blocked:${proj.blockedCount}] ${stageCompact}`
      );
    }
    lines.push("");
    lines.push("## Priority Bottlenecks (Incomplete Delta Only)");
    const bottlenecks = collectTopBottlenecks(payload.projects, 8);
    if (bottlenecks.length === 0) {
      lines.push("- All tracked units are complete.");
    } else {
      for (const item of bottlenecks) {
        const tag =
          item.unit.status === "blocked"
            ? "[BLOCKED]"
            : item.unit.status === "review"
              ? "[REVIEW]"
              : "[OPEN]";
        const ref = item.unit.sourceRef ? ` (${item.unit.sourceRef})` : "";
        lines.push(
          `- ${tag} ${item.projectName} / ${item.stageLabel} / ${item.unit.id}: ${item.unit.title} [${item.unit.doneSlots}/${item.unit.totalSlots}]${ref}`
        );
      }
    }
    lines.push("");
    lines.push("## Last 7 Days Momentum");
    const mom = summarizeRecentMomentum(payload.calendarByProject.__all__ ?? [], 7);
    lines.push(
      `- total:${mom.all} | code:${mom.code} | assets:${mom.assets} | tasks:${mom.tasks}`
    );
  }

  if (payload.balance) {
    lines.push("");
    lines.push(...balanceDigestLines(payload.balance, lang));
  }

  return lines.join("\n") + "\n";
}

interface BottleneckEntry {
  projectPriority: number;
  projectName: string;
  stageLabel: string;
  unit: UnitTile;
  urgencyScore: number;
}

function collectTopBottlenecks(
  projects: ProjectVisualSummary[],
  limit: number
): BottleneckEntry[] {
  const list: BottleneckEntry[] = [];
  for (const proj of projects) {
    for (const stage of proj.stages) {
      for (const unit of stage.units) {
        if (unit.status === "done" && unit.ratio >= 1) continue;
        const statusBoost =
          unit.status === "blocked"
            ? 300
            : unit.status === "review"
              ? 200
              : 100;
        const urgencyScore =
          statusBoost - proj.priority * 10 + (1 - unit.ratio) * 5;
        list.push({
          projectPriority: proj.priority,
          projectName: proj.name,
          stageLabel: stage.label,
          unit,
          urgencyScore
        });
      }
    }
  }

  list.sort((a, b) => b.urgencyScore - a.urgencyScore);
  return list.slice(0, limit);
}

function summarizeRecentMomentum(
  days: CalendarDay[],
  windowDays: number
): { all: number; code: number; assets: number; tasks: number } {
  const slice = days.slice(-windowDays);
  let all = 0;
  let code = 0;
  let assets = 0;
  let tasks = 0;
  for (const d of slice) {
    all += d.all;
    code += d.code;
    assets += d.assets;
    tasks += d.tasks;
  }
  return { all, code, assets, tasks };
}
