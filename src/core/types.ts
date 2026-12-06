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
}

export interface GrassProgressConfig {
  workspaceName?: string;
  defaultLocale?: Locale;
  projects?: ProjectConfig[];
}

export function ratioToGrassLevel(ratio: number): GrassLevel {
  if (ratio <= 0) return 0;
  if (ratio < 0.35) return 1;
  if (ratio < 0.7) return 2;
  if (ratio < 1) return 3;
  return 4;
}
