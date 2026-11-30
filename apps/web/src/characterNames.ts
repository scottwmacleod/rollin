import { validateCharacterName } from "@rollin/engine";

export const MAX_TITLE = 40;

function valid(handle: string): boolean {
  return "name" in validateCharacterName(handle);
}

export function handleFrom(title: string): string | null {
  const slug = title
    .normalize("NFKD")
    .replaceAll(/\p{Mark}/gu, "")
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/gu, "-")
    .replaceAll(/^-+|-+$/gu, "");
  if (slug === "") return null;
  const lettered = /^[a-z]/u.test(slug) ? slug : `c-${slug}`;
  if (valid(lettered)) return lettered;
  return valid(`${lettered}-pc`) ? `${lettered}-pc` : null;
}

export function cleanTitle(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const title = value.trim();
  return title === "" || title.length > MAX_TITLE ? undefined : title;
}
