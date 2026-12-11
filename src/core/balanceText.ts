import { UNASSIGNED_BUCKET, WORKSPACE_ID } from "./balance.js";
import type { BalanceFinding, BalanceReport, Locale } from "./types.js";

function pct(n: number): string {
  return `${Math.round(n * 100)}%`;
}

function bucketName(name: string | undefined, lang: Locale): string {
  if (name === UNASSIGNED_BUCKET) return lang === "ja" ? "未割り当て" : "unassigned";
  return name ?? "";
}

function scope(f: BalanceFinding, lang: Locale): string {
  if (f.projectId === WORKSPACE_ID) return lang === "ja" ? "全作品" : "all projects";
  return f.projectName;
}

export function formatFinding(f: BalanceFinding, lang: Locale): string {
  const where = scope(f, lang);
  const b = bucketName(f.bucket, lang);
  const ids = f.unitIds.length > 0 ? ` (${f.unitIds.join(", ")})` : "";
  if (lang === "ja") {
    switch (f.kind) {
      case "bucket_over_cap":
        return `[上限超え] ${where} / ${f.dimension}=${b}: ${f.count}件 > 上限${f.limit}件${ids}`;
      case "bucket_over_share":
        return `[偏り] ${where} / ${f.dimension}=${b}: ${pct(f.share ?? 0)} > ${pct(f.limit)}${ids}`;
      case "bucket_idle":
        return `[空き] ${where} / ${f.dimension}=${b}: 0件（ほかが溢れている）`;
      case "project_over_cap":
        return `[上限超え] ${where}: ${f.count}件 > 上限${f.limit}件`;
      case "project_over_share":
        return `[偏り] ${where}: 全体の${pct(f.share ?? 0)} > ${pct(f.limit)}`;
      case "project_starved":
        return `[手薄] ${where}: 全体の${pct(f.share ?? 0)} < ${pct(f.limit)}`;
    }
  }
  switch (f.kind) {
    case "bucket_over_cap":
      return `[OVER CAP] ${where} / ${f.dimension}=${b}: ${f.count} > cap ${f.limit}${ids}`;
    case "bucket_over_share":
      return `[SKEWED] ${where} / ${f.dimension}=${b}: ${pct(f.share ?? 0)} > ${pct(f.limit)}${ids}`;
    case "bucket_idle":
      return `[IDLE] ${where} / ${f.dimension}=${b}: 0 while others overflow`;
    case "project_over_cap":
      return `[OVER CAP] ${where}: ${f.count} > cap ${f.limit}`;
    case "project_over_share":
      return `[SKEWED] ${where}: ${pct(f.share ?? 0)} of all > ${pct(f.limit)}`;
    case "project_starved":
      return `[STARVED] ${where}: ${pct(f.share ?? 0)} of all < ${pct(f.limit)}`;
  }
}

/** True when any finding means work is piled up somewhere (idle/starved alone do not count). */
export function hasOverload(report: BalanceReport): boolean {
  return report.findings.some(
    (f) =>
      f.kind === "bucket_over_cap" ||
      f.kind === "bucket_over_share" ||
      f.kind === "project_over_cap" ||
      f.kind === "project_over_share"
  );
}

function bucketLine(
  buckets: { name: string; count: number; cap?: number }[],
  lang: Locale
): string {
  return buckets
    .map((b) => `${bucketName(b.name, lang)}:${b.count}${b.cap !== undefined ? `/${b.cap}` : ""}`)
    .join(" ");
}

/** Compact lines for PROGRESS_AI.md. */
export function balanceDigestLines(
  report: BalanceReport,
  lang: Locale,
  maxFindings = 6,
  maxSuggestions = 5
): string[] {
  const lines: string[] = [];
  const mode =
    lang === "ja"
      ? report.count === "open" ? "未完了" : "着手中"
      : report.count;
  lines.push(lang === "ja" ? `## 配分の偏り（数える対象: ${mode}）` : `## Workload Balance (counting: ${mode})`);
  for (const [dim, buckets] of Object.entries(report.workspaceDimensions)) {
    lines.push(`- ${dim}: ${bucketLine(buckets, lang)}`);
  }
  lines.push(
    `- ${lang === "ja" ? "作品" : "projects"}: ${report.projects
      .map((p) => `${p.projectName}:${p.counted}`)
      .join(" ")}`
  );
  const shown = report.findings.slice(0, maxFindings);
  if (shown.length === 0) {
    lines.push(lang === "ja" ? "- 偏りなし" : "- No imbalance");
  } else {
    for (const f of shown) lines.push(`- ${formatFinding(f, lang)}`);
    if (report.findings.length > shown.length) {
      lines.push(
        lang === "ja"
          ? `- ほか${report.findings.length - shown.length}件`
          : `- ${report.findings.length - shown.length} more`
      );
    }
  }
  if (report.suggestions.length > 0) {
    lines.push(lang === "ja" ? "### 次に着手する候補" : "### Start Next");
    for (const s of report.suggestions.slice(0, maxSuggestions)) {
      const tags = Object.entries(s.buckets)
        .map(([d, bs]) => `${d}=${bs.map((b) => bucketName(b, lang)).join("+")}`)
        .join(" ");
      lines.push(`- ${s.projectName} / ${s.unitId}: ${s.title} [${tags}]`);
    }
  }
  return lines;
}

/** Full text for the `balance` CLI command. */
export function formatBalanceReport(report: BalanceReport, lang: Locale): string {
  const lines: string[] = [];
  lines.push(...balanceDigestLines(report, lang, Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER));
  lines.push("");
  lines.push(lang === "ja" ? "## 作品ごとの内訳" : "## Per Project");
  for (const p of report.projects) {
    lines.push(
      `- P${p.priority} ${p.projectName}: ${p.counted}${lang === "ja" ? "件" : ""} (${pct(p.share)})`
    );
    if (p.counted === 0) continue;
    for (const [dim, buckets] of Object.entries(p.dimensions)) {
      lines.push(`  - ${dim}: ${bucketLine(buckets, lang)}`);
    }
  }
  return lines.join("\n") + "\n";
}
