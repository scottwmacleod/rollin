import { type DieSource, type Draw, scriptedDice } from "@rollin/engine";

const RANGE = 2 ** 32;

const POOL_WORDS = 256;

export function pooledDice(fill: (words: Uint32Array<ArrayBuffer>) => void): DieSource {
  const pool = new Uint32Array(POOL_WORDS);
  let next = pool.length;
  return (sides) => {
    const limit = RANGE - (RANGE % sides);
    let value: number;
    do {
      if (next === pool.length) {
        fill(pool);
        next = 0;
      }
      value = pool[next] as number;
      next += 1;
    } while (value >= limit);
    return 1 + (value % sides);
  };
}

export const cryptoDice: DieSource = pooledDice((words) => {
  crypto.getRandomValues(words);
});

declare global {
  interface Window {
    __rollinDice?: Draw[];
  }
}

let scripted: DieSource | undefined;

export function dieSource(): DieSource {
  if (import.meta.env.MODE === "e2e" && window.__rollinDice) {
    scripted ??= scriptedDice(window.__rollinDice);
    return scripted;
  }
  return cryptoDice;
}
