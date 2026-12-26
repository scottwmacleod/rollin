import { describe, expect, it } from "vitest";

const webRoot = new URL("../", import.meta.url);

async function readText(path: string): Promise<string> {
  const text = await Bun.file(new URL(path, webRoot)).text();
  return text;
}

async function loadingScreen(): Promise<string> {
  const html = await readText("index.html");
  const start = html.indexOf('<div id="root">');
  const end = html.indexOf('<script type="module"');
  if (start === -1 || end < start) throw new Error("index.html has no #root before the app script");
  return html.slice(start, end);
}

function wordmark(markup: string): string[] {
  const start = markup.indexOf("70 -714 2479 728");
  const svg = markup.slice(markup.lastIndexOf("<svg", start), markup.indexOf("<rect", start));
  return [
    ...svg.matchAll(/\s(?:class(?:Name)?|viewBox|width|height|d)=\{?"?(?<value>[^"}]+)/gu),
  ].map((match) => match.groups?.value ?? "");
}

describe("the loading screen in index.html", () => {
  it("follows a graphic big enough for Safari to show it before every script is in", async () => {
    expect.assertions(1);
    await expect(readText("index.html")).resolves.toMatch(
      /<body[^>]*>\s*<svg class="pointer-events-none absolute" width="40" height="40" aria-hidden="true"><\/svg>\s*<div id="root">/u,
    );
  });

  it("tells assistive tech the page is busy loading", async () => {
    expect.hasAssertions();
    const root = await loadingScreen();
    expect(root).toMatch(/<main [^>]*aria-busy="true"/u);
    expect(root).toMatch(/<p [^>]*role="status"[^>]*>Loading rollin…<\/p>/u);
  });

  it("offers nothing to tap or type into before the app is ready", async () => {
    expect.hasAssertions();
    const root = await loadingScreen();
    expect(root).not.toMatch(
      /<(?<control>a|button|input|select|textarea)[\s>]|tabindex=|role="button"/u,
    );
  });

  it("draws the same wordmark as the app, so nothing jumps when the app takes over", async () => {
    expect.hasAssertions();
    const [html, app] = await Promise.all([readText("index.html"), readText("src/App.tsx")]);
    expect(wordmark(html)).toHaveLength(5);
    expect(wordmark(html)).toStrictEqual(wordmark(app));
  });
});
