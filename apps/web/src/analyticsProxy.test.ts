import { describe, expect, it } from "vitest";

const repoRoot = new URL("../../../", import.meta.url);

interface Rewrite {
  source: string;
  destination: string;
}

function isRewrite(rule: unknown): rule is Rewrite {
  return (
    typeof rule === "object" &&
    rule !== null &&
    "source" in rule &&
    typeof rule.source === "string" &&
    "destination" in rule &&
    typeof rule.destination === "string"
  );
}

async function rewrites(): Promise<Rewrite[]> {
  const parsed: unknown = JSON.parse(await Bun.file(new URL("vercel.json", repoRoot)).text());
  if (typeof parsed === "object" && parsed !== null && "rewrites" in parsed) {
    const rules: unknown = parsed.rewrites;
    if (Array.isArray(rules)) return rules.filter((rule) => isRewrite(rule));
  }
  return [];
}

function vercelPattern(source: string): RegExp {
  const pattern = source
    .split("/")
    .map((segment) => {
      const named = /^:(?<name>\w+)(?:\((?<regex>.*)\)|(?<star>\*))?$/u.exec(segment)?.groups;
      if (named === undefined) return segment.replaceAll(/[.*+?^${}()|[\]\\]/gu, String.raw`\$&`);
      if (named.regex !== undefined) return `(?<${named.name}>${named.regex})`;
      if (named.star !== undefined) return `(?<${named.name}>[^/]+(?:/[^/]+)*)?`;
      return `(?<${named.name}>[^/]+)`;
    })
    .join("/");
  return new RegExp(`^${pattern}$`, "u");
}

function rewrite(rules: Rewrite[], path: string): string | null {
  for (const rule of rules) {
    const groups = vercelPattern(rule.source).exec(path)?.groups;
    if (groups !== undefined) {
      return rule.destination.replaceAll(
        /:(?<name>\w+)\*?/gu,
        (_, name: string) => groups[name] ?? "",
      );
    }
  }
  return null;
}

describe("the PostHog proxy at /_sm", () => {
  it.each([
    ["/_sm/e/", "https://us.i.posthog.com/e/"],
    ["/_sm/i/v0/e/", "https://us.i.posthog.com/i/v0/e/"],
    ["/_sm/flags/", "https://us.i.posthog.com/flags/"],
    ["/_sm/static/array.js", "https://us-assets.i.posthog.com/static/array.js"],
    ["/_sm/array/phc_key/config.js", "https://us-assets.i.posthog.com/array/phc_key/config.js"],
  ])("sends %s to %s, trailing slash and all", async (path, target) => {
    expect.hasAssertions();
    expect(rewrite(await rewrites(), path)).toBe(target);
  });
});
