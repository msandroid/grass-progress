export type Locale = "ja" | "en";

export type GrassLevel = 0 | 1 | 2 | 3 | 4;

export type TileStatus =
  | "empty"
  | "partial"
  | "done"
  | "review"
  | "blocked";

export type CalendarMetric = "all" | "code" | "assets" | "tasks";

export interface UnitTile {
  id: string;
  title: string;
  stageId: string;
  doneSlots: number;
  totalSlots: number;
  ratio: number;
  level: GrassLevel;
  status: TileStatus;
  sourceRef?: string;
  previewUrl?: string;
  missingItems?: string[];
  /**
   * Free-form tags read from inline `[key: value | key: value]` segments and
   * from YAML frontmatter (e.g. `worker`, `area`, `tags: [a, x/y]`). Keys and
   * values are lower-cased. Used by the workload balance report.
   */
  tags?: Record<string, string[]>;
}

export interface StageSummary {
  id: string;
  label: string;
  doneUnits: number;
  totalUnits: number;
  doneSlots: number;
  totalSlots: number;
  ratio: number;
  level: GrassLevel;
  reviewCount: number;
  blockedCount: number;
  units: UnitTile[];
}

export interface ProjectVisualSummary {
  id: string;
  name: string;
  priority: number;
  doneUnits: number;
  totalUnits: number;
  doneSlots: number;
  totalSlots: number;
  overallRatio: number;
  overallLevel: GrassLevel;
  reviewCount: number;
  blockedCount: number;
  stages: StageSummary[];
}

export interface CalendarDay {
  date: string;
  all: number;
  code: number;
  assets: number;
  tasks: number;
}

export interface VisualProgressPayload {
  workspaceName: string;
  generatedAt: string;
  defaultLocale: Locale;
  availableYears: number[];
  projects: ProjectVisualSummary[];
  calendarByProject: Record<string, CalendarDay[]>;
  balance?: BalanceReport;
}

/** Which units count as load: every unit not done, or only started ones. */
export type BalanceCountMode = "open" | "active";

export interface BalanceDimensionConfig {
  /** Unit tag keys to read, first key with a value wins (e.g. ["seat", "worker"]). */
  tagKeys: string[];
  /** Rewrites raw tag values to one bucket name (e.g. {"antigravity": "agy"}). */
  aliases?: Record<string, string>;
  /** Buckets that should exist; an empty one is reported as idle while others overflow. */
  buckets?: string[];
  /** Max counted units per bucket. Key "*" is the default for unlisted buckets. */
  maxOpen?: Record<string, number>;
  /** Max share (0..1) of the counted units that one bucket may hold. */
  maxShare?: number;
  /** Share checks are skipped below this many counted units (default 3). */
  minUnitsForShare?: number;
}

export interface ProjectBalanceConfig {
  count?: BalanceCountMode;
  /** Max counted units for the whole project. */
  maxOpen?: number;
  /** Max share (0..1) of all counted units in the workspace. */
  maxShare?: number;
  /** Min share (0..1); below it the project is reported as starved. */
  minShare?: number;
  /** Per-project overrides, merged key by key over the workspace dimensions. */
  dimensions?: Record<string, Partial<BalanceDimensionConfig>>;
}

export interface WorkspaceBalanceConfig {
  count?: BalanceCountMode;
  dimensions?: Record<string, BalanceDimensionConfig>;
  /** Length of the suggested next-start queue (default 5). */
  suggestLimit?: number;
}

export type BalanceFindingKind =
  | "bucket_over_cap"
  | "bucket_over_share"
  | "bucket_idle"
  | "project_over_cap"
  | "project_over_share"
  | "project_starved";

export interface BalanceFinding {
  kind: BalanceFindingKind;
  /** "__workspace__" for findings over all projects. */
  projectId: string;
  projectName: string;
  dimension?: string;
  bucket?: string;
  count: number;
  limit: number;
  share?: number;
  unitIds: string[];
}

export interface BalanceBucket {
  name: string;
  count: number;
  share: number;
  cap?: number;
}

export interface BalanceProjectReport {
  projectId: string;
  projectName: string;
  priority: number;
  counted: number;
  share: number;
  dimensions: Record<string, BalanceBucket[]>;
}

export interface BalanceSuggestion {
  projectId: string;
  projectName: string;
  unitId: string;
  title: string;
  buckets: Record<string, string[]>;
  sourceRef?: string;
}

export interface BalanceReport {
  count: BalanceCountMode;
  totalCounted: number;
  workspaceDimensions: Record<string, BalanceBucket[]>;
  projects: BalanceProjectReport[];
  findings: BalanceFinding[];
  suggestions: BalanceSuggestion[];
}

export interface SlotUnitConfig {
  id: string;
  title: string;
  requiredFiles: string[];
  reviewFile?: string;
  blockedReason?: string;
  previewFile?: string;
}

export interface StageConfig {
  id: string;
  label: string;
  headingKeywords?: string[];
  units?: SlotUnitConfig[];
}

export interface ProjectConfig {
  id: string;
  name: string;
  root?: string;
  priority?: number;
  taskFiles?: string[];
  stages?: StageConfig[];
  /**
   * Also read ordered list items whose text starts with a status word in
   * brackets, e.g. `1. **[done] API-01 ...**` or `2. [進行中] ...`.
   */
  orderedStatusItems?: boolean;
  /** Keep only units matching any selector ("key:value", "key:*"). */
  include?: string[];
  /** Drop units matching any selector. */
  exclude?: string[];
  balance?: ProjectBalanceConfig;
}

export interface GrassProgressConfig {
  workspaceName?: string;
  defaultLocale?: Locale;
  projects?: ProjectConfig[];
  balance?: WorkspaceBalanceConfig;
}

export function ratioToGrassLevel(ratio: number): GrassLevel {
  if (ratio <= 0) return 0;
  if (ratio < 0.35) return 1;
  if (ratio < 0.7) return 2;
  if (ratio < 1) return 3;
  return 4;
}
