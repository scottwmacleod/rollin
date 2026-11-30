import { describe, expect, it } from "vitest";

import { type Key, press } from "./keypad.ts";

const run = (keys: Key[]) => keys.reduce((formula, key) => press(formula, key), "");
const die = (sides: number): Key => ({ kind: "die", sides });
const digit = (d: string): Key => ({ kind: "digit", digit: d });

describe("keypad", () => {
  it("joins a count and a die", () => {
    expect(run([digit("2"), die(6)])).toBe("2d6");
  });
  it("starts a term with a bare die", () => {
    expect(run([die(20)])).toBe("d20");
  });
  it("separates a die that follows another die", () => {
    expect(run([die(6), die(8)])).toBe("d6+d8");
  });
  it("builds a whole formula", () => {
    expect(run([digit("2"), die(6), { kind: "op", op: "+" }, digit("3")])).toBe("2d6+3");
  });
  it("never starts with, or doubles, an operator", () => {
    expect(run([{ kind: "op", op: "-" }])).toBe("");
    expect(run([digit("1"), { kind: "op", op: "+" }, { kind: "op", op: "-" }])).toBe("1+");
  });
  it("backspaces and clears", () => {
    expect(run([die(6), { kind: "back" }])).toBe("d");
    expect(run([die(6), { kind: "clear" }])).toBe("");
  });
  it("starts a new formula after a roll when a digit or die comes first", () => {
    expect(press("8d6", digit("1"), true)).toBe("1");
    expect(press("8d6", die(20), true)).toBe("d20");
  });
  it("carries on from the rolled formula after a roll when an operator comes first", () => {
    expect(press("8d6", { kind: "op", op: "+" }, true)).toBe("8d6+");
  });
  it("edits the rolled formula with backspace and clears it with C", () => {
    expect(press("8d6", { kind: "back" }, true)).toBe("8d");
    expect(press("8d6", { kind: "clear" }, true)).toBe("");
  });
  it("keeps the highest of the dice just entered", () => {
    expect(run([digit("2"), die(20), { kind: "keep" }, digit("1")])).toBe("2d20kh1");
  });
  it("only adds keep-highest straight after a die", () => {
    expect(run([{ kind: "keep" }])).toBe("");
    expect(run([digit("3"), { kind: "keep" }])).toBe("3");
    expect(run([digit("2"), die(20), { kind: "keep" }, { kind: "keep" }])).toBe("2d20kh");
  });
  it("waits for a count after keep-highest", () => {
    expect(run([digit("2"), die(20), { kind: "keep" }, die(6)])).toBe("2d20kh");
    expect(run([digit("2"), die(20), { kind: "keep" }, { kind: "op", op: "+" }])).toBe("2d20kh");
    expect(run([digit("2"), die(20), { kind: "keep" }, { kind: "comma" }])).toBe("2d20kh");
  });
  it("backspaces keep-highest as one key", () => {
    expect(run([digit("2"), die(20), { kind: "keep" }, { kind: "back" }])).toBe("2d20");
  });
  it("starts another roll after a comma", () => {
    expect(run([die(20), { kind: "comma" }, digit("2"), die(6)])).toBe("d20,2d6");
    expect(run([die(20), { kind: "comma" }, die(8)])).toBe("d20,d8");
  });
  it("never starts with, or doubles, a comma", () => {
    expect(run([{ kind: "comma" }])).toBe("");
    expect(run([die(20), { kind: "comma" }, { kind: "comma" }])).toBe("d20,");
    expect(run([die(20), { kind: "op", op: "+" }, { kind: "comma" }])).toBe("d20+");
    expect(run([die(20), { kind: "comma" }, { kind: "op", op: "+" }])).toBe("d20,");
  });
  it("carries on from the rolled formula after a roll with keep-highest or a comma", () => {
    expect(press("2d20", { kind: "keep" }, true)).toBe("2d20kh");
    expect(press("d20", { kind: "comma" }, true)).toBe("d20,");
  });
});
