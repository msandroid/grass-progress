import fs from "node:fs";
import path from "node:path";
import type {
  GrassProgressConfig,
  Locale,
  ProjectConfig,
  WorkspaceBalanceConfig
} from "./types.js";

export const CONFIG_FILENAMES = [
  "grass-progress.json",
  ".grass-progress.json"
] as const;

export interface ResolvedWorkspaceConfig {
  workspaceDir: string;
  workspaceName: string;
  defaultLocale: Locale;
  projects: Array<Required<Pick<ProjectConfig, "id" | "name" | "root" | "priority">> & ProjectConfig>;
  balance?: WorkspaceBalanceConfig;
}

export function loadWorkspaceConfig(
  targetDir: string,
  localeOverride?: Locale
): ResolvedWorkspaceConfig {
  const workspaceDir = path.resolve(targetDir);
  let rawConfig: GrassProgressConfig | null = null;

  for (const name of CONFIG_FILENAMES) {
    const candidate = path.join(workspaceDir, name);
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      const content = fs.readFileSync(candidate, "utf8");
      rawConfig = JSON.parse(content) as GrassProgressConfig;
      break;
    }
  }

  const fallbackName = path.basename(workspaceDir) || "workspace";
  const defaultLocale: Locale =
    localeOverride ?? rawConfig?.defaultLocale ?? "ja";

  if (rawConfig?.projects && rawConfig.projects.length > 0) {
    const resolvedProjects = rawConfig.projects
      .map((proj, idx) => ({
        ...proj,
        id: proj.id || `project-${idx + 1}`,
        name: proj.name || proj.id || `Project ${idx + 1}`,
        root: proj.root || ".",
        priority: proj.priority ?? idx + 1
      }))
      .sort((a, b) => a.priority - b.priority);

    return {
      workspaceDir,
      workspaceName: rawConfig.workspaceName || fallbackName,
      defaultLocale,
      projects: resolvedProjects,
      balance: rawConfig.balance
    };
  }

  // Zero-config mode: detect single repository or immediate sub-projects with task ledgers
  const autoProjects = discoverZeroConfigProjects(workspaceDir, fallbackName);
  return {
    workspaceDir,
    workspaceName: rawConfig?.workspaceName || fallbackName,
    defaultLocale,
    projects: autoProjects,
    balance: rawConfig?.balance
  };
}

const DEFAULT_TASK_CANDIDATES = [
  "TASKS.md",
  "TODO.md",
  "ROADMAP.md",
  "CHECKLIST.md",
  "docs/TASKS.md",
  "docs/TODO.md",
  "docs/ROADMAP.md"
];

function hasAnyTaskLedger(dir: string): boolean {
  for (const rel of DEFAULT_TASK_CANDIDATES) {
    if (fs.existsSync(path.join(dir, rel))) {
      return true;
    }
  }
  const tasksFolder = path.join(dir, "tasks");
  if (fs.existsSync(tasksFolder) && fs.statSync(tasksFolder).isDirectory()) {
    return true;
  }
  return false;
}

function discoverZeroConfigProjects(
  workspaceDir: string,
  fallbackName: string
): Array<Required<Pick<ProjectConfig, "id" | "name" | "root" | "priority">> & ProjectConfig> {
  if (hasAnyTaskLedger(workspaceDir)) {
    return [
      {
        id: slugifyId(fallbackName),
        name: fallbackName,
        root: ".",
        priority: 1
      }
    ];
  }

  // Check immediate subdirectories (e.g. monorepo packages/* or multi-project workspace)
  const subdirs: string[] = [];
  for (const groupDir of [".", "packages", "apps", "projects"]) {
    const base = path.join(workspaceDir, groupDir);
    if (!fs.existsSync(base) || !fs.statSync(base).isDirectory()) continue;
    for (const entry of fs.readdirSync(base, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      if (entry.name.startsWith(".") || entry.name === "node_modules" || entry.name === "dist") {
        continue;
      }
      const relRoot = groupDir === "." ? entry.name : `${groupDir}/${entry.name}`;
      if (hasAnyTaskLedger(path.join(workspaceDir, relRoot))) {
        subdirs.push(relRoot);
      }
    }
  }

  if (subdirs.length > 0) {
    return subdirs.map((relRoot, idx) => {
      const baseName = path.basename(relRoot);
      return {
        id: slugifyId(baseName),
        name: baseName,
        root: relRoot,
        priority: idx + 1
      };
    });
  }

  return [
    {
      id: slugifyId(fallbackName),
      name: fallbackName,
      root: ".",
      priority: 1
    }
  ];
}

export function slugifyId(input: string): string {
  const cleaned = input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned || "project";
}
