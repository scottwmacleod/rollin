import { describe, expect, it } from "vitest";

import { workerVersion } from "./pwa.ts";

const headers = [{ source: "/", headers: [{ key: "X-Frame-Options", value: "DENY" }] }];
const looserHeaders = [{ source: "/", headers: [{ key: "X-Frame-Options", value: "SAMEORIGIN" }] }];
const version = workerVersion(new Map([["index.html", "<p>hello</p>"]]), headers);

describe("the offline worker's version", () => {
  it("stays the same for the same files and headers", () => {
    expect(workerVersion(new Map([["index.html", "<p>hello</p>"]]), headers)).toBe(version);
  });

  it("changes with a file's text or name", () => {
    expect(workerVersion(new Map([["index.html", "<p>bye</p>"]]), headers)).not.toBe(version);
    expect(workerVersion(new Map([["other.html", "<p>hello</p>"]]), headers)).not.toBe(version);
  });

  it("changes with the response headers, which the cache keeps", () => {
    expect(workerVersion(new Map([["index.html", "<p>hello</p>"]]), looserHeaders)).not.toBe(
      version,
    );
  });
});
