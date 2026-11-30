import { validateCharacterName } from "@rollin/engine";

import type { Roster } from "./characters";

export const MAX_TITLE = 40;
const FALLBACK = "character";

function valid(handle: string): boolean {
  return "name" in validateCharacterName(handle);
}

function baseHandle(title: string): string | null {
  const slug = title
    .normalize("NFKD")
    .replaceAll(/\p{Mark}/gu, "")
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/gu, "-")
    .replaceAll(/^-+|-+$/gu, "");
  if (slug === "") return /[\p{L}\p{N}]/u.test(title) ? FALLBACK : null;
  const lettered = /^[a-z]/u.test(slug) ? slug : `c-${slug}`;
  if (valid(lettered)) return lettered;
  return valid(`${lettered}-pc`) ? `${lettered}-pc` : null;
}

export function handleFrom(title: string, taken: ReadonlySet<string> = new Set()): string | null {
  const base = baseHandle(title);
  if (base === null || !taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base}-${n}`)) n += 1;
  return `${base}-${n}`;
}

export function cleanTitle(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const title = value.trim();
  return title === "" || title.length > MAX_TITLE ? undefined : title;
}

export function nameProblem(raw: string, roster: Roster, editing: string | null): string | null {
  const title = raw.trim();
  if (title === "") return editing === null ? null : "Give the character a name.";
  if (title.length > MAX_TITLE) return `Keep the name to ${MAX_TITLE} characters or fewer.`;
  if (baseHandle(title) === null) return "Use at least one letter or number.";
  const wanted = title.toLowerCase();
  const clash = roster.characters.find(
    (c) => c.name !== editing && (c.title ?? c.name).toLowerCase() === wanted,
  );
  return clash === undefined
    ? null
    : `There's already a character called ${clash.title ?? clash.name}.`;
}
