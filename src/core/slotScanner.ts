import fs from "node:fs";
import path from "node:path";
import {
  ratioToGrassLevel,
  type SlotUnitConfig,
  type TileStatus,
  type UnitTile
} from "./types.js";

const WALK_IGNORED = new Set([
  ".git",
  "node_modules",
  "dist",
  "build",
  ".next",
  ".progress",
  "target"
]);

export function evaluateSlotUnits(
  projectId: string,
  projectRoot: string,
  stageId: string,
  unitsConfig: SlotUnitConfig[],
  embedMediaDataUri: boolean
): UnitTile[] {
  let cachedRelFiles: string[] | null = null;
  const getAllRelFiles = (): string[] => {
    if (!cachedRelFiles) {
      cachedRelFiles = listProjectFilesRel(projectRoot, 6);
    }
    return cachedRelFiles;
  };

  return unitsConfig.map((cfg) => {
    const totalSlots = Math.max(cfg.requiredFiles.length, 1);
    let doneSlots = 0;
    const missingItems: string[] = [];

    for (const pattern of cfg.requiredFiles) {
      const norm = pattern.replace(/\\/g, "/");
      const hasWildcard = norm.includes("*") || norm.includes("?");
      let matched = false;

      if (!hasWildcard) {
        const abs = path.join(projectRoot, norm);
        matched = isNonEmptyFile(abs);
      } else {
        const candidates = getAllRelFiles();
        for (const rel of candidates) {
          if (matchSimpleGlob(rel, norm)) {
            if (isNonEmptyFile(path.join(projectRoot, rel))) {
              matched = true;
              break;
            }
          }
        }
      }

      if (matched) {
        doneSlots++;
      } else {
        missingItems.push(norm);
      }
    }

    const ratio = cfg.requiredFiles.length > 0 ? doneSlots / totalSlots : 0;
    let status: TileStatus =
      ratio >= 1 ? "done" : ratio > 0 ? "partial" : "empty";

    if (cfg.blockedReason) {
      status = "blocked";
    } else if (cfg.reviewFile) {
      const reviewAbs = path.join(projectRoot, cfg.reviewFile);
      if (isNonEmptyFile(reviewAbs)) {
        status = "review";
      }
    }

    let previewUrl: string | undefined;
    if (cfg.previewFile) {
      const normPreview = cfg.previewFile.replace(/\\/g, "/");
      const previewAbs = path.join(projectRoot, normPreview);
      if (isNonEmptyFile(previewAbs)) {
        previewUrl = embedMediaDataUri
          ? tryEncodeSmallImageDataUri(previewAbs)
          : `/api/media?project=${encodeURIComponent(projectId)}&file=${encodeURIComponent(normPreview)}`;
      }
    }

    return {
      id: cfg.id,
      title: cfg.title,
      stageId,
      doneSlots,
      totalSlots,
      ratio,
      level: ratioToGrassLevel(ratio),
      status,
      sourceRef: cfg.requiredFiles[0]?.replace(/\\/g, "/"),
      previewUrl,
      missingItems
    };
  });
}

function isNonEmptyFile(absPath: string): boolean {
  try {
    const st = fs.statSync(absPath);
    return st.isFile() && st.size > 0;
  } catch {
    return false;
  }
}

function tryEncodeSmallImageDataUri(absPath: string): string | undefined {
  try {
    const st = fs.statSync(absPath);
    // Cap inline preview images at 512 KB to keep serverless HTML lightweight
    if (!st.isFile() || st.size > 512 * 1024) return undefined;
    const ext = path.extname(absPath).toLowerCase();
    const mimeMap: Record<string, string> = {
      ".png": "image/png",
      ".jpg": "image/jpeg",
      ".jpeg": "image/jpeg",
      ".webp": "image/webp",
      ".gif": "image/gif",
      ".svg": "image/svg+xml"
    };
    const mime = mimeMap[ext];
    if (!mime) return undefined;
    const buf = fs.readFileSync(absPath);
    return `data:${mime};base64,${buf.toString("base64")}`;
  } catch {
    return undefined;
  }
}

export function listProjectFilesRel(rootDir: string, maxDepth: number): string[] {
  const out: string[] = [];
  function walk(dir: string, depth: number): void {
    if (depth > maxDepth || !fs.existsSync(dir)) return;
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isDirectory()) {
        if (!WALK_IGNORED.has(entry.name)) {
          walk(path.join(dir, entry.name), depth + 1);
        }
      } else if (entry.isFile()) {
        out.push(toPosixRel(rootDir, path.join(dir, entry.name)));
      }
    }
  }
  walk(rootDir, 0);
  return out;
}

export function toPosixRel(baseDir: string, targetAbs: string): string {
  return path.relative(baseDir, targetAbs).replace(/\\/g, "/");
}

export function matchSimpleGlob(relPath: string, pattern: string): boolean {
  const escaped = pattern
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\*\*\//g, "(?:.+/)?")
    .replace(/\*\*/g, ".*")
    .replace(/\*/g, "[^/]*")
    .replace(/\?/g, "[^/]");
  const regex = new RegExp(`^${escaped}$`, "i");
  return regex.test(relPath);
}
