#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { formatBalanceReport, hasOverload } from "../core/balanceText.js";
import { collectVisualProgress } from "../core/collector.js";
import type { GrassProgressConfig, Locale } from "../core/types.js";
import { buildServerlessArtifacts } from "./buildServerless.js";
import { runServeCommand } from "./serveKeepalive.js";

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      dir: { type: "string", short: "d" },
      out: { type: "string", short: "o" },
      lang: { type: "string", short: "l" },
      port: { type: "string", short: "p" },
      host: { type: "string" },
      keepalive: { type: "boolean", default: false },
      force: { type: "boolean", default: false },
      json: { type: "boolean", default: false },
      strict: { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
      version: { type: "boolean", short: "v", default: false }
    }
  });

  if (values.version) {
    console.log("grass-progress 0.1.0");
    return;
  }

  const subcommand = positionals[0] || "help";
  if (values.help || subcommand === "help") {
    printHelp();
    return;
  }

  const targetDir = path.resolve(values.dir || process.cwd());
  const locale = parseLocaleOption(values.lang);

  if (subcommand === "init") {
    runInitCommand(targetDir, locale ?? "ja", Boolean(values.force));
    return;
  }

  if (subcommand === "build") {
    const outDir = path.resolve(
      values.out || path.join(targetDir, ".progress")
    );
    const result = buildServerlessArtifacts({ targetDir, outDir, locale });
    console.log(`[DONE] Serverless HTML : ${result.htmlPath}`);
    console.log(
      `[DONE] AI Digest (${result.aiDigestLineCount} lines) : ${result.aiDigestPath}`
    );
    console.log(`[DONE] JSON Telemetry  : ${result.jsonPath}`);
    return;
  }

  if (subcommand === "balance") {
    const payload = collectVisualProgress({ targetDir, locale });
    const lang = locale ?? payload.defaultLocale;
    if (!payload.balance) {
      console.error(
        lang === "ja"
          ? `[ERROR] grass-progress.json に "balance" がありません: ${targetDir}`
          : `[ERROR] No "balance" section in grass-progress.json: ${targetDir}`
      );
      process.exitCode = 1;
      return;
    }
    if (values.json) {
      console.log(JSON.stringify(payload.balance, null, 2));
    } else {
      process.stdout.write(formatBalanceReport(payload.balance, lang));
    }
    if (values.strict && hasOverload(payload.balance)) {
      process.exitCode = 2;
    }
    return;
  }

  if (subcommand === "serve") {
    const port = Number(values.port || "5180");
    const host = values.host || "127.0.0.1";
    await runServeCommand({
      targetDir,
      host,
      port,
      locale,
      keepalive: Boolean(values.keepalive)
    });
    return;
  }

  console.error(`[ERROR] Unknown command: ${subcommand}`);
  printHelp();
  process.exitCode = 1;
}

function runInitCommand(
  targetDir: string,
  defaultLocale: Locale,
  force: boolean
): void {
  const configPath = path.join(targetDir, "grass-progress.json");
  if (fs.existsSync(configPath) && !force) {
    console.log(
      `[INFO] Config already exists at ${configPath} (pass --force to overwrite)`
    );
    return;
  }

  const folderName = path.basename(targetDir) || "my-workspace";
  const template: GrassProgressConfig = {
    workspaceName: folderName,
    defaultLocale,
    projects: [
      {
        id: "main",
        name: folderName,
        root: ".",
        priority: 1,
        taskFiles: ["TASKS.md", "TODO.md", "docs/TASKS.md"]
      }
    ]
  };

  fs.mkdirSync(targetDir, { recursive: true });
  fs.writeFileSync(configPath, JSON.stringify(template, null, 2) + "\n", "utf8");
  console.log(`[DONE] Created ${configPath}`);
}

function parseLocaleOption(raw?: string): Locale | undefined {
  if (!raw) return undefined;
  if (raw === "ja" || raw === "en") return raw;
  throw new Error(`[ERROR] Unsupported --lang "${raw}". Expected "ja" or "en".`);
}

function printHelp(): void {
  console.log(`grass-progress - Project-agnostic visual progress cockpit & AI token-saving digest

Usage:
  grass-progress init  [--dir <path>] [--lang ja|en] [--force]
  grass-progress build [--dir <path>] [--out <dir>] [--lang ja|en]
  grass-progress serve [--dir <path>] [--port 5180] [--host 127.0.0.1] [--lang ja|en] [--keepalive]
  grass-progress balance [--dir <path>] [--lang ja|en] [--json] [--strict]

Options:
  -d, --dir <path>    Target workspace or repository root (default: current directory)
  -o, --out <dir>     Output directory for build artifacts (default: <dir>/.progress)
  -l, --lang <ja|en>  Default UI & AI digest language ("ja" or "en")
  -p, --port <port>   HTTP port for serve mode (default: 5180)
      --host <host>   Bind address for serve mode (default: 127.0.0.1)
      --keepalive     Auto-restart server worker on crash or healthcheck timeout
      --json          balance: print the report as JSON
      --strict        balance: exit with code 2 when work is piled up somewhere
  -h, --help          Show this help message
  -v, --version       Show CLI version
`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
