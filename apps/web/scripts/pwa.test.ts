import { describe, expect, it } from "vitest";

import { workerVersion } from "./pwa.ts";

const headers = [{ source: "/", headers: [{ key: "X-Frame-Options", value: "DENY" }] }];
const looserHeaders = [{ source: "/", headers: [{ key: "X-Frame-Options", value: "SAMEORIGIN" }] }];
const version = workerVersion(new Map([["index.html", "<p>hello</p>"]]), headers, "worker");

describe("the offline worker's version", () => {
  it("stays the same for the same files and headers", () => {
    expect(workerVersion(new Map([["index.html", "<p>hello</p>"]]), headers, "worker")).toBe(
      version,
    );
  });

  it("changes with a file's text or name", () => {
    expect(workerVersion(new Map([["index.html", "<p>bye</p>"]]), headers, "worker")).not.toBe(
      version,
    );
    expect(workerVersion(new Map([["other.html", "<p>hello</p>"]]), headers, "worker")).not.toBe(
      version,
    );
  });

  it("changes with the worker itself, so a new worker never shares the running one's cache", () => {
    expect(
      workerVersion(new Map([["index.html", "<p>hello</p>"]]), headers, "newer worker"),
    ).not.toBe(version);
  });

  it("changes with the response headers, which the cache keeps", () => {
    expect(
      workerVersion(new Map([["index.html", "<p>hello</p>"]]), looserHeaders, "worker"),
    ).not.toBe(version);
  });
});
