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

  it("gives shared links a title, a description and a full-size image", async () => {
    expect.hasAssertions();
    const html = await readText("apps/web/index.html");
    for (const tag of [
      '<meta property="og:title" content="rollin · Dice roller for tabletop RPGs" />',
      '<meta property="og:url" content="https://rollin.scottmacleod.co/" />',
      '<meta property="og:image" content="https://rollin.scottmacleod.co/og-image.png" />',
      '<meta property="og:image:width" content="1200" />',
      '<meta property="og:image:height" content="630" />',
      '<meta name="twitter:card" content="summary_large_image" />',
    ]) {
      expect(html).toContain(tag);
    }
    const imageExists = await Bun.file(new URL("apps/web/public/og-image.png", repoRoot)).exists();
    expect(imageExists).toBe(true);
  });

  it("names one canonical address so shared links and search results agree", async () => {
    expect.hasAssertions();
    const html = await readText("apps/web/index.html");
    expect(html).toContain('<link rel="canonical" href="https://rollin.scottmacleod.co/" />');
  });

  it("paints the installed app's splash in the current dark ground, matching theme-color", async () => {
    expect.hasAssertions();
    const html = await readText("apps/web/index.html");
    const dark =
      /<meta name="theme-color" content="(?<dark>#[0-9A-F]{6})" media="\(prefers-color-scheme: dark\)" \/>/u.exec(
        html,
      )?.groups?.dark;
    const manifest: unknown = JSON.parse(await readText("apps/web/public/manifest.webmanifest"));
    expect(dark).toBe("#0A0A0A");
    expect(manifest).toMatchObject({ background_color: dark, theme_color: dark });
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
          value:
            "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; manifest-src 'self'; worker-src 'self' blob:; base-uri 'none'; form-action 'self'; frame-ancestors 'self' https://scottmacleod.co https://www.scottmacleod.co; upgrade-insecure-requests",
        },
        { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
        { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
        {
          key: "Permissions-Policy",
          value: "browsing-topics=(), camera=(), geolocation=(), microphone=(), payment=(), usb=()",
        },
      ],
    });
  });
});
