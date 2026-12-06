import type { CharacterContext } from "@rollin/engine";

export interface HelpRow {
  formula: string;
  meaning: string;
}

export interface HelpSection {
  title: string;
  rows: readonly HelpRow[];
}

export const HELP_CHARACTER: CharacterContext = { name: "help", vars: { str: 3, level: 5 } };

export const FORMULA_HELP: readonly HelpSection[] = [
  {
    title: "Dice",
    rows: [
      { formula: "d20", meaning: "One twenty-sided die" },
      { formula: "3d6", meaning: "Three six-sided dice, added up" },
      { formula: "2d6+3", meaning: "Add or take away a number" },
      { formula: "(d20+5)*2", meaning: "Brackets, multiply and divide" },
      { formula: "d%", meaning: "A percentile die, same as d100" },
    ],
  },
  {
    title: "Keep and drop",
    rows: [
      { formula: "4d6kh3", meaning: "Keep the highest three" },
      { formula: "4d6dl1", meaning: "Drop the lowest one" },
      { formula: "d20adv", meaning: "Advantage: the better of two" },
      { formula: "d20dis", meaning: "Disadvantage: the worse of two" },
    ],
  },
  {
    title: "Rerolls and exploding dice",
    rows: [
      { formula: "4d6r1", meaning: "Reroll any 1, once" },
      { formula: "4d6rr1", meaning: "Keep rerolling until it isn't a 1" },
      { formula: "3d6!", meaning: "A die that rolls its highest face rolls again" },
      { formula: "3d6!!", meaning: "Like !, but the extra rolls add into one die" },
    ],
  },
  {
    title: "Counting successes",
    rows: [
      { formula: "6d10>=8", meaning: "Count the dice that show 8 or more" },
      { formula: "6d10>=8f1", meaning: "Each 1 takes a success away" },
    ],
  },
  {
    title: "Several rolls at once",
    rows: [
      {
        formula: "d20+5, 1d8+3",
        meaning: "A comma or a new line (Shift+Enter) starts another roll",
      },
      { formula: "6x 4d6dl1", meaning: "Roll the same thing six times" },
      { formula: "d20 # attack", meaning: "A label shown with the roll" },
    ],
  },
  {
    title: "Characters",
    rows: [
      { formula: "d20+@str", meaning: "Use a variable from the active character" },
      { formula: "@level d6", meaning: "Leave a space between a variable and a die" },
    ],
  },
];
