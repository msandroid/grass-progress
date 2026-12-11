import type {
  BalanceBucket,
  BalanceCountMode,
  BalanceDimensionConfig,
  BalanceFinding,
  BalanceProjectReport,
  BalanceReport,
  BalanceSuggestion,
  ProjectConfig,
  ProjectVisualSummary,
  UnitTile,
  WorkspaceBalanceConfig
} from "./types.js";

/** Bucket name for units that carry no tag for a dimension. */
export const UNASSIGNED_BUCKET = "__unassigned__";
export const WORKSPACE_ID = "__workspace__";

const DEFAULT_MIN_UNITS_FOR_SHARE = 3;
const DEFAULT_SUGGEST_LIMIT = 5;
const MAX_UNIT_IDS_PER_FINDING = 8;

/**
 * Selector forms: "key:value" (exact, case-insensitive), "key:*" (key present),
 * "key" (same as "key:*").
 */
export function unitPassesSelectors(
  unit: UnitTile,
  include?: string[],
  exclude?: string[]
): boolean {
  if (include && include.length > 0 && !include.some((s) => unitMatches(unit, s))) {
    return false;
  }
  if (exclude && exclude.some((s) => unitMatches(unit, s))) {
    return false;
  }
  return true;
}

function unitMatches(unit: UnitTile, selector: string): boolean {
  const colon = selector.indexOf(":");
  const key = (colon >= 0 ? selector.slice(0, colon) : selector).trim().toLowerCase();
  const value = colon >= 0 ? selector.slice(colon + 1).trim().toLowerCase() : "*";
  const values = unit.tags?.[key];
  if (!values || values.length === 0) return false;
  return value === "*" || values.includes(value);
}

function isCounted(unit: UnitTile, mode: BalanceCountMode): boolean {
  if (unit.status === "done") return false;
  if (mode === "open") return true;
  return unit.status === "partial" || unit.status === "review" || unit.status === "blocked";
}

function isActive(unit: UnitTile): boolean {
  return isCounted(unit, "active");
}

type ProjectCfg = ProjectConfig & { id: string; name: string; priority: number };

function resolveDimensions(
  ws: WorkspaceBalanceConfig | undefined,
  proj: ProjectCfg | undefined
): Record<string, BalanceDimensionConfig> {
  const out: Record<string, BalanceDimensionConfig> = {};
  const keys = new Set([
    ...Object.keys(ws?.dimensions ?? {}),
    ...Object.keys(proj?.balance?.dimensions ?? {})
  ]);
  for (const key of keys) {
    const merged = {
      ...(ws?.dimensions?.[key] ?? {}),
      ...(proj?.balance?.dimensions?.[key] ?? {})
    } as Partial<BalanceDimensionConfig>;
    if (!merged.tagKeys || merged.tagKeys.length === 0) continue;
    out[key] = { ...merged, tagKeys: merged.tagKeys };
  }
  return out;
}

export function bucketsOf(unit: UnitTile, dim: BalanceDimensionConfig): string[] {
  for (const rawKey of dim.tagKeys) {
    const values = unit.tags?.[rawKey.toLowerCase()];
    if (values && values.length > 0) {
      const mapped = values.map((v) => normalizeBucket(dim, v));
      return Array.from(new Set(mapped));
    }
  }
  return [UNASSIGNED_BUCKET];
}

function normalizeBucket(dim: BalanceDimensionConfig, raw: string): string {
  const v = raw.toLowerCase();
  const aliases = dim.aliases ?? {};
  for (const [from, to] of Object.entries(aliases)) {
    if (from.toLowerCase() === v) return to.toLowerCase();
  }
  return v;
}

function capOf(dim: BalanceDimensionConfig, bucket: string): number | undefined {
  if (!dim.maxOpen) return undefined;
  for (const [name, cap] of Object.entries(dim.maxOpen)) {
    if (name !== "*" && name.toLowerCase() === bucket) return cap;
  }
  return dim.maxOpen["*"];
}

