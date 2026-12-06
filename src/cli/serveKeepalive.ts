import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { generateAiDigestMarkdown } from "../core/aiDigest.js";
import { collectVisualProgress } from "../core/collector.js";
import { loadWorkspaceConfig } from "../core/configLoader.js";
import type { Locale, VisualProgressPayload } from "../core/types.js";

export interface ServeOptions {
  targetDir: string;
  host: string;
  port: number;
  locale?: Locale;
  keepalive: boolean;
}

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml"
};

export async function runServeCommand(
  options: ServeOptions
): Promise<{ close: () => Promise<void> }> {
  if (options.keepalive && process.env.GRASS_PROGRESS_WORKER !== "1") {
    return runKeepaliveSupervisor(options);
  }

  return startWorkerHttpServer(options);
}

async function runKeepaliveSupervisor(
  options: ServeOptions
): Promise<{ close: () => Promise<void> }> {
  const cliEntry = fileURLToPath(new URL("./index.js", import.meta.url));
  let child: ChildProcess | null = null;
  let stopping = false;
  let failedPings = 0;

  const spawnWorker = () => {
    if (stopping) return;
    const args = [
      cliEntry,
      "serve",
      "--dir",
      options.targetDir,
      "--host",
      options.host,
      "--port",
      String(options.port)
    ];
    if (options.locale) {
      args.push("--lang", options.locale);
    }

    console.log(
      `[INFO] Keepalive supervisor starting server on http://${options.host}:${options.port}`
    );

    child = spawn(process.execPath, args, {
      env: { ...process.env, GRASS_PROGRESS_WORKER: "1" },
      stdio: "inherit"
    });

    child.on("exit", (code) => {
      child = null;
      if (!stopping) {
        console.log(
          `[INFO] Server worker exited (code=${code ?? "null"}). Restarting in 2000ms...`
        );
        setTimeout(spawnWorker, 2000);
      }
    });
  };

  spawnWorker();

  const healthTimer = setInterval(() => {
    if (stopping || !child) return;
    const req = http.get(
      {
        hostname: options.host === "0.0.0.0" ? "127.0.0.1" : options.host,
        port: options.port,
        path: "/api/health",
        timeout: 2500
      },
      (res) => {
        res.resume();
        if (res.statusCode === 200) {
          failedPings = 0;
        } else {
          failedPings++;
        }
      }
    );

    req.on("error", () => {
      failedPings++;
      if (failedPings >= 3 && child) {
        console.log("[INFO] Healthcheck failed 3 times. Recycling server worker...");
        failedPings = 0;
        child.kill();
      }
    });

    req.on("timeout", () => {
      req.destroy();
    });
  }, 5000);

  const shutdown = () => {
    stopping = true;
    clearInterval(healthTimer);
    if (child) {
      child.kill();
    }
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);

  return {
    close: async () => {
      stopping = true;
      clearInterval(healthTimer);
      if (child) child.kill();
    }
  };
}

