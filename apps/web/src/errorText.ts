import type { ErrorReport, Hint } from "@rollin/engine";

const EXPECTED_VALUE = "expected a number, a dice group or '(', found ";
const BARE_WORD = /^expected a number, a dice group or '\(', found '(?<word>[a-z_][\w-]*)'$/iu;

function asSentence(message: string): string {
  const trimmed = message.trim();
  const capital = trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
  return [".", "?", "!"].some((end) => capital.endsWith(end)) ? capital : `${capital}.`;
}

function syntaxText(error: Extract<ErrorReport, { kind: "formula" }>): string {
  if (error.message === `${EXPECTED_VALUE}end of input`) {
    return "The formula stops too soon. Add a number or dice after the last sign, like 2d6+3.";
  }
  const word = BARE_WORD.exec(error.message)?.groups?.word;
  if (word !== undefined && error.error.kind === "syntax") {
    const { start, end } = error.error.span;
    const fixed = `${error.source.slice(0, start)}@${error.source.slice(start, end)}${error.source.slice(end)}`;
    return `Variables start with @. Try ${fixed}.`;
  }
  return asSentence(error.message);
}

interface LegacyError {
  kind?: undefined;
  message: string;
}

export function errorText(error: ErrorReport | LegacyError): string {
  if (error.kind === "formula") return syntaxText(error);
  if (error.kind === "unknown_preset") {
    return `“${error.word}” isn’t a formula or one of your presets.`;
  }
  if (error.kind === "undefined_variable") {
    return `${error.character} has no variable called @${error.name} yet.`;
  }
  if (error.kind === "usage") return "Type a formula to roll, like 1d20+5.";
  return asSentence(error.message);
}

function hintNamed(hint: Hint, handle: string, title: string): Hint {
  return hint.kind === "set_variable" && hint.character === handle
    ? { ...hint, character: title }
    : hint;
}

export function namedFor(error: ErrorReport, handle: string, title: string): ErrorReport {
  const hints = error.hints.map((hint) => hintNamed(hint, handle, title));
  if (error.kind === "undefined_variable" && error.character === handle) {
    return { ...error, character: title, hints };
  }
  return { ...error, hints };
}
