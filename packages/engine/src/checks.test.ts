import { describe, expect, it } from "vitest";

import { isD20Check, roleOf } from "./checks";
import { parse } from "./parser";
import { Source } from "./source";

const first = (text: string) => {
  const [rolled] = parse(new Source(text)).rolls;
  if (!rolled) throw new Error(`no roll in ${text}`);
  return rolled;
};

describe("which rolls are checks", () => {
  it("treats one d20, with or without advantage, as a check", () => {
    expect(isD20Check(first("d20+5").expr)).toBe(true);
    expect(isD20Check(first("2d20kh1+3").expr)).toBe(true);
    expect(isD20Check(first("-(d20)").expr)).toBe(true);
  });

  it("doesn't treat other d20 rolls as checks", () => {
    expect(isD20Check(first("2d20").expr)).toBe(false);
    expect(isD20Check(first("d20+d20").expr)).toBe(false);
    expect(isD20Check(first("d20!").expr)).toBe(false);
    expect(isD20Check(first("d6").expr)).toBe(false);
  });

  it("guesses attack for a check and damage for other dice, unless the roll says", () => {
    expect(roleOf(first("d20+5"))).toBe("attack");
    expect(roleOf(first("2d6+3"))).toBe("damage");
    expect(roleOf(first("7"))).toBeUndefined();
    expect(roleOf(first("d20 dmg"))).toBe("damage");
    expect(roleOf(first("2d6 atk"))).toBe("attack");
  });
});
