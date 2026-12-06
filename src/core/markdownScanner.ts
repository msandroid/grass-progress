import fs from "node:fs";
import path from "node:path";
import {
  ratioToGrassLevel,
  type StageConfig,
  type TileStatus,
  type UnitTile
} from "./types.js";
import { matchSimpleGlob, toPosixRel } from "./slotScanner.js";

export interface ScannedTaskGroup {
  stageKey: string;
  stageLabel: string;
  units: UnitTile[];
}

const DEFAULT_DISCOVERY_PATHS = [
  "TASKS.md",
  "TODO.md",
  "ROADMAP.md",
  "CHECKLIST.md",
  "docs/TASKS.md",
  "docs/TODO.md",
  "docs/ROADMAP.md",
  "docs/CHECKLIST.md"
];

const IGNORED_DIRS = new Set([
  ".git",
  "node_modules",
  "dist",
  "build",
  "coverage",
  ".next",
  ".progress",
  "target"
]);

const IGNORED_FILES = new Set(["PROGRESS_AI.md"]);

export function resolveMarkdownFiles(
  projectRoot: string,
  configuredPatterns?: string[]
): string[] {
  const results = new Set<string>();

  if (configuredPatterns && configuredPatterns.length > 0) {
    const allMd = collectMarkdownCandidates(projectRoot, 4);
    for (const pattern of configuredPatterns) {
      const normalizedPattern = pattern.replace(/\\/g, "/");
      const direct = path.join(projectRoot, normalizedPattern);
      if (fs.existsSync(direct) && fs.statSync(direct).isFile()) {
        results.add(path.resolve(direct));
        continue;
      }
      for (const fileAbs of allMd) {
        const rel = toPosixRel(projectRoot, fileAbs);
        if (matchSimpleGlob(rel, normalizedPattern)) {
          results.add(fileAbs);
        }
      }
    }
    return Array.from(results).sort();
  }

  for (const rel of DEFAULT_DISCOVERY_PATHS) {
    const full = path.join(projectRoot, rel);
    if (fs.existsSync(full) && fs.statSync(full).isFile()) {
      results.add(path.resolve(full));
    }
  }

  for (const folder of ["tasks", "docs/tasks"]) {
    const dir = path.join(projectRoot, folder);
    if (fs.existsSync(dir) && fs.statSync(dir).isDirectory()) {
      for (const fileAbs of collectMarkdownCandidates(dir, 2)) {
        results.add(fileAbs);
      }
    }
  }

  if (results.size === 0) {
    // Fallback: scan README.md or top-level docs/*.md if they have checkboxes
    for (const fileAbs of collectMarkdownCandidates(projectRoot, 2)) {
      const content = fs.readFileSync(fileAbs, "utf8");
      if (/^\s*[-*]\s*\[[ xX/~!?]\]/m.test(content)) {
        results.add(fileAbs);
      }
    }
  }

  return Array.from(results).sort();
}

function collectMarkdownCandidates(dir: string, maxDepth: number): string[] {
  const found: string[] = [];
  function walk(current: string, depth: number): void {
    if (depth > maxDepth || !fs.existsSync(current)) return;
    const entries = fs.readdirSync(current, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isDirectory()) {
        if (!IGNORED_DIRS.has(entry.name) && !entry.name.startsWith(".")) {
          walk(path.join(current, entry.name), depth + 1);
        }
      } else if (
        entry.isFile() &&
        entry.name.toLowerCase().endsWith(".md") &&
        !IGNORED_FILES.has(entry.name)
      ) {
        found.push(path.resolve(path.join(current, entry.name)));
      }
    }
  }
  walk(dir, 0);
  return found;
}

interface ParsedCheckboxLine {
  indent: number;
  marker: string;
  text: string;
  lineNumber: number;
}

