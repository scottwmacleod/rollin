import type { Plugin } from "vite";

const SHEETS = "@ui-sdk/core/dist/foundation/popups/sheet-presentation.js";

export function leaveOutSheets(): Plugin {
  let found = false;
  return {
    name: "rollin-leave-out-sheets",
    apply: "build",
    load(id) {
      if (!id.endsWith(SHEETS)) return null;
      found = true;
      return 'throw new Error("rollin is built without UI SDK\'s sheets");';
    },
    buildEnd(error) {
      if (!found && !error) throw new Error("leaveOutSheets: UI SDK's sheets have moved");
    },
  };
}