interface CountedUnit {
  unit: UnitTile;
  projectId: string;
  projectName: string;
  priority: number;
  order: number;
  buckets: Record<string, string[]>;
}

function tally(
  units: CountedUnit[],
  dimKey: string,
  dim: BalanceDimensionConfig
): { buckets: BalanceBucket[]; members: Map<string, string[]> } {
  const counts = new Map<string, number>();
  const members = new Map<string, string[]>();
  for (const bucket of dim.buckets ?? []) {
    counts.set(bucket.toLowerCase(), 0);
    members.set(bucket.toLowerCase(), []);
  }
  for (const cu of units) {
    for (const b of cu.buckets[dimKey] ?? [UNASSIGNED_BUCKET]) {
      counts.set(b, (counts.get(b) ?? 0) + 1);
      const list = members.get(b) ?? [];
      list.push(cu.unit.id);
      members.set(b, list);
    }
  }
  const total = units.length;
  const buckets = Array.from(counts.entries())
    .map(([name, count]) => ({
      name,
      count,
      share: total > 0 ? count / total : 0,
      ...(capOf(dim, name) !== undefined ? { cap: capOf(dim, name) } : {})
    }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  return { buckets, members };
}

function dimensionFindings(
  projectId: string,
  projectName: string,
  dimKey: string,
  dim: BalanceDimensionConfig,
  buckets: BalanceBucket[],
  members: Map<string, string[]>,
  total: number
): BalanceFinding[] {
  const findings: BalanceFinding[] = [];
  const minUnits = dim.minUnitsForShare ?? DEFAULT_MIN_UNITS_FOR_SHARE;
  let overflow = false;
  for (const b of buckets) {
    if (b.name === UNASSIGNED_BUCKET) continue;
    const ids = (members.get(b.name) ?? []).slice(0, MAX_UNIT_IDS_PER_FINDING);
    if (b.cap !== undefined && b.count > b.cap) {
      overflow = true;
      findings.push({
        kind: "bucket_over_cap",
        projectId,
        projectName,
        dimension: dimKey,
        bucket: b.name,
        count: b.count,
        limit: b.cap,
        unitIds: ids
      });
    }
    if (dim.maxShare !== undefined && total >= minUnits && b.share > dim.maxShare) {
      overflow = true;
      findings.push({
        kind: "bucket_over_share",
        projectId,
        projectName,
        dimension: dimKey,
        bucket: b.name,
        count: b.count,
        limit: dim.maxShare,
        share: b.share,
        unitIds: ids
      });
    }
  }
  if (overflow) {
    for (const expected of dim.buckets ?? []) {
      const name = expected.toLowerCase();
      const b = buckets.find((x) => x.name === name);
      if (!b || b.count === 0) {
        findings.push({
          kind: "bucket_idle",
          projectId,
          projectName,
          dimension: dimKey,
          bucket: name,
          count: 0,
          limit: 0,
          unitIds: []
        });
      }
    }
  }
  return findings;
}

export function computeBalanceReport(
  projects: ProjectVisualSummary[],
  projectConfigs: ProjectCfg[],
  ws: WorkspaceBalanceConfig | undefined
): BalanceReport {
  const wsMode: BalanceCountMode = ws?.count ?? "open";
  const cfgById = new Map(projectConfigs.map((p) => [p.id, p]));
  const wsDims = resolveDimensions(ws, undefined);

  const findings: BalanceFinding[] = [];
  const projectReports: BalanceProjectReport[] = [];
  const allCounted: CountedUnit[] = [];
  const allQueued: CountedUnit[] = [];
  const allActive: CountedUnit[] = [];
  const dimsByProject = new Map<string, Record<string, BalanceDimensionConfig>>();
  let order = 0;

  for (const proj of projects) {
    const cfg = cfgById.get(proj.id);
    const mode = cfg?.balance?.count ?? wsMode;
    const dims = resolveDimensions(ws, cfg);
    dimsByProject.set(proj.id, dims);
    const counted: CountedUnit[] = [];
    for (const stage of proj.stages) {
      for (const unit of stage.units) {
        if (unit.status === "done") continue;
        const buckets: Record<string, string[]> = {};
        for (const [key, dim] of Object.entries(dims)) {
          buckets[key] = bucketsOf(unit, dim);
        }
        const cu: CountedUnit = {
          unit,
          projectId: proj.id,
          projectName: proj.name,
          priority: proj.priority,
          order: order++,
          buckets
        };
        if (isCounted(unit, mode)) counted.push(cu);
        if (isActive(unit)) allActive.push(cu);
        if (unit.status === "empty") allQueued.push(cu);
      }
    }
    allCounted.push(...counted);

    const dimReports: Record<string, BalanceBucket[]> = {};
    for (const [key, dim] of Object.entries(dims)) {
      const { buckets, members } = tally(counted, key, dim);
      dimReports[key] = buckets;
      findings.push(
        ...dimensionFindings(proj.id, proj.name, key, dim, buckets, members, counted.length)
      );
    }
    projectReports.push({
      projectId: proj.id,
      projectName: proj.name,
      priority: proj.priority,
      counted: counted.length,
      share: 0,
      dimensions: dimReports
    });

    const maxOpen = cfg?.balance?.maxOpen;
    if (maxOpen !== undefined && counted.length > maxOpen) {
      findings.push({
        kind: "project_over_cap",
        projectId: proj.id,
        projectName: proj.name,
        count: counted.length,
        limit: maxOpen,
        unitIds: counted.slice(0, MAX_UNIT_IDS_PER_FINDING).map((c) => c.unit.id)
      });
    }
  }

  const total = allCounted.length;
  for (const pr of projectReports) {
    pr.share = total > 0 ? pr.counted / total : 0;
    const cfg = cfgById.get(pr.projectId);
    const maxShare = cfg?.balance?.maxShare;
    const minShare = cfg?.balance?.minShare;
    if (maxShare !== undefined && total >= DEFAULT_MIN_UNITS_FOR_SHARE && pr.share > maxShare) {
      findings.push({
        kind: "project_over_share",
        projectId: pr.projectId,
        projectName: pr.projectName,
        count: pr.counted,
        limit: maxShare,
        share: pr.share,
        unitIds: []
      });
    }
    const hasQueued = allQueued.some((q) => q.projectId === pr.projectId);
    if (minShare !== undefined && total >= DEFAULT_MIN_UNITS_FOR_SHARE && pr.share < minShare && hasQueued) {
      findings.push({
        kind: "project_starved",
        projectId: pr.projectId,
        projectName: pr.projectName,
        count: pr.counted,
        limit: minShare,
        share: pr.share,
        unitIds: []
      });
    }
  }

  // Workspace-wide view: the same seat or lane summed over every project
  const workspaceDimensions: Record<string, BalanceBucket[]> = {};
  for (const [key, dim] of Object.entries(wsDims)) {
    const { buckets, members } = tally(allCounted, key, dim);
    workspaceDimensions[key] = buckets;
    findings.push(
      ...dimensionFindings(WORKSPACE_ID, "", key, dim, buckets, members, total)
    );
  }

  const suggestions = suggestNext(
    allQueued,
    allActive,
    findings,
    wsDims,
    dimsByProject,
    projectConfigs,
    wsMode,
    ws?.suggestLimit ?? DEFAULT_SUGGEST_LIMIT
  );

  return {
    count: wsMode,
    totalCounted: total,
    workspaceDimensions,
    projects: projectReports,
    findings,
    suggestions
  };
}

/**
 * Greedy queue of not-yet-started units. Skips anything that lands in an
 * overflowing bucket or project, then prefers the least-loaded bucket; project
 * priority only breaks ties between equally loaded buckets.
 */
function suggestNext(
  queued: CountedUnit[],
  active: CountedUnit[],
  findings: BalanceFinding[],
  wsDims: Record<string, BalanceDimensionConfig>,
  dimsByProject: Map<string, Record<string, BalanceDimensionConfig>>,
  projectConfigs: ProjectCfg[],
  mode: BalanceCountMode,
  limit: number
): BalanceSuggestion[] {
  const blockedBuckets = new Set<string>();
  const blockedProjects = new Set<string>();
  for (const f of findings) {
    if (f.kind === "bucket_over_cap" || f.kind === "bucket_over_share") {
      blockedBuckets.add(`${f.projectId}|${f.dimension}|${f.bucket}`);
    } else if (f.kind === "project_over_cap" || f.kind === "project_over_share") {
      blockedProjects.add(f.projectId);
    }
  }

  const load = new Map<string, number>();
  const key = (dim: string, bucket: string) => `${dim}|${bucket}`;
  for (const cu of active) {
    for (const [dim, buckets] of Object.entries(cu.buckets)) {
      for (const b of buckets) load.set(key(dim, b), (load.get(key(dim, b)) ?? 0) + 1);
    }
  }
  const projectLoad = new Map<string, number>();
  for (const cu of active) {
    projectLoad.set(cu.projectId, (projectLoad.get(cu.projectId) ?? 0) + 1);
  }
  const cfgById = new Map(projectConfigs.map((p) => [p.id, p]));

  const remaining = queued.filter((cu) => {
    if (blockedProjects.has(cu.projectId)) return false;
    for (const [dim, buckets] of Object.entries(cu.buckets)) {
      for (const b of buckets) {
        if (blockedBuckets.has(`${cu.projectId}|${dim}|${b}`)) return false;
        if (wsDims[dim] && blockedBuckets.has(`${WORKSPACE_ID}|${dim}|${b}`)) return false;
      }
    }
    return true;
  });

  const picked: BalanceSuggestion[] = [];
  while (picked.length < limit && remaining.length > 0) {
    let bestIdx = -1;
    let bestScore: [number, number, number] | null = null;
    for (let i = 0; i < remaining.length; i++) {
      const cu = remaining[i];
      const dims = dimsByProject.get(cu.projectId) ?? {};
      let worst = 0;
      let overCap = false;
      for (const [dim, buckets] of Object.entries(cu.buckets)) {
        for (const b of buckets) {
          if (b === UNASSIGNED_BUCKET) continue;
          const after = (load.get(key(dim, b)) ?? 0) + 1;
          worst = Math.max(worst, after);
          // In "active" mode a cap counts started work, so starting this unit must still fit
          const cap = dims[dim] ? capOf(dims[dim], b) : undefined;
          if (mode === "active" && cap !== undefined && after > cap) overCap = true;
        }
      }
      const projCap = cfgById.get(cu.projectId)?.balance?.maxOpen;
      if (mode === "active" && projCap !== undefined && (projectLoad.get(cu.projectId) ?? 0) + 1 > projCap) {
        overCap = true;
      }
      if (overCap) continue;
      const score: [number, number, number] = [worst, cu.priority, cu.order];
      if (
        !bestScore ||
        score[0] < bestScore[0] ||
        (score[0] === bestScore[0] &&
          (score[1] < bestScore[1] || (score[1] === bestScore[1] && score[2] < bestScore[2])))
      ) {
        bestScore = score;
        bestIdx = i;
      }
    }
    if (bestIdx < 0) break;
    const [cu] = remaining.splice(bestIdx, 1);
    for (const [dim, buckets] of Object.entries(cu.buckets)) {
      for (const b of buckets) load.set(key(dim, b), (load.get(key(dim, b)) ?? 0) + 1);
    }
    projectLoad.set(cu.projectId, (projectLoad.get(cu.projectId) ?? 0) + 1);
    picked.push({
      projectId: cu.projectId,
      projectName: cu.projectName,
      unitId: cu.unit.id,
      title: cu.unit.title,
      buckets: cu.buckets,
      ...(cu.unit.sourceRef ? { sourceRef: cu.unit.sourceRef } : {})
    });
  }
  return picked;
}