const CHECKBOX_RE = /^(\s*)[-*+]\s+\[([ xX/~!?-])\]\s+(.+)$/;
const HEADING_RE = /^(#{1,4})\s+(.+)$/;

export function scanMarkdownFiles(
  projectRoot: string,
  markdownFiles: string[],
  configuredStages?: StageConfig[],
  defaultLabelFallback = "Tasks"
): Map<string, ScannedTaskGroup> {
  const groups = new Map<string, ScannedTaskGroup>();

  for (const fileAbs of markdownFiles) {
    const relPath = toPosixRel(projectRoot, fileAbs);
    const raw = fs.readFileSync(fileAbs, "utf8");
    const { frontmatter, bodyStartLine, bodyLines } = splitFrontmatter(raw);

    let currentHeading =
      frontmatter.stage ||
      frontmatter.category ||
      inferHeadingFromFilename(relPath, defaultLabelFallback);

    // Collect top-level and nested checkboxes per heading section
    let currentSectionItems: ParsedCheckboxLine[] = [];

    const flushSection = (headingLabel: string) => {
      if (currentSectionItems.length === 0) return;
      const stageMatch = matchStageForHeading(headingLabel, configuredStages);
      const stageKey = stageMatch.id;
      const stageLabel = stageMatch.label;

      let group = groups.get(stageKey);
      if (!group) {
        group = { stageKey, stageLabel, units: [] };
        groups.set(stageKey, group);
      }

      const sectionUnits = buildUnitsFromCheckboxes(
        currentSectionItems,
        stageKey,
        relPath,
        group.units.length
      );
      group.units.push(...sectionUnits);
      currentSectionItems = [];
    };

    let inCodeBlock = false;
    for (let i = 0; i < bodyLines.length; i++) {
      const line = bodyLines[i];
      const trimmed = line.trim();
      if (trimmed.startsWith("```")) {
        inCodeBlock = !inCodeBlock;
        continue;
      }
      if (inCodeBlock) continue;

      const headingMatch = HEADING_RE.exec(line);
      if (headingMatch) {
        const level = headingMatch[1].length;
        const headingText = cleanMarkdownInline(headingMatch[2]);
        if (level <= 3 && headingText) {
          flushSection(currentHeading);
          currentHeading = headingText;
        }
        continue;
      }

      const cbMatch = CHECKBOX_RE.exec(line);
      if (cbMatch) {
        const indent = cbMatch[1].replace(/\t/g, "  ").length;
        const marker = cbMatch[2];
        const text = cleanMarkdownInline(cbMatch[3]);
        const lineNumber = bodyStartLine + i + 1;
        currentSectionItems.push({ indent, marker, text, lineNumber });
      }
    }
    flushSection(currentHeading);

    // Frontmatter standalone task card (when a file in tasks/*.md has status: ... and zero checkboxes)
    if (frontmatter.status && !CHECKBOX_RE.test(bodyLines.join("\n"))) {
      const stageMatch = matchStageForHeading(currentHeading, configuredStages);
      let group = groups.get(stageMatch.id);
      if (!group) {
        group = { stageKey: stageMatch.id, stageLabel: stageMatch.label, units: [] };
        groups.set(stageMatch.id, group);
      }
      const cardUnit = buildUnitFromFrontmatterCard(
        frontmatter,
        stageMatch.id,
        relPath,
        group.units.length
      );
      group.units.push(cardUnit);
    }
  }

  return groups;
}

function buildUnitsFromCheckboxes(
  items: ParsedCheckboxLine[],
  stageId: string,
  relPath: string,
  startIdx: number
): UnitTile[] {
  const units: UnitTile[] = [];
  const baseIndent = Math.min(...items.map((it) => it.indent));

  let idx = 0;
  while (idx < items.length) {
    const parent = items[idx];
    const children: ParsedCheckboxLine[] = [];
    let next = idx + 1;
    while (next < items.length && items[next].indent > baseIndent && parent.indent === baseIndent) {
      children.push(items[next]);
      next++;
    }

    const unitNumber = startIdx + units.length + 1;
    const explicitId = extractTaskCode(parent.text) || `${stageId}-${unitNumber}`;

    if (children.length > 0) {
      let doneCount = 0;
      let hasReview = false;
      let hasBlocked = false;
      const missing: string[] = [];

      for (const child of children) {
        const st = classifyCheckbox(child.marker, child.text);
        if (st === "done") {
          doneCount++;
        } else {
          missing.push(child.text);
          if (st === "review") hasReview = true;
          if (st === "blocked") hasBlocked = true;
        }
      }

      const parentState = classifyCheckbox(parent.marker, parent.text);
      if (parentState === "done") {
        doneCount = children.length;
        missing.length = 0;
      } else if (parentState === "blocked") {
        hasBlocked = true;
      } else if (parentState === "review") {
        hasReview = true;
      }

      const ratio = children.length > 0 ? doneCount / children.length : 0;
      const status: TileStatus = hasBlocked
        ? "blocked"
        : hasReview
          ? "review"
          : ratio >= 1
            ? "done"
            : ratio > 0
              ? "partial"
              : "empty";

      units.push({
        id: explicitId,
        title: parent.text,
        stageId,
        doneSlots: doneCount,
        totalSlots: children.length,
        ratio,
        level: ratioToGrassLevel(ratio),
        status,
        sourceRef: `${relPath}#L${parent.lineNumber}`,
        missingItems: missing.slice(0, 5)
      });
    } else {
      const state = classifyCheckbox(parent.marker, parent.text);
      const ratio =
        state === "done"
          ? 1
          : state === "partial" || state === "review"
            ? 0.5
            : 0;
      units.push({
        id: explicitId,
        title: parent.text,
        stageId,
        doneSlots: state === "done" ? 1 : 0,
        totalSlots: 1,
        ratio,
        level: ratioToGrassLevel(ratio),
        status: state,
        sourceRef: `${relPath}#L${parent.lineNumber}`,
        missingItems: state === "done" ? [] : [parent.text]
      });
    }

    idx = next;
  }

  return units;
}

function buildUnitFromFrontmatterCard(
  fm: Record<string, string>,
  stageId: string,
  relPath: string,
  existingCount: number
): UnitTile {
  const rawStatus = (fm.status || "todo").toLowerCase();
  let status: TileStatus = "empty";
  let ratio = 0;

  if (rawStatus === "done" || rawStatus === "completed" || rawStatus === "closed") {
    status = "done";
    ratio = 1;
  } else if (rawStatus === "review" || rawStatus === "qa" || rawStatus === "pending_review") {
    status = "review";
    ratio = 0.75;
  } else if (rawStatus === "blocked" || rawStatus === "failed") {
    status = "blocked";
    ratio = 0.25;
  } else if (rawStatus === "in_progress" || rawStatus === "active" || rawStatus === "doing") {
    status = "partial";
    ratio = 0.5;
  }

  const baseName = path.basename(relPath, ".md");
  const title = fm.title || baseName;
  const id = fm.id || extractTaskCode(baseName) || `${stageId}-${existingCount + 1}`;

  return {
    id,
    title,
    stageId,
    doneSlots: status === "done" ? 1 : 0,
    totalSlots: 1,
    ratio,
    level: ratioToGrassLevel(ratio),
    status,
    sourceRef: `${relPath}#L1`,
    missingItems: status === "done" ? [] : [title]
  };
}

function classifyCheckbox(marker: string, text: string): TileStatus {
  const m = marker.toLowerCase();
  const upperText = text.toUpperCase();
  if (m === "x") return "done";
  if (m === "!" || upperText.includes("[BLOCKED]") || text.includes("ブロック")) {
    return "blocked";
  }
  if (
    m === "?" ||
    upperText.includes("[REVIEW]") ||
    text.includes("レビュー待ち") ||
    text.includes("確認待ち")
  ) {
    return "review";
  }
  if (m === "/" || m === "~" || m === "-") return "partial";
  return "empty";
}

function matchStageForHeading(
  heading: string,
  configuredStages?: StageConfig[]
): { id: string; label: string } {
  if (configuredStages && configuredStages.length > 0) {
    const lower = heading.toLowerCase();
    for (const st of configuredStages) {
      if (st.label.toLowerCase() === lower || st.id.toLowerCase() === lower) {
        return { id: st.id, label: st.label };
      }
      if (
        st.headingKeywords?.some((kw) => lower.includes(kw.toLowerCase()))
      ) {
        return { id: st.id, label: st.label };
      }
    }
  }
  const cleanId =
    heading
      .toLowerCase()
      .replace(/[^a-z0-9\u3040-\u30ff\u4e00-\u9faf]+/g, "-")
      .replace(/^-+|-+$/g, "") || "general";
  return { id: cleanId, label: heading };
}

function splitFrontmatter(raw: string): {
  frontmatter: Record<string, string>;
  bodyStartLine: number;
  bodyLines: string[];
} {
  const lines = raw.replace(/\r\n/g, "\n").split("\n");
  if (lines[0]?.trim() !== "---") {
    return { frontmatter: {}, bodyStartLine: 0, bodyLines: lines };
  }
  const fm: Record<string, string> = {};
  for (let i = 1; i < Math.min(lines.length, 40); i++) {
    if (lines[i].trim() === "---") {
      return {
        frontmatter: fm,
        bodyStartLine: i + 1,
        bodyLines: lines.slice(i + 1)
      };
    }
    const colonIdx = lines[i].indexOf(":");
    if (colonIdx > 0) {
      const key = lines[i].slice(0, colonIdx).trim();
      const val = lines[i]
        .slice(colonIdx + 1)
        .trim()
        .replace(/^["']|["']$/g, "");
      if (key) fm[key] = val;
    }
  }
  return { frontmatter: {}, bodyStartLine: 0, bodyLines: lines };
}

function inferHeadingFromFilename(relPath: string, fallback: string): string {
  const base = path.basename(relPath, ".md");
  if (["TASKS", "TODO", "ROADMAP", "CHECKLIST", "README"].includes(base.toUpperCase())) {
    return fallback;
  }
  return base;
}

function cleanMarkdownInline(input: string): string {
  return input
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .trim();
}

function extractTaskCode(text: string): string | null {
  const m = /^([A-Z]{2,8}-\d{1,5})\b/.exec(text.trim());
  return m ? m[1] : null;
}
