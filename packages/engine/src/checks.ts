import type { Arith, DiceTerm, Role, RollAst } from "./ast";
import { diceTerms } from "./ast";
import { diceNodes } from "./nodes";
import type { Die, Node, Roll } from "./types";

export type GameSystem = "dnd5e" | "pf2e";

function isCheckDie(term: DiceTerm): boolean {
  const oneKept = term.select?.n === 1;
  return (
    term.sides === 20 &&
    term.success === undefined &&
    term.explode === undefined &&
    (term.count === 1 || (term.count === 2 && oneKept))
  );
}

const d20Terms = (expr: Arith): DiceTerm[] => diceTerms(expr).filter((term) => term.sides === 20);

export function isD20Check(expr: Arith): boolean {
  const [term, ...others] = d20Terms(expr);
  return term !== undefined && others.length === 0 && isCheckDie(term);
}

export function roleOf(roll: RollAst): Role | undefined {
  if (roll.role) return roll.role;
  if (isD20Check(roll.expr)) return "attack";
  if (d20Terms(roll.expr).length === 0 && diceTerms(roll.expr).length > 0) return "damage";
  return undefined;
}

export function checkDie(root: Node): Die | undefined {
  const [group, ...others] = diceNodes(root).filter((node) => node.sides === 20);
  if (group === undefined || others.length > 0 || group.kind === "count") return undefined;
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
      if (die?.natural === "one") verdict = "miss";
      else if (die && die.value >= critRange) verdict = "hit";
      attack = verdict;
      pending = undefined;
      if (!verdict) return;
      if (spec.role === "attack") mark(at, verdict);
      else pending = { at, verdict };
    },
  };
}
