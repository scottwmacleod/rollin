import { describe, expect, it } from "vitest";

import type { BoxContext, BoxEvent, FormulaBox } from "./formulaBox";
import { EMPTY_BOX, stepBox, suggestions } from "./formulaBox";

const context: BoxContext = {
  past: ["d20+5", "2d6"],
  data: { presets: ["attack", "axe"], variables: ["str"] },
};

const key = (name: string, extra: Partial<Extract<BoxEvent, { type: "key" }>> = {}): BoxEvent => ({
  type: "key",
  key: name,
  shift: false,
  modified: false,
  ...extra,
});

function run(events: BoxEvent[], from: FormulaBox = EMPTY_BOX) {
  let box = from;
  let last = stepBox(box, { type: "focus", focused: true, caret: 0 }, context);
  ({ box } = last);
  for (const event of events) {
    last = stepBox(box, event, context);
    ({ box } = last);
  }
  return last;
}

describe("the formula box", () => {
  it("shows matching presets as you type, and hides them when it loses focus", () => {
    const typed = run([
      { type: "type", text: "a" },
      { type: "caret", at: 1 },
    ]);
    expect(suggestions(typed.box, context.data)).toStrictEqual({
      open: true,
      candidates: ["attack", "axe"],
      active: 0,
    });
    const blurred = stepBox(typed.box, { type: "focus", focused: false, caret: null }, context);
    expect(suggestions(blurred.box, context.data).open).toBe(false);
  });

  it("moves the highlight with the arrow keys, wrapping round, and arms Enter", () => {
    const typed = run([
      { type: "type", text: "a" },
      { type: "caret", at: 1 },
    ]);
    const down = stepBox(typed.box, key("ArrowDown"), context);
    expect(down.handled).toBe(true);
    expect(suggestions(down.box, context.data).active).toBe(1);
    const wrapped = stepBox(down.box, key("ArrowDown"), context);
    expect(suggestions(wrapped.box, context.data).active).toBe(0);
    const picked = stepBox(wrapped.box, key("Enter"), context);
    expect(picked.box.text).toBe("attack");
    expect(picked.effect).toStrictEqual({ type: "caret", at: 6 });
  });

  it("leaves Enter to roll until a suggestion has been chosen with the arrows", () => {
    const typed = run([
      { type: "type", text: "a" },
      { type: "caret", at: 1 },
    ]);
    const enter = stepBox(typed.box, key("Enter"), context);
    expect(enter.handled).toBe(true);
    expect(enter.box.text).toBe("a");
    expect(enter.effect).toStrictEqual({ type: "roll", text: "a", from: "input" });
  });

  it("leaves Shift+Enter to the box, so it starts a new line", () => {
    const typed = run([{ type: "type", text: "d20" }]);
    const shifted = stepBox(typed.box, key("Enter", { shift: true }), context);
    expect(shifted.handled).toBe(false);
    expect(shifted.effect).toBeNull();
  });

  it("rolls each line as its own roll, skipping blank lines", () => {
    const typed = run([
      { type: "type", text: "d20+5 # attack\r\n\n 2d6 \nd8\n" },
      { type: "submit" },
    ]);
    expect(typed.effect).toStrictEqual({
      type: "roll",
      text: "d20+5 # attack, 2d6, d8",
      from: "input",
    });
  });

  it("recalls past formulas with Up from the top line and leaves other lines to the arrows", () => {
    const typed = run([{ type: "type", text: "d20\n2d6" }]);
    const fromBottom = stepBox({ ...typed.box, caret: 7 }, key("ArrowUp"), context);
    expect(fromBottom.handled).toBe(false);
    expect(fromBottom.box.text).toBe("d20\n2d6");
    const fromTop = stepBox({ ...typed.box, caret: 2 }, key("ArrowUp"), context);
    expect(fromTop.box.text).toBe("d20+5");
    const back = stepBox(fromTop.box, key("ArrowDown"), context);
    expect(back.box.text).toBe("d20\n2d6");
  });

  it("leaves Down to the arrows until the caret is on the bottom line", () => {
    const recalled = run([{ type: "type", text: "d4" }, key("ArrowUp"), key("ArrowUp")]);
    const draft = { ...recalled.box, text: "d20\n2d6", caret: 1 };
    expect(stepBox(draft, key("ArrowDown"), context).handled).toBe(false);
    expect(stepBox({ ...draft, caret: 6 }, key("ArrowDown"), context).handled).toBe(true);
  });

  it("reads the caret from the key press, so a quick second Up still recalls", () => {
    const typed = run([
      { type: "type", text: "d20\n2d6" },
      { type: "caret", at: 7 },
    ]);
    const up = stepBox(typed.box, key("ArrowUp", { caret: 1 }), context);
    expect(up.box.text).toBe("d20+5");
  });

  it("treats an unknown caret as the end of the box", () => {
    const typed = run([{ type: "type", text: "d20\n2d6", caret: null }]);
    expect(stepBox(typed.box, key("ArrowUp"), context).handled).toBe(false);
  });

  it("takes the highlighted suggestion with Tab, but not Shift+Tab", () => {
    const typed = run([
      { type: "type", text: "2d6+@s" },
      { type: "caret", at: 6 },
    ]);
    expect(stepBox(typed.box, key("Tab", { shift: true }), context).handled).toBe(false);
    const tab = stepBox(typed.box, key("Tab"), context);
    expect(tab.box.text).toBe("2d6+@str");
    expect(tab.box.caret).toBe(8);
    expect(suggestions(tab.box, context.data).open).toBe(false);
  });

  it("closes suggestions with Escape, then a second Escape goes to the roll log", () => {
    const typed = run([
      { type: "type", text: "a" },
      { type: "caret", at: 1 },
    ]);
    const first = stepBox(typed.box, key("Escape"), context);
    expect(first.handled).toBe(true);
    expect(suggestions(first.box, context.data).open).toBe(false);
    expect(stepBox(first.box, key("Escape"), context).effect).toStrictEqual({ type: "log" });
  });

  it("recalls past formulas with the arrows and comes back to the draft", () => {
    const up = run([{ type: "type", text: "d4" }, key("ArrowUp")]);
    expect(up.box.text).toBe("d20+5");
    expect(up.effect).toStrictEqual({ type: "caret", at: 5 });
    const older = stepBox(up.box, key("ArrowUp"), context);
    expect(older.box.text).toBe("2d6");
    const back = run([key("ArrowDown"), key("ArrowDown")], older.box);
    expect(back.box.text).toBe("d4");
  });

  it("doesn't offer suggestions for a recalled formula until you type", () => {
    const withPreset = { ...context, past: ["at"] };
    const recalled = stepBox(EMPTY_BOX, key("ArrowUp"), withPreset).box;
    const focused = stepBox(recalled, { type: "focus", focused: true, caret: 2 }, withPreset).box;
    expect(focused.text).toBe("at");
    expect(suggestions(focused, withPreset.data).open).toBe(false);
    const typed = stepBox(focused, { type: "type", text: "att" }, withPreset).box;
    expect(suggestions({ ...typed, caret: 3 }, withPreset.data).open).toBe(true);
  });

  it("ignores arrows with a modifier key", () => {
    expect(run([key("ArrowUp", { modified: true })]).handled).toBe(false);
  });

  it("rolls the trimmed formula, says where it came from, and marks the box fresh", () => {
    const typed = run([{ type: "type", text: " 2d8 " }, { type: "submit" }]);
    expect(typed.effect).toStrictEqual({ type: "roll", text: "2d8", from: "input" });
    expect(typed.box.fresh).toBe(true);
    const recalled = run([key("ArrowUp"), { type: "submit" }]);
    expect(recalled.effect).toStrictEqual({ type: "roll", text: "d20+5", from: "history" });
    expect(run([{ type: "submit" }]).effect).toBeNull();
  });

  it("clears fresh and history when the keypad types", () => {
    const rolled = run([key("ArrowUp"), { type: "submit" }]);
    const tapped = stepBox(rolled.box, { type: "type", text: "d6", caret: null }, context);
    expect(tapped.box).toMatchObject({ text: "d6", fresh: false, nav: null, caret: null });
  });

  it("keeps the highlight on a real suggestion when the list gets shorter", () => {
    const typed = run([
      { type: "type", text: "a" },
      { type: "caret", at: 1 },
      key("ArrowDown"),
      { type: "type", text: "at" },
      { type: "caret", at: 2 },
    ]);
    expect(suggestions(typed.box, context.data)).toStrictEqual({
      open: true,
      candidates: ["attack"],
      active: 0,
    });
  });
});
