import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

import type { Plugin } from "vite";

import vercel from "../../../vercel.json" with { type: "json" };

export function workerVersion(
  files: ReadonlyMap<string, string | Uint8Array>,
  headers: unknown,
): string {
  const hash = createHash("sha256");
  for (const [name, content] of files) hash.update(name).update(content);
  return hash.update(JSON.stringify(headers)).digest("hex").slice(0, 12);
}

export function offlineWorker(): Plugin {
  let outDir = "";
  return {
    name: "rollin-offline-worker",
    apply: "build",
    configResolved(config) {
      outDir = join(config.root, config.build.outDir);
    },
    writeBundle() {
      const files = readdirSync(outDir, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => relative(outDir, join(entry.parentPath, entry.name)).split(sep).join("/"))
        .filter((f) => f !== "sw.js" && !f.endsWith(".map"))
        .sort();
      const precache = files.filter((f) => !f.endsWith(".woff") && f !== "og-image.png");
      const version = workerVersion(
        new Map(files.map((f) => [f, readFileSync(join(outDir, f))])),
        vercel.headers,
      );
      const template = readFileSync(new URL("./sw.template.js", import.meta.url), "utf8");
      const requests = [
        'new Request("/", { cache: "reload" })',
        ...precache.filter((f) => f !== "index.html").map((f) => JSON.stringify(`/${f}`)),
      ];
      writeFileSync(
        join(outDir, "sw.js"),
        template
          .replace("__VERSION__", version)
          .replace("__PRECACHE__", `[\n  ${requests.join(",\n  ")}\n]`),
      );
    },
  };
}
