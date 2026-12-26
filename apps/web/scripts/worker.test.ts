import { describe, expect, it } from "vitest";

import { workerSource } from "./offlineWorker.ts";

const ORIGIN = "https://rollin.test";

type Listener = (event: object) => void;
type Site = (path: string, cache: RequestCache) => Response;

const hotelPage = () =>
  new Response("<h1>Hotel WiFi</h1>", { headers: { "content-type": "text/html" } });

const hotelPageWithScript = () =>
  new Response('<script src="/assets/portal.js"></script>', {
    headers: { "content-type": "text/html" },
  });

const pageOf = (build: string) =>
  `<script src="/assets/index-${build}.js"></script><link href="/assets/index-${build}.css">`;

const filesOf = (build: string) => [
  `/assets/grotesk-${build}.woff2`,
  `/assets/index-${build}.css`,
  `/assets/index-${build}.js`,
  "/favicon.svg",
  "/icons/icon-192.png",
  "/manifest.webmanifest",
];

const TYPES: Record<string, string> = {
  css: "text/css; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  png: "image/png",
  svg: "image/svg+xml",
  webmanifest: "application/manifest+json",
  woff2: "font/woff2",
};

function deployed(build: string): Site {
  return (path) => {
    if (path === "/") {
      return new Response(pageOf(build), {
        headers: { "content-type": "text/html; charset=utf-8", "content-security-policy": build },
      });
    }
    const type = TYPES[path.split(".").at(-1) ?? ""] ?? "";
    return filesOf(build).includes(path)
      ? new Response(`${path} of ${build}`, { headers: { "content-type": type } })
      : new Response("", { status: 404 });
  };
}

function except(site: Site, swapped: string, answer: () => Response): Site {
  return (path, cache) => (path === swapped ? answer() : site(path, cache));
}

function rememberingHotel(site: Site): Site {
  return (path, cache) => (cache === "default" ? hotelPage() : site(path, cache));
}

function brokenDownload() {
  const body = new ReadableStream({
    pull(controller) {
      controller.error(new TypeError("network error"));
    },
  });
  return new Response(body, { headers: { "content-type": "text/javascript" } });
}

function redirected(site: Site): () => Response {
  return () => Object.defineProperty(site("/", "default"), "redirected", { value: true });
}

async function dispatch(listener: Listener | undefined, event: object = {}): Promise<void> {
  const work: Promise<unknown>[] = [];
  listener?.({
    ...event,
    waitUntil: (promise: Promise<unknown>) => {
      work.push(promise);
    },
  });
  await Promise.all(work);
}

function pathOf(key: Request | string) {
  return typeof key === "string" ? key : new URL(key.url).pathname;
}

function memoryCaches() {
  const saved = new Map<string, Map<string, Response>>();
  const api = {
    async has(name: string) {
      await Promise.resolve();
      return saved.has(name);
    },
    async keys() {
      await Promise.resolve();
      return [...saved.keys()];
    },
    async delete(name: string) {
      await Promise.resolve();
      return saved.delete(name);
    },
    async open(name: string) {
      await Promise.resolve();
      const files = saved.get(name) ?? new Map<string, Response>();
      saved.set(name, files);
      return {
        async match(key: Request | string) {
          await Promise.resolve();
          return files.get(pathOf(key))?.clone();
        },
        async put(path: string, response: Response) {
          const body = await response.arrayBuffer();
          files.set(path, new Response(body, { headers: response.headers }));
        },
      };
    },
  };
  return { saved, api };
}

function fakeBrowser(site: Site) {
  const { saved, api } = memoryCaches();
  const state = { site, isOpen: false, skipsWaiting: false };
  let active: Map<string, Listener> | null = null;
  let waiting: Map<string, Listener> | null = null;

  async function activate() {
    if (waiting === null) return;
    active = waiting;
    waiting = null;
    await dispatch(active.get("activate"));
  }

  async function install(source: string) {
    const listeners = new Map<string, Listener>();
    const scope = {
      caches: api,
      clients: { claim: Promise.resolve.bind(Promise) },
      location: { origin: ORIGIN },
      async fetch(path: string, { cache = "default" }: RequestInit = {}) {
        await Promise.resolve();
        return state.site(path, cache);
      },
      skipWaiting() {
        state.skipsWaiting = true;
      },
      addEventListener(type: string, listener: Listener) {
        listeners.set(type, listener);
      },
    };
    Reflect.set(globalThis, "fakeWorkerScope", scope);
    const code = `const self = globalThis.fakeWorkerScope; ${source}`;
    await import(URL.createObjectURL(new Blob([code], { type: "text/javascript" })));
    try {
      await dispatch(listeners.get("install"));
    } catch {
      return false;
    }
    waiting = listeners;
    if (state.skipsWaiting || active === null || !state.isOpen) await activate();
    return true;
  }

  async function open(): Promise<Response> {
    const answers: Promise<Response>[] = [];
    active?.get("fetch")?.({
      request: { method: "GET", mode: "navigate", url: `${ORIGIN}/` },
      respondWith(answer: Promise<Response>) {
        answers.push(answer);
      },
    });
    return answers[0] ?? state.site("/", "default");
  }

  function savedFiles(name: string) {
    const files = [...(saved.get(name)?.keys() ?? [])];
    files.sort();
    return files;
  }

  return { saved, state, install, open, savedFiles };
}

