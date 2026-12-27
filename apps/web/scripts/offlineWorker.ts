interface WorkerEvent {
  waitUntil: (work: Promise<unknown>) => void;
}

interface RequestEvent extends WorkerEvent {
  request: Request;
  respondWith: (response: Promise<Response>) => void;
}

interface PageMessageEvent extends WorkerEvent {
  data: { type?: string } | null;
}

export interface WorkerScope {
  caches: CacheStorage;
  clients: { claim: () => Promise<void> };
  fetch: (input: Request | string, init?: RequestInit) => Promise<Response>;
  location: { origin: string };
  skipWaiting: () => Promise<void>;
  addEventListener: ((
    type: "activate" | "install",
    listener: (event: WorkerEvent) => void,
  ) => void) &
    ((type: "fetch", listener: (event: RequestEvent) => void) => void) &
    ((type: "message", listener: (event: PageMessageEvent) => void) => void);
}

export interface Build {
  version: string;
  files: string[];
}

export function serveOffline(scope: WorkerScope, build: Build): void {
  const { caches } = scope;
  const prefix = "rollin-";
  const cacheName = prefix + build.version;

  const quotedAsset = /"\/assets\/[^"]+"/gu;
  const neededTypes = [
    { ending: ".js", type: /javascript/iu },
    { ending: ".css", type: /^text\/css/iu },
  ];

  function assetsNamedIn(html: string) {
    return Array.from(html.matchAll(quotedAsset), ([quoted]) => quoted.slice(1, -1));
  }

  function typeNeededBy(file: string) {
    return neededTypes.find(({ ending }) => file.endsWith(ending))?.type;
  }

  function isOurs(file: string, response: Response) {
    const type = response.headers.get("content-type") ?? "";
    const needed = typeNeededBy(file);
    const isRightType = needed === undefined ? !/html/iu.test(type) : needed.test(type);
    return response.ok && !response.redirected && isRightType;
  }

  async function fetchPage() {
    const response = await scope.fetch("/", { cache: "no-store" });
    const html = await response.clone().text();
    const assets = assetsNamedIn(html);
    const isThisBuild = assets.length > 0 && assets.every((file) => build.files.includes(file));
    if (!response.ok || response.redirected || !isThisBuild) {
      throw new Error("Not this build's page");
    }
    return response;
  }

  async function fetchFile(file: string) {
    const remembered = await scope.fetch(file);
    if (isOurs(file, remembered)) return remembered;
    const response = await scope.fetch(file, { cache: "reload" });
    if (!isOurs(file, response)) throw new Error(`Not our ${file}`);
    return response;
  }

  async function saveBuild() {
    const wasSaved = await caches.has(cacheName);
    const cache = await caches.open(cacheName);
    const savePage = async () => {
      await cache.put("/", await fetchPage());
    };
    const saveFile = async (file: string) => {
      await cache.put(file, await fetchFile(file));
    };
    try {
      await Promise.all([savePage(), ...build.files.map(async (file) => saveFile(file))]);
    } catch (error) {
      if (!wasSaved) await caches.delete(cacheName);
      throw error;
    }
  }

  async function olderBuilds() {
    const names = await caches.keys();
    return names.filter((name) => name.startsWith(prefix) && name !== cacheName);
  }

  async function canOpen(name: string) {
    const cache = await caches.open(name);
    const page = await cache.match("/", { ignoreVary: true });
    if (page === undefined) return true;
    const html = await page.text();
    const needed = assetsNamedIn(html).filter((file) => typeNeededBy(file) !== undefined);
    const areOurs = await Promise.all(
      needed.map(async (file) => {
        const saved = await cache.match(file, { ignoreVary: true });
        return saved !== undefined && isOurs(file, saved);
      }),
    );
    return needed.length > 0 && !areOurs.includes(false);
  }

  async function replaceBrokenCopy() {
    const older = await olderBuilds();
    const running = older.at(0);
    if (running !== undefined && !(await canOpen(running))) await scope.skipWaiting();
  }

  async function install() {
    await saveBuild();
    await replaceBrokenCopy();
  }

  async function activate() {
    const older = await olderBuilds();
    await Promise.all(
      older.map(async (name) => {
        await caches.delete(name);
      }),
    );
    await scope.clients.claim();
  }

  async function answer(request: Request) {
    const isPage = request.mode === "navigate";
    const cache = await caches.open(cacheName);
    const saved = await cache.match(isPage ? "/" : request, {
      ignoreSearch: isPage,
      ignoreVary: true,
    });
    return saved ?? scope.fetch(request);
  }

  scope.addEventListener("install", (event) => {
    event.waitUntil(install());
  });

  scope.addEventListener("activate", (event) => {
    event.waitUntil(activate());
  });

  scope.addEventListener("message", (event) => {
    if (event.data?.type === "SKIP_WAITING") void scope.skipWaiting();
  });

  scope.addEventListener("fetch", (event) => {
    const { request } = event;
    const { origin, pathname } = new URL(request.url);
    if (request.method !== "GET" || origin !== scope.location.origin) return;
    if (pathname.startsWith("/_")) return;
    event.respondWith(answer(request));
  });
}

export function workerSource(build: Build): string {
  return `(${String(serveOffline)})(self, ${JSON.stringify(build)});\n`;
}
