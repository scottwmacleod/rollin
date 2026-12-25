import type { Arith, DiceTerm, Role, RollAst } from "./ast";
import { hasDice } from "./ast";
import type { Die, Node, Roll } from "./types";

export type GameSystem = "dnd5e" | "pf2e";

export function d20Terms(expr: Arith): number {
  const { kind } = expr;
  if (kind.type === "number") return 0;
  if (kind.type === "dice") return kind.dice.sides === 20 ? 1 : 0;
  if (kind.type === "neg") return d20Terms(kind.operand);
  if (kind.type === "group") return d20Terms(kind.inner);
  return d20Terms(kind.first) + kind.rest.reduce((n, r) => n + d20Terms(r.operand), 0);
}

export function isCheckDie(term: DiceTerm): boolean {
  const oneKept = term.select?.n === 1;
  return (
    term.sides === 20 &&
    term.success === undefined &&
    term.explode === undefined &&
    (term.count === 1 || (term.count === 2 && oneKept))
  );
}

function firstD20(expr: Arith): DiceTerm | undefined {
  const { kind } = expr;
  if (kind.type === "number") return undefined;
  if (kind.type === "dice") return kind.dice.sides === 20 ? kind.dice : undefined;
  if (kind.type === "neg") return firstD20(kind.operand);
  if (kind.type === "group") return firstD20(kind.inner);
  return [kind.first, ...kind.rest.map((r) => r.operand)]
    .map((part) => firstD20(part))
    .find((term) => term !== undefined);
}

export function isD20Check(expr: Arith): boolean {
  if (d20Terms(expr) !== 1) return false;
  const term = firstD20(expr);
  return term !== undefined && isCheckDie(term);
}

export function roleOf(roll: RollAst): Role | undefined {
  if (roll.role) return roll.role;
  if (isD20Check(roll.expr)) return "attack";
  if (d20Terms(roll.expr) === 0 && hasDice(roll.expr)) return "damage";
  return undefined;
}

export function checkDie(root: Node): Die | undefined {
  const groups: Extract<Node, { type: "dice" }>[] = [];
  const collect = (node: Node): void => {
    switch (node.type) {
      case "dice": {
        if (node.sides === 20) groups.push(node);
        break;
      }
      case "neg": {
        collect(node.operand);
        break;
      }
      case "group": {
        collect(node.inner);
        break;
      }
      case "chain": {
        collect(node.first);
        for (const link of node.rest) collect(link.node);
        break;
      }
      case "number": {
        break;
      }
    }
  };
  collect(root);
  const [group] = groups;
  if (groups.length !== 1 || !group || group.kind === "count") return undefined;
  const standing = group.dice.filter((d) => d.status === "kept" || d.status === "exploded");
  const [die] = standing;
  if (standing.length !== 1 || !die) return undefined;
  if (die.parts && die.parts.length > 1) return undefined;
  return die;
}

export function markNatural(check: Arith, expr: Node): void {
  if (!isD20Check(check)) return;
  const die = checkDie(expr);
  if (die?.value === 20) die.natural = "twenty";
  else if (die?.value === 1) die.natural = "one";
}

function findNatural(node: Node): "twenty" | "one" | undefined {
  if (node.type === "number") return undefined;
  if (node.type === "dice") return node.dice.find((d) => d.natural)?.natural;
  if (node.type === "neg") return findNatural(node.operand);
  if (node.type === "group") return findNatural(node.inner);
  return findNatural(node.first) ?? node.rest.map((l) => findNatural(l.node)).find(Boolean);
}

export interface CritRules {
  doubles: (spec: RollAst) => boolean;
  judge: (spec: RollAst, rolled: Roll, at: number) => void;
}

function pathfinderRules(rolls: Roll[]): CritRules {
  return {
    doubles: () => false,
    judge: (spec, rolled, at) => {
      const current = rolls[at];
      const damage = spec.crit === true || roleOf(spec) === "damage";
      if (!damage || rolled.kind === "count" || !current) return;
      rolls[at] = { ...current, critTotal: rolled.total * 2 };
    },
  };
}

export function critRules(
  system: GameSystem | undefined,
  critRange: number,
  rolls: Roll[],
): CritRules {
  if (system === "pf2e") return pathfinderRules(rolls);
  let pending: { at: number; verdict: "hit" | "miss" } | undefined;
  let attack: "hit" | "miss" | undefined;
  const role = (spec: RollAst): Role | undefined => (system ? roleOf(spec) : undefined);
  const mark = (at: number, verdict: "hit" | "miss"): void => {
    const rolled = rolls[at];
    if (rolled) rolls[at] = { ...rolled, crit: verdict };
  };
  return {
    doubles: (spec) => {
      if (role(spec) === "damage" && pending) {
        mark(pending.at, pending.verdict);
        pending = undefined;
      }
      return spec.crit === true || (role(spec) === "damage" && attack === "hit");
    },
    judge: (spec, rolled, at) => {
      if (role(spec) !== "attack") return;
      const die = checkDie(rolled.expr);
      let verdict: "hit" | "miss" | undefined;
      if (findNatural(rolled.expr) === "one") verdict = "miss";
      else if (die && die.value >= critRange) verdict = "hit";
      attack = verdict;
      pending = undefined;
      if (!verdict) return;
      if (spec.role === "attack") mark(at, verdict);
      else pending = { at, verdict };
    },
  };
}