const workerOf = (build: string) => workerSource({ version: build, files: filesOf(build) });

async function visited(build: string) {
  const browser = fakeBrowser(deployed(build));
  await browser.install(workerOf(build));
  browser.state.isOpen = true;
  return browser;
}

const swaps = ["/", ...filesOf("b")].flatMap((file) => [
  { file, what: "a hotel's page", answer: hotelPage },
  { file, what: "a server error", answer: () => new Response("", { status: 500 }) },
]);

describe("saving a version for offline use", () => {
  it("saves the page and every file, with the page's own headers", async () => {
    expect.assertions(3);
    const browser = await visited("a");
    expect(browser.savedFiles("rollin-a")).toStrictEqual(["/", ...filesOf("a")]);
    const page = await browser.open();
    expect(page.headers.get("content-security-policy")).toBe("a");
    await expect(page.text()).resolves.toBe(pageOf("a"));
  });

  it.each(swaps)("saves nothing when $file comes back as $what", async ({ file, answer }) => {
    expect.assertions(4);
    const browser = await visited("a");
    browser.state.site = except(deployed("b"), file, answer);
    await expect(browser.install(workerOf("b"))).resolves.toBe(false);
    expect([...browser.saved.keys()]).toStrictEqual(["rollin-a"]);
    browser.state.site = deployed("b");
    await expect(browser.install(workerOf("b"))).resolves.toBe(true);
    expect([...browser.saved.keys()]).toStrictEqual(["rollin-a", "rollin-b"]);
  });

  it.each([
    { file: "/", what: "a page from another version", answer: () => deployed("c")("/", "default") },
    { file: "/", what: "a redirect", answer: redirected(deployed("b")) },
    { file: "/assets/index-b.js", what: "a download cut short", answer: brokenDownload },
    { file: "/assets/index-b.js", what: "plain text", answer: () => new Response("Blocked") },
    { file: "/assets/index-b.css", what: "plain text", answer: () => new Response("Blocked") },
  ])("saves nothing when $file is $what", async ({ file, answer }) => {
    expect.assertions(2);
    const browser = await visited("a");
    browser.state.site = except(deployed("b"), file, answer);
    await expect(browser.install(workerOf("b"))).resolves.toBe(false);
    expect([...browser.saved.keys()]).toStrictEqual(["rollin-a"]);
  });

  it("asks again past the browser's own cache, which may remember the hotel's page", async () => {
    expect.assertions(1);
    const site = deployed("a");
    const browser = fakeBrowser(rememberingHotel(site));
    await expect(browser.install(workerOf("a"))).resolves.toBe(true);
  });

  it("leaves the running copy alone when saving the same version again fails", async () => {
    expect.assertions(3);
    const browser = await visited("a");
    browser.state.site = hotelPage;
    await expect(browser.install(workerOf("a"))).resolves.toBe(false);
    const page = await browser.open();
    await expect(page.text()).resolves.toBe(pageOf("a"));
    expect(browser.savedFiles("rollin-a")).toHaveLength(1 + filesOf("a").length);
  });
});

describe("a new version", () => {
  it("waits while a working one is open", async () => {
    expect.assertions(1);
    const browser = await visited("a");
    browser.state.site = deployed("b");
    await browser.install(workerOf("b"));
    const page = await browser.open();
    await expect(page.text()).resolves.toBe(pageOf("a"));
  });

  it.each([
    { file: "/", what: "a hotel's page", saved: hotelPage },
    { file: "/", what: "a hotel's page with a script", saved: hotelPageWithScript },
    { file: "/assets/index-a.js", what: "a hotel's page", saved: hotelPage },
  ])(
    "takes over at once when $file was saved as $what, so a reload fixes it",
    async ({ file, saved }) => {
      expect.assertions(1);
      const browser = await visited("a");
      browser.saved.get("rollin-a")?.set(file, saved());
      browser.state.site = deployed("b");
      await browser.install(workerOf("b"));
      const page = await browser.open();
      await expect(page.text()).resolves.toBe(pageOf("b"));
    },
  );

  it.each([
    { what: "only its font is wrong", version: "rollin-a", file: "/assets/grotesk-a.woff2" },
    { what: "only the copy waiting behind it is broken", version: "rollin-b", file: "/" },
  ])("waits while a working one is open, even if $what", async ({ version, file }) => {
    expect.assertions(1);
    const browser = await visited("a");
    browser.state.site = deployed("b");
    await browser.install(workerOf("b"));
    browser.saved.get(version)?.set(file, hotelPage());
    browser.state.site = deployed("c");
    await browser.install(workerOf("c"));
    const page = await browser.open();
    await expect(page.text()).resolves.toBe(pageOf("a"));
  });
});
