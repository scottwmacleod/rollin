import type { Hint } from "@rollin/engine";

export type PresetPlace = "sidebar" | "menu";

export function hintText(hint: Hint, presets: PresetPlace): string {
  switch (hint.kind) {
    case "did_you_mean":
      return `Did you mean the preset “${hint.name}”?`;
    case "did_you_mean_variable":
      return `Did you mean @${hint.name}?`;
    case "list_presets":
      return presets === "sidebar"
        ? "Your presets are in the sidebar."
        : "Your presets are in the character menu at the top.";
    case "create_character":
      return `Create “${hint.name}” with New character.`;
    case "set_variable":
      return `Add @${hint.name} to ${hint.character} with New variable.`;
    case "delete_global_preset":
      return `“${hint.name}” is a preset for every character. Delete it from the presets list.`;
    case "use_help_flag":
      return "Open the command palette to see everything you can do.";
    case "defined_variables":
      return hint.names.length === 0
        ? "This character has no variables yet."
        : `Its variables: ${hint.names.map((name) => `@${name}`).join(", ")}.`;
    case "use_multiplication":
      return hint.suggestion === null
        ? "Use * to multiply."
        : `Use * to multiply. Did you mean ${hint.suggestion}?`;
    case "add_preset":
      return "Add one with New preset.";
    case "add_variable":
      return "Add one with New variable.";
  }
}
