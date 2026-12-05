import { describe, expect, it } from "vitest";

const repoRoot = new URL("../../../", import.meta.url);

async function readText(path: string): Promise<string> {
  const text = await Bun.file(new URL(path, repoRoot)).text();
  return text;
}

function headerRules(parsed: unknown): unknown[] {
  if (typeof parsed === "object" && parsed !== null && "headers" in parsed) {
    const rules: unknown = parsed.headers;
    return Array.isArray(rules) ? rules : [];
  }
  return [];
}

describe("index.html head", () => {
  it("describes the live app, not a coming-soon page", async () => {
    expect.hasAssertions();
    const html = await readText("apps/web/index.html");
    expect(html).toContain(
      'content="rollin is a dice roller for tabletop RPGs. Works offline once it has loaded."',
    );
    expect(html).not.toContain("on its way");
  });
});

describe("vercel headers", () => {
  it("sends the baseline security headers on every path", async () => {
    expect.hasAssertions();
    const parsed: unknown = JSON.parse(await readText("vercel.json"));
    expect(headerRules(parsed)).toContainEqual({
      source: "/(.*)",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        {
          key: "Content-Security-Policy",
          value: "frame-ancestors 'self' https://scottmacleod.co https://www.scottmacleod.co",
        },
        { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
        {
          key: "Permissions-Policy",
          value: "browsing-topics=(), camera=(), geolocation=(), microphone=(), payment=(), usb=()",
        },
      ],
    });
  });
});
