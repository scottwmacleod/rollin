export const KEYPAD_DICE = [4, 6, 8, 10, 12, 20, 100] as const;

export type Key =
  | { kind: "die"; sides: number }
  | { kind: "digit"; digit: string }
  | { kind: "op"; op: "+" | "-" }
  | { kind: "keep" }
  | { kind: "comma" }
  | { kind: "back" }
  | { kind: "clear" };

const ENDS_WITH_DIE = /d\d+$/;
const ENDS_WITH_SEPARATOR = /[+,-]$/;

function addDie(formula: string, sides: number): string {
  if (/\d$/.test(formula) && !ENDS_WITH_DIE.test(formula)) return `${formula}d${sides}`;
  const term = `d${sides}`;
  if (formula === "" || ENDS_WITH_SEPARATOR.test(formula)) return formula + term;
  return `${formula}+${term}`;
}

function addSeparator(formula: string, separator: string): string {
  return formula.trim() === "" || ENDS_WITH_SEPARATOR.test(formula) ? formula : formula + separator;
}

export function press(formula: string, key: Key, fresh = false): string {
  if (fresh && (key.kind === "digit" || key.kind === "die")) return press("", key);
  const needsKeepCount = formula.endsWith("kh");
  switch (key.kind) {
    case "digit": {
      return formula + key.digit;
    }
    case "op": {
      return needsKeepCount ? formula : addSeparator(formula, key.op);
    }
    case "comma": {
      return needsKeepCount ? formula : addSeparator(formula, ",");
    }
    case "keep": {
      return ENDS_WITH_DIE.test(formula) ? `${formula}kh` : formula;
    }
    case "back": {
      return formula.slice(0, needsKeepCount ? -2 : -1);
    }
    case "clear": {
      return "";
    }
    case "die": {
      return needsKeepCount ? formula : addDie(formula, key.sides);
    }
  }
}
