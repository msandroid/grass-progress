import path from "node:path";
import { loadWorkspaceConfig } from "./configLoader.js";
import { collectProjectCalendar, mergeCalendars } from "./gitActivity.js";
import { resolveMarkdownFiles, scanMarkdownFiles } from "./markdownScanner.js";
import { computeBalanceReport, unitPassesSelectors } from "./balance.js";
import { evaluateSlotUnits } from "./slotScanner.js";
import {
  ratioToGrassLevel,
  type CalendarDay,
  type Locale,
  type ProjectVisualSummary,
  type StageSummary,
  type UnitTile,
  type VisualProgressPayload
} from "./types.js";

export interface CollectOptions {
  targetDir: string;
  locale?: Locale;
  embedMediaDataUri?: boolean;
  now?: Date;
}

export function collectVisualProgress(
  options: CollectOptions
): VisualProgressPayload {
  const now = options.now ?? new Date();
  const resolved = loadWorkspaceConfig(options.targetDir, options.locale);
  const defaultStageLabel = resolved.defaultLocale === "ja" ? "タスク一覧" : "Tasks";

  const projects: ProjectVisualSummary[] = [];
  const calendarByProject: Record<string, CalendarDay[]> = {};
  const projectCalendars: CalendarDay[][] = [];

  for (const projCfg of resolved.projects) {
    const projectRoot = path.resolve(resolved.workspaceDir, projCfg.root);
    const mdFiles = resolveMarkdownFiles(projectRoot, projCfg.taskFiles);
    const mdGroups = scanMarkdownFiles(
      projectRoot,
      mdFiles,
      projCfg.stages,
      defaultStageLabel,
      { orderedStatusItems: projCfg.orderedStatusItems }
    );
    if (projCfg.include?.length || projCfg.exclude?.length) {
      for (const group of mdGroups.values()) {
        group.units = group.units.filter((u) =>
          unitPassesSelectors(u, projCfg.include, projCfg.exclude)
        );
      }
      for (const [key, group] of mdGroups.entries()) {
        if (group.units.length === 0) mdGroups.delete(key);
      }
    }

    const stages: StageSummary[] = [];
    const consumedMdKeys = new Set<string>();

    if (projCfg.stages && projCfg.stages.length > 0) {
      for (const stageCfg of projCfg.stages) {
        const units: UnitTile[] = [];
        if (stageCfg.units && stageCfg.units.length > 0) {
          units.push(
            ...evaluateSlotUnits(
              projCfg.id,
              projectRoot,
              stageCfg.id,
              stageCfg.units,
              Boolean(options.embedMediaDataUri)
            )
          );
        }
        const mdGroup = mdGroups.get(stageCfg.id);
        if (mdGroup) {
          consumedMdKeys.add(stageCfg.id);
          units.push(...mdGroup.units);
        }
        if (units.length > 0 || (stageCfg.units && stageCfg.units.length === 0)) {
          stages.push(summarizeStage(stageCfg.id, stageCfg.label, units));
        }
      }
    }

    for (const [key, group] of mdGroups.entries()) {
      if (consumedMdKeys.has(key)) continue;
      stages.push(summarizeStage(group.stageKey, group.stageLabel, group.units));
    }

    projects.push(summarizeProject(projCfg.id, projCfg.name, projCfg.priority, stages));

    const cal = collectProjectCalendar(projectRoot, 371, now);
    calendarByProject[projCfg.id] = cal;
    projectCalendars.push(cal);
  }

  const allCalendar = mergeCalendars(projectCalendars);
  calendarByProject.__all__ = allCalendar;

  const yearsSet = new Set<number>();
  for (const day of allCalendar) {
    const y = Number(day.date.slice(0, 4));
    if (!Number.isNaN(y)) yearsSet.add(y);
  }
  if (yearsSet.size === 0) {
    yearsSet.add(now.getFullYear());
  }
  const availableYears = Array.from(yearsSet).sort((a, b) => b - a);

  const hasBalanceConfig =
    Boolean(resolved.balance) || resolved.projects.some((p) => Boolean(p.balance));
  const balance = hasBalanceConfig
    ? computeBalanceReport(projects, resolved.projects, resolved.balance)
    : undefined;

  return {
    workspaceName: resolved.workspaceName,
    generatedAt: now.toISOString(),
    defaultLocale: resolved.defaultLocale,
    availableYears,
    projects,
    calendarByProject,
    ...(balance ? { balance } : {})
  };
}

function summarizeStage(
  id: string,
  label: string,
  units: UnitTile[]
): StageSummary {
  let doneUnits = 0;
  let doneSlots = 0;
  let totalSlots = 0;
  let reviewCount = 0;
  let blockedCount = 0;

  for (const u of units) {
    doneSlots += u.doneSlots;
    totalSlots += u.totalSlots;
    if (u.ratio >= 1 && u.status === "done") doneUnits++;
    if (u.status === "review") reviewCount++;
    if (u.status === "blocked") blockedCount++;
  }

  const ratio = totalSlots > 0 ? doneSlots / totalSlots : 0;
  return {
    id,
    label,
    doneUnits,
    totalUnits: units.length,
    doneSlots,
    totalSlots,
    ratio,
    level: ratioToGrassLevel(ratio),
    reviewCount,
    blockedCount,
    units
  };
}

function summarizeProject(
  id: string,
  name: string,
  priority: number,
  stages: StageSummary[]
): ProjectVisualSummary {
  let doneUnits = 0;
  let totalUnits = 0;
  let doneSlots = 0;
  let totalSlots = 0;
  let reviewCount = 0;
  let blockedCount = 0;

  for (const st of stages) {
    doneUnits += st.doneUnits;
    totalUnits += st.totalUnits;
    doneSlots += st.doneSlots;
    totalSlots += st.totalSlots;
    reviewCount += st.reviewCount;
    blockedCount += st.blockedCount;
  }

  const overallRatio = totalSlots > 0 ? doneSlots / totalSlots : 0;
  return {
    id,
    name,
    priority,
    doneUnits,
    totalUnits,
    doneSlots,
    totalSlots,
    overallRatio,
    overallLevel: ratioToGrassLevel(overallRatio),
    reviewCount,
    blockedCount,
    stages
  };
}
