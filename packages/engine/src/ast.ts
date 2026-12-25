import type { BinOp, Span } from "./types";

export interface Arith {
  kind: ArithKind;
  span: Span;
}

export type ArithKind =
  | { type: "number"; value: number }
  | { type: "dice"; dice: DiceTerm }
  | { type: "neg"; operand: Arith }
  | { type: "group"; inner: Arith }
  | { type: "chain"; first: Arith; rest: { op: BinOp; operand: Arith }[] };

export interface DiceTerm {
  text: string;
  count: number;
  sides: number;
  special?: "percentile";
  reroll?: Reroll;
  explode?: Explode;
  clauses: { reroll?: string; explode?: string; select?: string };
  success?: Success;
  select?: Select;
  modifiers: string[];
}

export type SelectKind = "drop_lowest" | "drop_highest" | "keep_lowest" | "keep_highest";

export interface Select {
  kind: SelectKind;
  n: number;
}

export type Cmp = "gt" | "ge" | "lt" | "le" | "eq";

export interface Reroll {
  mode: "once" | "repeat";
  cmp: Cmp;
  value: number;
}

export interface Explode {
  mode: "plain" | "compound" | "penetrate";
  cmp: Cmp;
  value: number;
}

export interface Success {
  cmp: Cmp;
  value: number;
  failure?: { cmp: Cmp; value: number };
}

export const test = (cmp: Cmp, face: number, value: number): boolean => {
  switch (cmp) {
    case "gt":
      return face > value;
    case "ge":
      return face >= value;
    case "lt":
      return face < value;
    case "le":
      return face <= value;
    case "eq":
      return face === value;
  }
};

export const succeeds = (s: Success, face: number): boolean => test(s.cmp, face, s.value);

export const fails = (s: Success, face: number): boolean =>
  !succeeds(s, face) && s.failure !== undefined && test(s.failure.cmp, face, s.failure.value);

export function isCount(expr: Arith): boolean {
  const kind = expr.kind;
  if (kind.type === "dice") return kind.dice.success !== undefined;
  return kind.type === "group" && isCount(kind.inner);
}

export interface RollAst {
  source: string;
  expr: Arith;
  label?: string;
  role?: Role;
  crit?: boolean;
}

export type Role = "attack" | "damage";

export interface FormulaAst {
  repeat?: number;
  rolls: RollAst[];
}

export function diceTerms({ kind }: Arith): DiceTerm[] {
  if (kind.type === "number") return [];
  if (kind.type === "dice") return [kind.dice];
  if (kind.type === "neg") return diceTerms(kind.operand);
  if (kind.type === "group") return diceTerms(kind.inner);
  return [kind.first, ...kind.rest.map((link) => link.operand)].flatMap((part) => diceTerms(part));
}

export const precedence = (op: BinOp): number => (op === "+" || op === "-" ? 1 : 2);