async function startWorkerHttpServer(
  options: ServeOptions
): Promise<{ close: () => Promise<void> }> {
  const targetDir = path.resolve(options.targetDir);
  const webDistDir = resolveWebDistDir();

  let cachedPayload: VisualProgressPayload | null = null;
  let cachedAt = 0;

  const getPayload = (): VisualProgressPayload => {
    const now = Date.now();
    if (cachedPayload && now - cachedAt < 1500) {
      return cachedPayload;
    }
    cachedPayload = collectVisualProgress({
      targetDir,
      locale: options.locale,
      embedMediaDataUri: false
    });
    cachedAt = now;
    return cachedPayload;
  };

  // Best-effort fs.watch to invalidate cache immediately on file edits
  try {
    fs.watch(targetDir, { persistent: false }, () => {
      cachedPayload = null;
    });
  } catch {
    // Directory watch is optional; 1500ms TTL still guarantees fresh reads
  }

  const server = http.createServer((req, res) => {
    const reqUrl = new URL(
      req.url || "/",
      `http://${req.headers.host || "127.0.0.1"}`
    );

    if (reqUrl.pathname === "/api/health") {
      res.writeHead(200, { "Content-Type": MIME_TYPES[".json"] });
      res.end(JSON.stringify({ status: "ok" }));
      return;
    }

    if (reqUrl.pathname === "/api/visual-progress") {
      try {
        const data = getPayload();
        res.writeHead(200, {
          "Content-Type": MIME_TYPES[".json"],
          "Cache-Control": "no-store"
        });
        res.end(JSON.stringify(data));
      } catch (err) {
        res.writeHead(500, { "Content-Type": MIME_TYPES[".json"] });
        res.end(
          JSON.stringify({
            error: err instanceof Error ? err.message : "Collection error"
          })
        );
      }
      return;
    }

    if (reqUrl.pathname === "/api/progress-ai.md") {
      const data = getPayload();
      const md = generateAiDigestMarkdown(data, options.locale);
      res.writeHead(200, {
        "Content-Type": MIME_TYPES[".md"],
        "Cache-Control": "no-store"
      });
      res.end(md);
      return;
    }

    if (reqUrl.pathname === "/api/media") {
      serveSandboxedMedia(targetDir, reqUrl, res, options.locale);
      return;
    }

    serveStaticWebAsset(webDistDir, reqUrl.pathname, res);
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(options.port, options.host, () => {
      console.log(
        `[DONE] grass-progress server listening at http://${options.host}:${options.port}`
      );
      resolve();
    });
  });

  return {
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
      })
  };
}

function serveSandboxedMedia(
  targetDir: string,
  reqUrl: URL,
  res: http.ServerResponse,
  locale?: Locale
): void {
  const projectId = reqUrl.searchParams.get("project") || "";
  const relFile = reqUrl.searchParams.get("file") || "";

  const cfg = loadWorkspaceConfig(targetDir, locale);
  const proj = cfg.projects.find((p) => p.id === projectId);
  if (!proj || !relFile) {
    res.writeHead(404);
    res.end("Not Found");
    return;
  }

  const projRoot = path.resolve(cfg.workspaceDir, proj.root);
  const candidateAbs = path.resolve(projRoot, relFile);
  const relCheck = path.relative(projRoot, candidateAbs);

  // Prevent path traversal outside project root
  if (relCheck.startsWith("..") || path.isAbsolute(relCheck)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  if (!fs.existsSync(candidateAbs) || !fs.statSync(candidateAbs).isFile()) {
    res.writeHead(404);
    res.end("Not Found");
    return;
  }

  const ext = path.extname(candidateAbs).toLowerCase();
  const mime = MIME_TYPES[ext];
  if (!mime || !mime.startsWith("image/")) {
    res.writeHead(415);
    res.end("Unsupported Media Type");
    return;
  }

  res.writeHead(200, { "Content-Type": mime });
  fs.createReadStream(candidateAbs).pipe(res);
}

function serveStaticWebAsset(
  webDistDir: string,
  urlPath: string,
  res: http.ServerResponse
): void {
  const safeRel = urlPath === "/" ? "index.html" : urlPath.replace(/^\/+/, "");
  const candidate = path.resolve(webDistDir, safeRel);
  const relCheck = path.relative(webDistDir, candidate);

  if (relCheck.startsWith("..") || path.isAbsolute(relCheck)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  const finalPath =
    fs.existsSync(candidate) && fs.statSync(candidate).isFile()
      ? candidate
      : path.join(webDistDir, "index.html");

  if (!fs.existsSync(finalPath)) {
    res.writeHead(404);
    res.end("Web UI build not found. Run npm run build first.");
    return;
  }

  const ext = path.extname(finalPath).toLowerCase();
  const contentType = MIME_TYPES[ext] || "application/octet-stream";
  res.writeHead(200, { "Content-Type": contentType });
  fs.createReadStream(finalPath).pipe(res);
}

function resolveWebDistDir(): string {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const candidateA = path.resolve(here, "../../dist/web");
  const candidateB = path.resolve(here, "../web");
  return fs.existsSync(path.join(candidateA, "index.html"))
    ? candidateA
    : candidateB;
}
