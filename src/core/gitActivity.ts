import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import type { CalendarDay } from "./types.js";
import { listProjectFilesRel } from "./slotScanner.js";

const CODE_EXTS = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".rs",
  ".py",
  ".go",
  ".c",
  ".cpp",
  ".h",
  ".hpp",
  ".cs",
  ".java",
  ".kt",
  ".swift",
  ".css",
  ".scss",
  ".html",
  ".vue",
  ".svelte",
  ".sql",
  ".sh",
  ".ps1"
]);

const ASSET_EXTS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".gif",
  ".svg",
  ".ico",
  ".mp4",
  ".webm",
  ".mov",
  ".wav",
  ".mp3",
  ".ogg",
  ".flac",
  ".glb",
  ".gltf",
  ".fbx",
  ".obj",
  ".ttf",
  ".otf",
  ".woff2"
]);

const TASK_DOC_EXTS = new Set([".md", ".mdx", ".json", ".yaml", ".yml", ".toml"]);

export function collectProjectCalendar(
  projectRoot: string,
  daysToCover = 371,
  now = new Date()
): CalendarDay[] {
  const dayMap = createEmptyCalendarMap(daysToCover, now);
  const populatedByGit = tryPopulateFromGitLog(projectRoot, dayMap);

  if (!populatedByGit) {
    populateFromFileMtimes(projectRoot, dayMap);
  }

  return Array.from(dayMap.values()).sort((a, b) => a.date.localeCompare(b.date));
}

export function mergeCalendars(calendars: CalendarDay[][]): CalendarDay[] {
  const merged = new Map<string, CalendarDay>();
  for (const cal of calendars) {
    for (const day of cal) {
      const existing = merged.get(day.date);
      if (!existing) {
        merged.set(day.date, { ...day });
      } else {
        existing.all += day.all;
        existing.code += day.code;
        existing.assets += day.assets;
        existing.tasks += day.tasks;
      }
    }
  }
  return Array.from(merged.values()).sort((a, b) => a.date.localeCompare(b.date));
}

function createEmptyCalendarMap(
  daysToCover: number,
  now: Date
): Map<string, CalendarDay> {
  const map = new Map<string, CalendarDay>();
  const end = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  for (let offset = daysToCover - 1; offset >= 0; offset--) {
    const d = new Date(end);
    d.setUTCDate(end.getUTCDate() - offset);
    const iso = d.toISOString().slice(0, 10);
    map.set(iso, { date: iso, all: 0, code: 0, assets: 0, tasks: 0 });
  }
  return map;
}

function tryPopulateFromGitLog(
  projectRoot: string,
  dayMap: Map<string, CalendarDay>
): boolean {
  try {
    const topLevel = execFileSync("git", ["rev-parse", "--show-toplevel"], {
      cwd: projectRoot,
      encoding: "utf8",
      timeout: 2500,
      stdio: ["ignore", "pipe", "ignore"]
    }).trim();

    if (!topLevel) return false;

    const relSubdir = path
      .relative(topLevel, projectRoot)
      .replace(/\\/g, "/");

    const args = [
      "log",
      "--since=400 days ago",
      "--date=short",
      "--name-only",
      "--pretty=format:__COMMIT__%ad\t%s"
    ];
    if (relSubdir && relSubdir !== ".") {
      args.push("--", relSubdir);
    }

    const stdout = execFileSync("git", args, {
      cwd: topLevel,
      encoding: "utf8",
      timeout: 4500,
      maxBuffer: 16 * 1024 * 1024,
      stdio: ["ignore", "pipe", "ignore"]
    });

    let currentDay: CalendarDay | undefined;
    let commitFileTouched = false;

    for (const rawLine of stdout.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line) continue;

      if (line.startsWith("__COMMIT__")) {
        if (currentDay && !commitFileTouched) {
          currentDay.all += 1;
        }
        commitFileTouched = false;
        const payload = line.slice("__COMMIT__".length);
        const tabIdx = payload.indexOf("\t");
        const dateStr = tabIdx >= 0 ? payload.slice(0, tabIdx) : payload;
        const subject = tabIdx >= 0 ? payload.slice(tabIdx + 1) : "";
        currentDay = dayMap.get(dateStr);
        if (currentDay && /\[DONE\]|\b(done|complete|close|feat|fix)\b/i.test(subject)) {
          currentDay.tasks += 1;
          currentDay.all += 1;
          commitFileTouched = true;
        }
        continue;
      }

      if (!currentDay) continue;
      commitFileTouched = true;
      classifyFileIntoDay(line, currentDay);
    }

    return true;
  } catch {
    return false;
  }
}

function populateFromFileMtimes(
  projectRoot: string,
  dayMap: Map<string, CalendarDay>
): void {
  const relFiles = listProjectFilesRel(projectRoot, 4);
  for (const rel of relFiles) {
    try {
      const st = fs.statSync(path.join(projectRoot, rel));
      const iso = st.mtime.toISOString().slice(0, 10);
      const bucket = dayMap.get(iso);
      if (bucket) {
        classifyFileIntoDay(rel, bucket);
      }
    } catch {
      // Ignore transient stat failures
    }
  }
}

function classifyFileIntoDay(filePath: string, bucket: CalendarDay): void {
  const ext = path.extname(filePath).toLowerCase();
  if (CODE_EXTS.has(ext)) {
    bucket.code += 1;
    bucket.all += 1;
  } else if (ASSET_EXTS.has(ext)) {
    bucket.assets += 1;
    bucket.all += 1;
  } else if (TASK_DOC_EXTS.has(ext)) {
    bucket.tasks += 1;
    bucket.all += 1;
  } else {
    bucket.all += 1;
  }
}
